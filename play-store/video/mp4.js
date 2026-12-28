// Encode en H.264 et AAC avec le navigateur, puis écrit le fichier MP4 (en-tête d'abord, lecture immédiate).
/** Encode les images [de, a[ ; chaque partie commence par une image clé, donc elles se mettent bout à bout. */
async function encoderImages({ canvas, image, fps, de, a }) {
  const V = { t: [], d: [], cle: [] }; let avcC, faute;
  const error = (e) => faute = e;
  const video = new VideoEncoder({ error, output: (p, m) => { if (m?.decoderConfig?.description) avcC = octets(m.decoderConfig.description); const b = new Uint8Array(p.byteLength); p.copyTo(b); V.d.push(b); V.cle.push(p.type === "key"); V.t.push(p.timestamp); } });
  const base = { width: canvas.width, height: canvas.height, framerate: fps, bitrate: 12e6, avc: { format: "avc" }, latencyMode: "quality" };
  let conf; for (const codec of ["avc1.64002a", "avc1.4d002a", "avc1.42002a"]) for (const hardwareAcceleration of ["prefer-hardware", "no-preference", "prefer-software"]) { const c = { ...base, codec, hardwareAcceleration }; if (!conf && (await VideoEncoder.isConfigSupported(c)).supported) conf = c; }
  if (!conf) throw new Error("H.264 indisponible dans ce navigateur"); video.configure(conf);
  for (let i = de; i < a; i++) {
    if (faute) throw faute; image(i / fps);
    const f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); video.encode(f, { keyFrame: (i - de) % fps === 0 }); f.close();
    while (video.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 1));
  }
  await video.flush(); if (faute) throw faute;
  if (V.t.some((t, i) => i && t <= V.t[i - 1])) throw new Error("images encodées dans le désordre");
  if (!avcC || V.d.length !== a - de) throw new Error("images manquantes");
  const tete = new TextEncoder().encode(JSON.stringify({ avcC: [...avcC], cle: V.cle, tailles: V.d.map((b) => b.length) }));
  return new Blob([u32(tete.length), tete, ...V.d]);
}
/** Réunit les parties et le son dans un seul fichier. */
async function assembler({ canvas, fps, duree, parties, son }) {
  const V = { d: [], cle: [] }, A = { d: [] }; let avcC, asc, faute; const error = (e) => faute = e;
  for (const p of parties) {
    const n = new DataView(p).getUint32(0), t = JSON.parse(new TextDecoder().decode(new Uint8Array(p, 4, n))); let o = 4 + n;
    if (avcC && String(avcC) !== String(t.avcC)) throw new Error("parties encodées différemment");
    avcC = new Uint8Array(t.avcC); V.cle.push(...t.cle); for (const l of t.tailles) { V.d.push(new Uint8Array(p, o, l)); o += l; }
  }
  if (V.d.length !== Math.round(fps * duree)) throw new Error("images manquantes");

  const R = son.sampleRate, audio = new AudioEncoder({ error, output: (p, m) => { if (m?.decoderConfig?.description) asc = octets(m.decoderConfig.description); const b = new Uint8Array(p.byteLength); p.copyTo(b); A.d.push(b); } });
  audio.configure({ codec: "mp4a.40.2", sampleRate: R, numberOfChannels: 2, bitrate: 192000 });
  for (let i = 0; i < son.length; i += 4800) {
    const n = Math.min(4800, son.length - i), d = new Float32Array(n * 2); d.set(son.getChannelData(0).subarray(i, i + n)); d.set(son.getChannelData(1).subarray(i, i + n), n);
    const a = new AudioData({ format: "f32-planar", sampleRate: R, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / R), data: d }); audio.encode(a); a.close();
  }
  await audio.flush(); if (faute) throw faute;
  if (!avcC || !asc) throw new Error("description des codecs manquante");

  // Une demi-seconde d'image, puis une demi-seconde de son, et ainsi de suite.
  const pv = fps / 2, pa = Math.round(R / 1024 / 2), blocs = [], morceaux = { v: [], a: [] };
  for (let i = 0, j = 0; i < V.d.length || j < A.d.length; i += pv, j += pa) { if (i < V.d.length) { const l = V.d.slice(i, i + pv); blocs.push(["v", l]); } if (j < A.d.length) blocs.push(["a", A.d.slice(j, j + pa)]); }
  const ftyp = boite("ftyp", "isom", u32(512), "isomiso2avc1mp41");
  const moov = (depart) => {
    morceaux.v = []; morceaux.a = []; let o = depart; for (const [k, l] of blocs) { morceaux[k].push([o, l.length]); for (const b of l) o += b.length; }
    const ms = duree * 1000, mat = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32);
    const piste = (id, w, h, vol, ech, dur, type, tete, stsd, stts, extra, ech_, mc) => boite("trak",
      boite("tkhd", u32(3), u32(0), u32(0), u32(id), u32(0), u32(ms), u32(0), u32(0), u16(0), u16(0), u16(vol), u16(0), ...mat, u32(w * 65536), u32(h * 65536)),
      boite("mdia", boite("mdhd", u32(0), u32(0), u32(0), u32(ech), u32(dur), u16(0x55c4), u16(0)), boite("hdlr", u32(0), u32(0), type, u32(0), u32(0), u32(0), "RYZELFit\0"),
        boite("minf", tete, boite("dinf", boite("dref", u32(0), u32(1), boite("url ", u32(1)))),
          boite("stbl", boite("stsd", u32(0), u32(1), stsd), boite("stts", u32(0), u32(1), u32(ech_.length), u32(stts)), ...extra,
            boite("stsc", u32(0), u32(mc.length), ...mc.flatMap(([, n], i) => [u32(i + 1), u32(n), u32(1)])),
            boite("stsz", u32(0), u32(0), u32(ech_.length), ...ech_.map((b) => u32(b.length))), boite("stco", u32(0), u32(mc.length), ...mc.map(([p]) => u32(p)))))));
    const cles = V.cle.flatMap((k, i) => k ? [i + 1] : []);
    const avc1 = boite("avc1", u32(0), u16(0), u16(1), u32(0), u32(0), u32(0), u32(0), u16(canvas.width), u16(canvas.height), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), u16(0xffff), boite("avcC", avcC));
    const desc = (tag, ...c) => { const b = coller(c); return coller([new Uint8Array([tag, b.length]), b]); };
    const esds = boite("esds", u32(0), desc(3, u16(1), new Uint8Array([0]), desc(4, new Uint8Array([0x40, 0x15, 0, 0, 0]), u32(192000), u32(192000), desc(5, asc)), desc(6, new Uint8Array([2]))));
    const mp4a = boite("mp4a", u32(0), u16(0), u16(1), u32(0), u32(0), u16(2), u16(16), u32(0), u32(R * 65536), esds);
    return boite("moov", boite("mvhd", u32(0), u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), ...mat, ...Array(6).fill(u32(0)), u32(3)),
      piste(1, canvas.width, canvas.height, 0, fps * 1000, V.d.length * 1000, "vide", boite("vmhd", u32(1), u32(0), u32(0)), avc1, 1000, [boite("stss", u32(0), u32(cles.length), ...cles.map(u32))], V.d, morceaux.v),
      piste(2, 0, 0, 0x100, R, A.d.length * 1024, "soun", boite("smhd", u32(0), u32(0)), mp4a, 1024, [], A.d, morceaux.a));
  };
  const tete = ftyp.length + moov(0).length + 8, donnees = blocs.flatMap(([, l]) => l), taille = donnees.reduce((s, b) => s + b.length, 8);
  return new Blob([ftyp, moov(tete), u32(taille), "mdat", ...donnees], { type: "video/mp4" });
}
const octets = (b) => new Uint8Array(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.slice(0));
const u32 = (n) => { const v = n >>> 0; return new Uint8Array([v >>> 24, v >>> 16, v >>> 8, v]); };
const u16 = (n) => new Uint8Array([n >>> 8, n]);
const coller = (l) => { l = l.map((x) => typeof x === "string" ? new TextEncoder().encode(x) : x); const r = new Uint8Array(l.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of l) { r.set(x, o); o += x.length; } return r; };
const boite = (nom, ...c) => { const b = coller(c); return coller([u32(b.length + 8), nom, b]); };
