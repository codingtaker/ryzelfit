// Vidéos gardées sur le téléphone jusqu'à ce que la preuve soit vraiment enregistrée.
import { submitProof, submitVersusProof, type Result } from "@/app/actions";
import { supabaseBrowser } from "@/lib/supabase/client";

export type Parcel = {
  id: string; userId: string; kind: "quete" | "versus"; targetId: string; title: string;
  reported: number; reviewers?: string[]; challenge?: boolean; path: string; type: string;
  // Octets bruts : certains Safari perdent les Blob rangés dans IndexedDB.
  data: ArrayBuffer; uploaded: boolean; createdAt: number;
  /** Ancien format, avant l'envoi à plusieurs : une vidéo peut encore attendre sur un téléphone. */
  reviewer?: string;
  /** Refus définitif du serveur : à montrer au joueur, plus rien à renvoyer. */
  error?: string;
};
export const OUTBOX_EVENT = "ryzelfit:envois";
const DAY_KEY = "ryzelfit:jour";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ryzelfit", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("envois", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("envois", mode);
      const request = work(tx.objectStore("envois"));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
const changed = () => window.dispatchEvent(new Event(OUTBOX_EVENT));

export const listParcels = async (userId: string) =>
  (await run<Parcel[]>("readonly", (s) => s.getAll())).filter((p) => p.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
export const pendingVideos = () => run<Parcel[]>("readonly", (s) => s.getAll()).then((all) => all.some((p) => !p.error), () => false);
export const getParcel = (id: string) => run<Parcel | undefined>("readonly", (s) => s.get(id));
export async function dropParcel(id: string) { await run("readwrite", (s) => s.delete(id)); changed(); }

export async function keepParcel(parcel: Parcel) {
  // Une quête n'attend qu'une vidéo : la dernière filmée remplace la précédente.
  if (parcel.kind === "quete")
    for (const p of await listParcels(parcel.userId)) if (p.targetId === parcel.targetId && p.id !== parcel.id) await dropParcel(p.id);
  await run("readwrite", (s) => s.put(parcel));
  changed();
}

/** Envoie une vidéo. `retry` : rien n'est perdu, il faudra réessayer. */
export async function deliver(p: Parcel, onUploaded?: () => Promise<void>): Promise<Result> {
  const cut = { error: "L'envoi a été coupé.", retry: true };
  try {
    const supabase = supabaseBrowser();
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== p.userId) return cut;
    if (!p.uploaded) {
      const { error } = await supabase.storage.from("preuves").upload(p.path, new Blob([p.data], { type: p.type }), { contentType: p.type });
      const code = String((error as { statusCode?: string } | null)?.statusCode ?? "");
      if (code === "413" || code === "415") return { error: "Cette vidéo est trop lourde ou dans un format refusé. Filme-toi à nouveau." };
      // 409 : la vidéo était déjà arrivée, seule la réponse s'était perdue.
      if (error && code !== "409") return cut;
      p.uploaded = true;
      await onUploaded?.();
    }
    return p.kind === "quete"
      ? await submitProof({ quest: p.targetId, path: p.path, reported: p.reported, reviewers: p.reviewers ?? (p.reviewer ? [p.reviewer] : []), challenge: !!p.challenge })
      : await submitVersusProof({ versus: p.targetId, path: p.path, reported: p.reported });
  } catch {
    return cut;
  }
}

/** Tente tous les envois en attente du joueur, un onglet à la fois. */
export async function flushParcels(userId: string) {
  const work = async () => {
    for (const p of await listParcels(userId)) {
      if (p.error) continue;
      const result = await deliver(p, () => run("readwrite", (s) => s.put(p)).then(() => {}));
      if (!result.error) await dropParcel(p.id);
      else if (!result.retry) { await run("readwrite", (s) => s.put({ ...p, error: result.error })); changed(); }
    }
  };
  return navigator.locks ? navigator.locks.request("ryzelfit-envois", work) : work();
}

/** Ce qu'il faut pour se filmer sans réseau. */
export type DaySnapshot = {
  userId: string; date: string; timezone: string; gesture: string; friends: { id: string; name: string }[];
  quests: { id: string; title: string; goal: string; unit: "reps" | "secondes" | "minutes"; total: number; instruction: string | null }[];
};
export function saveDay(day: DaySnapshot) { try { localStorage.setItem(DAY_KEY, JSON.stringify(day)); } catch { /* stockage refusé */ } }
export function readDay(): DaySnapshot | null {
  try {
    const day = JSON.parse(localStorage.getItem(DAY_KEY) ?? "null") as DaySnapshot | null;
    return day;
  } catch { return null; }
}

/** Ne laisse rien du joueur sur cet appareil. */
export async function forgetDevice() {
  try { localStorage.removeItem(DAY_KEY); } catch { /* stockage refusé */ }
  await run("readwrite", (s) => s.clear()).catch(console.error);
  changed();
}
