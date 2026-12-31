import type { Metadata } from "next";
import { Intro } from "@/components/intro";
import { getUserId } from "@/lib/player";

export const metadata: Metadata = { title: "Comment ça marche · RYZELFit" };

export default async function Page() {
  const known = !!(await getUserId());
  return <Intro last={known ? "Voir mes quêtes" : "Commencer"} exit={known ? "/" : "/connexion"} />;
}
