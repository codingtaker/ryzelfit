// Musique originale, calculée ici : aucun morceau ni échantillon extérieur, donc aucun droit à demander.
// 120 à la minute : une mesure dure 2 s, et les plans changent sur les temps forts.
async function musique(duree) {
  const R = 48000, c = new OfflineAudioContext(2, R * duree, R), hz = (n) => 440 * 2 ** ((n - 69) / 12);
  const mix = c.createGain(), comp = c.createDynamicsCompressor(), sortie = c.createGain();
  comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .16; sortie.gain.value = .66;
  mix.connect(comp).connect(sortie).connect(c.destination);
  sortie.gain.setValueAtTime(.66, duree - 1.2); sortie.gain.linearRampToValueAtTime(0, duree - .02);
  let graine = 7; const alea = () => (graine = graine * 16807 % 2147483647) / 1073741823.5 - 1;
  const bruit = c.createBuffer(1, R * 2, R); { const d = bruit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = alea(); }
  const ri = c.createBuffer(2, R * 1.8, R); for (let k = 0; k < 2; k++) { const d = ri.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = alea() * (1 - i / d.length) ** 3; }
  const salle = c.createConvolver(), retour = c.createGain(); salle.buffer = ri; retour.gain.value = .3; salle.connect(retour).connect(mix);
  const env = (t, a, d, v) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + a + d); g.gain.linearRampToValueAtTime(0, t + a + d + .01); return g; };
  const osc = (type, f, t, d, n) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(n); o.start(t); o.stop(t + d); return o; };
  const filtre = (type, f, q = .7) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const souffle = (t, d, n) => { const s = c.createBufferSource(); s.buffer = bruit; s.connect(n); s.start(t, (t * .37) % 1, Math.min(d, 1)); };

  const caisse = (t, v = .9) => { const g = env(t, .002, .28, v); osc("sine", 150, t, .35, g).frequency.exponentialRampToValueAtTime(44, t + .11); g.connect(mix); };
  const tambour = (t, f = 82, v = .8) => { const g = env(t, .003, .75, v); osc("sine", f * 1.7, t, .8, g).frequency.exponentialRampToValueAtTime(f, t + .07); const b = env(t, .001, .07, v * .5), l = filtre("lowpass", 900); souffle(t, .1, l); l.connect(b).connect(mix); g.connect(mix); g.connect(salle); };
  const claque = (t, v = .34) => { const l = filtre("bandpass", 1700, .8), g = env(t, .001, .15, v); souffle(t, .2, l); l.connect(g); g.connect(mix); g.connect(salle); };
  const charley = (t, v = .09) => { const l = filtre("highpass", 7500), g = env(t, .001, .045, v); souffle(t, .06, l); l.connect(g).connect(mix); };
  const basse = (n, t, d, v = .3) => { const l = filtre("lowpass", 420, 2), g = env(t, .006, d, v); osc("sawtooth", hz(n), t, d + .05, l); osc("sine", hz(n), t, d + .05, l); l.frequency.setValueAtTime(900, t); l.frequency.exponentialRampToValueAtTime(220, t + d); l.connect(g).connect(mix); };
  const corde = (n, t, v = .15, p = 0, d = .42) => { const l = filtre("lowpass", 3200, 1), g = env(t, .003, d, v), s = c.createStereoPanner(); s.pan.value = p; osc("triangle", hz(n), t, d + .05, l); osc("sawtooth", hz(n) * 1.003, t, d + .05, l); l.frequency.setValueAtTime(3600, t); l.frequency.exponentialRampToValueAtTime(500, t + d); l.connect(g).connect(s); s.connect(mix); s.connect(salle); };
  const nappe = (ns, t, d, v = .05) => ns.forEach((n, i) => { const l = filtre("lowpass", 1100), g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .25); g.gain.setValueAtTime(v, t + d - .2); g.gain.linearRampToValueAtTime(0, t + d + .15); osc("sawtooth", hz(n), t, d + .2, l).detune.value = i * 5 - 6; osc("sawtooth", hz(n), t, d + .2, l).detune.value = 7 - i * 4; l.connect(g); g.connect(mix); g.connect(salle); });
  const cor = (n, t, d, v = .13) => { const l = filtre("lowpass", 500, 1), g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .05); g.gain.setValueAtTime(v * .85, t + d * .7); g.gain.linearRampToValueAtTime(0, t + d); l.frequency.linearRampToValueAtTime(500, t); l.frequency.linearRampToValueAtTime(1700, t + .12); osc("sawtooth", hz(n), t, d, l).detune.value = -5; osc("sawtooth", hz(n), t, d, l).detune.value = 5; l.connect(g); g.connect(mix); g.connect(salle); };
  const passage = (t) => { const l = filtre("bandpass", 400, 1.2), g = c.createGain(); g.gain.setValueAtTime(0, t - .1); g.gain.linearRampToValueAtTime(.2, t + .25); g.gain.linearRampToValueAtTime(0, t + .65); l.frequency.setValueAtTime(350, t - .1); l.frequency.exponentialRampToValueAtTime(3200, t + .35); l.frequency.exponentialRampToValueAtTime(700, t + .65); souffle(t - .1, .8, l); l.connect(g).connect(mix); };
  const clic = (t, n = 84, v = .12) => { const g = env(t, .001, .07, v); osc("sine", hz(n), t, .1, g); g.connect(mix); };

  // Ré mineur, si bémol, fa, do.
  const acc = [[38, [62, 65, 69]], [34, [58, 62, 65]], [41, [60, 65, 69]], [36, [60, 64, 67]]], arp = [0, 1, 2, 1, 3, 2, 1, 2];
  // Ouverture : une seule corde, puis la flamme prend.
  nappe([38, 45], 0, 1.8, .05); [[62, 0], [65, .5], [64, 1], [57, 1.5]].forEach(([n, t]) => corde(n, t + .02, .2, 0, .8));
  tambour(2, 65, 1); claque(2, .3); nappe([50, 57, 62, 65], 2, 2, .05); cor(62, 2, 1.4); cor(57, 2, 1.4, .09);
  [3, 3.25, 3.5, 3.625, 3.75, 3.875].forEach((t, i) => tambour(t, 82 + i * 6, .3 + i * .08));
  for (let m = 2; m < 17; m++) {
    const t = m * 2, [b, a] = acc[(m - 2) % 4], n = [...a, a[0] + 12], plein = m >= 10, calme = m === 5; // on respire pendant le décompte
    nappe(a, t, 2, plein ? .05 : .035);
    for (let i = 0; i < 8; i++) {
      const u = t + i * .25; if (!calme || i > 4) { basse(b, u, .2, i % 2 ? .17 : .3); charley(u + .125, plein ? .1 : .06); if (plein) charley(u, .05); }
      corde(n[arp[i]] + (plein ? 12 : 0), u, plein ? .1 : .13, i % 2 ? .4 : -.4);
    }
    if (!calme) { [0, .5, 1, 1.5].forEach((d) => caisse(t + d)); claque(t + .5); claque(t + 1.5); } else { caisse(t); caisse(t + 1.25); claque(t + 1.5); }
    if (plein) { tambour(t, 73, .6); tambour(t + .75, 82, .4); tambour(t + 1.25, 98, .35); }
  }
  // Thème au cor, du versus jusqu'à la fin.
  [[74, 20, .7], [72, 20.75, .25], [74, 21, .9], [70, 22, .7], [69, 22.75, .25], [70, 23, .9], [72, 24, .7], [69, 24.75, .25], [72, 25, .9], [74, 26, .5], [76, 26.5, .5], [77, 27, .9], [76, 28, .5], [74, 28.5, .5], [72, 29, .9], [74, 30, .7], [77, 30.75, .25], [76, 31, .9], [77, 32, .5], [79, 32.5, .5], [81, 33, .95]].forEach(([n, t, d]) => cor(n - 12, t, d, .1));
  tambour(34.5, 55, 1); claque(34.5, .35); caisse(34.5); [38, 50, 57, 62, 66, 69].forEach((n) => cor(n, 34.5, 3.3, .07)); nappe([50, 57, 62, 66], 34.5, 3, .05); basse(26, 34.5, 2.6, .4);
  [62, 66, 69, 74, 78, 81].forEach((n, i) => corde(n, 34.75 + i * .125, .13, i % 2 ? .4 : -.4, 1.2));
  // Bruitages, calés sur l'image.
  [4, 10, 16, 20, 26, 30, 33.9].forEach(passage); [9.3, 10.75, 16.95, 17.6].forEach((t) => clic(t));
  [0, 1, 2, 3, 4].forEach((i) => clic(10.9 + i * .25, 76, .2)); clic(12.15, 88, .24);
  tambour(17.72, 60, 1); [81, 86, 90].forEach((n, i) => corde(n, 18.1 + i * .08, .14, 0, .7));
  [27, 27.5, 28, 28.5].forEach((t) => { tambour(t, 58, .9); claque(t, .4); }); [81, 86, 88].forEach((n, i) => corde(n, 31 + i * .5, .2, 0, .7));
  // Limiteur : les crêtes sont arrondies et ne dépassent jamais 0,8, pour que l'AAC ne sature pas.
  const son = await c.startRendering(), seuil = .55, max = .8;
  for (let k = 0; k < 2; k++) { const d = son.getChannelData(k); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > seuil) d[i] = Math.sign(d[i]) * (seuil + (max - seuil) * Math.tanh((a - seuil) / (max - seuil))); } }
  return son;
}
