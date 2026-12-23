// Vos données, le calcul : on règle le service simulé (hero/engine.js) sur une partie de vos journées, on vérifie qu'il retrouve vos délais
// sur les autres, qu'il n'a jamais vues, et seulement alors on compare des horaires. S'il ne les retrouve pas, on le dit et on s'arrête là.
//
// Les arrivées sont les vôtres, à la minute près. Le reste d'un patient (examens, motif) est tiré au sort, à gravité et orientation égales.
import { P, SCHED, draw, rng, run, hourOf } from "../hero/engine.js";

const JOUR = 1440, { max, min, round, abs, floor, ceil, log, exp } = Math, BASE = structuredClone(P);
export const quantile = (a, u) => { const l = [...a].sort((x, y) => x - y), i = u * (l.length - 1), k = floor(i); return l.length ? l[k] + ((l[k + 1] ?? l[k]) - l[k]) * (i - k) : null; };
export const moyenne = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
/** Minute 0 du moteur : un mardi à minuit (dayOf). Le 1er janvier 1970 était un jeudi : cinq jours plus tard, un mardi. */
const mardi = (m) => floor((m - 5 * JOUR) / (7 * JOUR)) * 7 * JOUR + 5 * JOUR;

/* ---------- Les journées ---------- */
export const JOURS_MIN = 28, JOURS_MAX = 90;
/** La plus longue suite de journées entières sans trou, au plus 90, les plus récentes. Un trou : une journée à moins du quart de la journée médiane. */
export const periode = (l) => {
  if (!l.length) return null; const d0 = floor(l[0].a / JOUR), n = floor(l[l.length - 1].a / JOUR) - d0 + 1; if (n > 5000) return null; const c = Array(n).fill(0); for (const p of l) c[floor(p.a / JOUR) - d0]++; const med = quantile(c.filter(Boolean), .5); let best = [0, 0];
  for (let i = 1, a = 1; i < n; i++) { if (i === n - 1 || c[i] < med / 4) { if (i - a >= best[1] - best[0]) best = [a, i]; a = i + 1; } } let [a, b] = best; if (b - a > JOURS_MAX) a = b - JOURS_MAX; return { de: (d0 + a) * JOUR, a: (d0 + b) * JOUR, jours: b - a, trous: c.slice(1, -1).filter((x) => x < med / 4).length };
};
/** Ce que disent les données seules, sans aucun modèle. */
export const decrire = (l) => {
  const jours = new Set(l.map((p) => floor(p.a / JOUR))).size, h = Array.from({ length: 24 }, () => ({ n: 0, w: [] })), vus = l.filter((p) => p.m != null && !p.psa), los = l.filter((p) => !p.psa).map((p) => p.s - p.a); for (const p of l) { const q = h[hourOf(p.a)]; q.n++; if (p.m != null && !p.psa) q.w.push(p.m - p.a); else if (p.m == null) q.s = 1; }
  return { n: l.length, jours, parJour: l.length / jours, heures: h.map((q) => ({ n: q.n / jours, w: q.w.length >= 10 ? quantile(q.w, .5) : null })), attente: vus.length > l.length / 2 ? { med: quantile(vus.map((p) => p.m - p.a), .5), d9: quantile(vus.map((p) => p.m - p.a), .9) } : null, passage: { med: quantile(los, .5), d9: quantile(los, .9) }, hosp: l.filter((p) => p.hosp === true).length / max(1, l.filter((p) => p.hosp != null).length), hospConnu: l.filter((p) => p.hosp != null).length / l.length, triConnu: l.filter((p) => p.grav != null).length / l.length, psa: l.filter((p) => p.psa).length / l.length };
};

/* ---------- L'équipe ---------- */
// Un poste : { role, de, a, n }, en heures ; de 20 à 8, il passe minuit.
export const ROLES = { doc: "médecin", ide: "infirmier", br: "brancardier" };
const heures = (p) => { const d = ((p.a - p.de + 24) % 24) || 24; return Array.from({ length: d }, (_, i) => (p.de + i) % 24); };
export const horaire = (postes) => { const s = SCHED(); for (const k in ROLES) s[k] = Array(24).fill(0); for (const p of postes) for (const h of heures(p)) s[p.role][h] += p.n; return s; };
/** Une équipe de départ, de la taille du service : à corriger par l'hôpital. */
export const habituel = (parJour) => { const k = parJour / 62, n = (x) => max(1, round(x * k)), e = (x) => max(0, round(x * k)); return { box: max(3, round(parJour / 8)), postes: [{ role: "doc", de: 8, a: 20, n: n(1) }, { role: "doc", de: 20, a: 8, n: n(1) }, { role: "doc", de: 9, a: 23, n: n(1) }, { role: "ide", de: 7, a: 19, n: n(1) }, { role: "ide", de: 19, a: 7, n: n(1) }, { role: "ide", de: 10, a: 22, n: n(1) }, { role: "br", de: 8, a: 20, n: n(1) }, { role: "br", de: 20, a: 8, n: n(.7) }, ...(e(1) > 1 ? [] : [{ role: "br", de: 8, a: 20, n: 1 }])] }; };
/** Ce qui manque dans l'équipe : les heures sans personne. */
export const vides = (postes) => { const s = horaire(postes); return Object.keys(ROLES).map((k) => [k, s[k].map((v, h) => (v ? -1 : h)).filter((h) => h >= 0)]).filter(([, h]) => h.length); };

/* ---------- Le service simulé ---------- */
/** Les patients du modèle, un par passage réel : son heure, sa gravité et son orientation quand on les connaît. Qui est parti sans attendre a la patience qu'il a montrée ; qui a attendu en avait
    au moins autant. Réorienté dès le tri : un cas léger, rentré sans médecin en moins d'une heure ; si le fichier ne dit pas l'heure du médecin, on n'en suppose aucun. */
const habiller = (l, t0, graine) => { const r = rng(graine), med = l.some((p) => p.m != null), psa = l.some((p) => p.psa); return l.map((p) => { let q, amb = p.amb ?? r() < BASE.AMB; for (let k = 0; k < 300; k++) { q = draw(r, amb); if ((p.grav == null || q.grav === p.grav) && (p.hosp == null || q.hosp === p.hosp)) break; } if (p.grav != null) q.grav = p.grav; if (p.hosp != null) q.hosp = p.hosp; q.reo = med && p.m == null && !p.psa && !p.hosp && q.grav === 1 && p.s - p.a < 60; if (psa) q.patience = p.psa ? p.s - p.a : max(q.patience, (p.m ?? p.s) - p.a); if (q.grav === 4) q.patience = Infinity; return { ...q, t: p.a - t0 }; }); };
/** Règle le moteur : la place, les machines, et trois facteurs. doc : le temps des médecins ; delai : laboratoire, imagerie, avis, départ ; lits : ceux que les étages libèrent. */
const regler = (S, k, plus = {}) => {
  const d = S.parJour, box = S.box + (plus.box || 0), cc = round(box * .25); Object.assign(P, { CC: cc, BOX: box - cc, SAUV: max(1, round(d / 40)), RADIOS: ceil(d / 90), SCANS: ceil(d / 90), EXAM: BASE.EXAM.map((v) => v * k.doc), SYN: BASE.SYN * k.doc, LAB: BASE.LAB * k.delai, READ: Object.fromEntries(Object.entries(BASE.READ).map(([n, v]) => [n, v * k.delai])), AVIS: BASE.AVIS * k.delai, OUT: BASE.OUT * k.delai, AVAL: BASE.AVAL.map((v) => v * S.hospJour / 9.7 * k.lits), AVAL_MAX: max(1, round(BASE.AVAL_MAX * S.hospJour / 9.7)) });
};
const equipe = (S, postes) => { const s = horaire(postes); s.iao = S.debit.map((n) => max(1, ceil(n * BASE.TRI / 60 / .8))); return s; };
/** Fait vivre le service sur les journées lues, et rend les patients arrivés après la première, qui sert à le remplir. */
const vivre = (S, arr, k, postes, plus) => { regler(S, k, plus); const t0 = floor(arr[0].t / JOUR) * JOUR, t1 = (floor(arr[arr.length - 1].t / JOUR) + 1) * JOUR; return run(arr, equipe(S, postes), { aval: 1 }, t0, t1 + JOUR).filter((p) => p.t >= t0 + JOUR); };
const mesurer = (l) => { const vus = l.filter((p) => !p.psa && !p.open && !p.reoriented).map((p) => p.wait), f = l.filter((p) => !p.psa && p.outAt != null), d = f.map((p) => p.outAt - p.t), par = (h) => f.filter((p) => !!p.hosp === h).map((p) => p.outAt - p.t); return { attente: quantile(vus, .5), attente9: quantile(vus, .9), passage: quantile(d, .5), passage9: quantile(d, .9), rentres: quantile(par(false), .5), hosp: quantile(par(true), .5) }; };
const reel = (l) => { const f = l.filter((p) => !p.psa), d = f.map((p) => p.s - p.a), v = f.filter((p) => p.m != null), par = (h) => { const q = f.filter((p) => p.hosp === h).map((p) => p.s - p.a); return q.length >= 40 ? quantile(q, .5) : null; }; const w = v.length > f.length / 2 ? v.map((p) => p.m - p.a) : null; return { attente: w && quantile(w, .5), attente9: w && quantile(w, .9), passage: quantile(d, .5), passage9: quantile(d, .9), rentres: par(false), hosp: par(true) }; };
/** La médiane par tranche de trois heures d'arrivée : l'attente avant le médecin si on la connaît, sinon la durée de passage. C'est elle qui trahit un mauvais modèle : une moyenne se règle toujours, une journée entière non. */
const parTranche = (l, val) => { const T = Array.from({ length: 8 }, () => []); for (const [t, v] of l.map(val)) if (v != null) T[floor(hourOf(t) / 3)].push(v); return T.map((q) => ({ n: q.length, v: q.length >= 10 ? quantile(q, .5) : null })); };
const trReel = (l, delai) => parTranche(l, (p) => [p.a, p.psa ? null : delai ? (p.m == null ? null : p.m - p.a) : p.s - p.a]), trSimule = (l, delai) => parTranche(l, (p) => [p.t, p.psa || p.open ? null : delai ? (p.reoriented ? null : p.wait) : p.outAt == null ? null : p.outAt - p.t]);
/** L'écart moyen d'une tranche à l'autre, rapporté à la moyenne, pesé par les arrivées. */
const forme = (R, V) => { let e = 0, m = 0; R.forEach((q, i) => { if (q.v != null && V[i].v != null) { e += q.n * abs(q.v - V[i].v); m += q.n * q.v; } }); return m ? e / m : 0; };
/** Ce que l'on demande au réglage de retrouver, et son poids. */
const VISE = { attente: 2, attente9: .7, passage: 1.5, passage9: .5, rentres: 1, hosp: 1 };
const ecart = (v, r) => { let e = 0; for (const k in VISE) if (r[k] != null) e += VISE[k] * log((v[k] + 5) / (r[k] + 5)) ** 2; return e; };

/* ---------- Les trois temps ---------- */
/** Prépare : deux tiers des journées pour régler, le dernier tiers pour vérifier. */
export const preparer = (l, per, { box, postes }) => {
  const t0 = mardi(per.de), q = l.filter((p) => p.a >= per.de && p.a < per.a), coupe = per.de + round(per.jours * 2 / 3) * JOUR, debit = Array(24).fill(0); for (const p of q) debit[hourOf(p.a)] += 1 / per.jours; const connus = q.filter((p) => p.hosp != null).length;
  return { l: q, t0, per, coupe, box, postes, debit, parJour: q.length / per.jours, hospJour: max(1, (connus > q.length / 2 ? q.filter((p) => p.hosp).length / connus : .16) * q.length / per.jours) };
};
const part = (S, essai) => S.l.filter((p) => (essai ? p.a >= S.coupe : p.a < S.coupe)), utile = (l) => { const d = (floor(l[0].a / JOUR) + 1) * JOUR; return l.filter((p) => p.a >= d); };
/** Le réglage, le meilleur d'abord, puis ceux qui le valent presque : on part de plusieurs points, puis on avance à pas de plus en plus courts. avance(u) : de 0 à 1. */
export const caler = (S, avance = () => {}) => {
  const l = part(S, false), A = [11, 12].map((g) => habiller(l, S.t0, g)), vrai = reel(utile(l)), B = { doc: [.3, 3], delai: [.2, 4], lits: [.4, 3] }, delai = vrai.attente != null, TR = trReel(utile(l), delai), juge = (k) => moyenne(A.map((arr) => { const v = vivre(S, arr, k, S.postes); return ecart(mesurer(v), vrai) + 1.5 * forme(TR, trSimule(v, delai)) ** 2; })); const vus = [], noms = vrai.hosp != null ? ["doc", "delai", "lits"] : ["doc", "delai"], r = rng(9), ESSAIS = 150; let n = 0; const tente = (k) => { const q = { k, e: juge(k) }; vus.push(q); avance(min(1, ++n / (18 + ESSAIS))); return q; };
  for (const doc of [.6, 1, 1.5]) for (const delai of [.7, 1.2, 1.9]) for (const lits of noms.length > 2 ? [.7, 1.4] : [1]) tente({ doc, delai, lits });
  // Quatre départs, menés de front ; un pas au hasard dans toutes les directions à la fois, car les trois facteurs se compensent. Le plus mauvais départ s'arrête à mi-chemin.
  let pistes = [...vus].sort((a, b) => a.e - b.e).slice(0, 4).map((q) => ({ ...q, pas: .3 })); for (let i = 0; i < ESSAIS; i++) { if (i === ESSAIS / 2) pistes = pistes.sort((a, b) => a.e - b.e).slice(0, 2); const p = pistes[i % pistes.length], k = { ...p.k }; for (const c of noms) k[c] = max(B[c][0], min(B[c][1], k[c] * exp(p.pas * 1.7 * (r() + r() - 1)))); const q = tente(k); if (q.e < p.e) { p.k = q.k; p.e = q.e; p.pas = min(.4, p.pas * 1.35); } else p.pas = max(.02, p.pas * .9); }
  const best = pistes.sort((a, b) => a.e - b.e)[0];
  // Plusieurs réglages imitent presque aussi bien les mêmes journées. On en garde trois, les plus différents : une conclusion qui dépend du choix n'en est pas une.
  const loin = (a, b) => ["doc", "delai", "lits"].reduce((s, c) => s + log(a[c] / b[c]) ** 2, 0), garde = [best.k], bons = vus.filter((q) => q.e <= best.e * 1.4 + .003); while (garde.length < 3) { const q = bons.map((x) => [min(...garde.map((g) => loin(x.k, g))), x.k]).sort((a, b) => b[0] - a[0])[0]; if (!q || q[0] < .002) break; garde.push(q[1]); }
  return garde;
};
/** Ce que l'on accepte : 20 % ou cinq minutes sur l'attente, 15 % ou dix minutes sur les durées. */
export const TOLERE = { attente: [.2, 5], passage: [.15, 10], rentres: [.15, 10], hosp: [.2, 20] }, FORME = .25;
/** La vérification, sur les journées que le réglage n'a pas vues : trois tirages, et l'attente par tranche de trois heures. */
export const verifier = (S, [k]) => {
  const l = part(S, true), u = utile(l), vrai = reel(u), T = [21, 22, 23].map((g) => vivre(S, habiller(l, S.t0, g), k, S.postes)), M = T.map(mesurer), simule = Object.fromEntries(Object.keys(vrai).map((c) => [c, moyenne(M.map((m) => m[c] ?? 0))])), lignes = Object.keys(TOLERE).filter((c) => vrai[c] != null).map((c) => ({ c, vrai: vrai[c], simule: simule[c], ok: abs(simule[c] - vrai[c]) <= max(TOLERE[c][0] * vrai[c], TOLERE[c][1]) }));
  const delai = vrai.attente != null, R = trReel(u, delai), V = trSimule(T.flat(), delai), f = forme(R, V);
  return { ok: f <= FORME && lignes.every((q) => q.ok), forme: f, formeOk: f <= FORME, lignes, delai, heures: R.map((q, i) => ({ h: i * 3, vrai: q.v, simule: V[i].v })), n: u.length, jours: floor((S.per.a - S.coupe) / JOUR) - 1 };
};

/* ---------- Les essais ---------- */
const COUT = (l) => moyenne(l.filter((p) => !p.reoriented).map((p) => (p.psa ? max(BASE.PSA, p.wait) : p.wait)));
/** Décaler une personne d'un poste, sans une heure de plus ; jamais une heure sans personne là où il y avait quelqu'un. */
const decaler = (postes, i, d) => { const p = postes[i], l = postes.map((q) => ({ ...q })); if (p.n > 1) l[i].n--; else l.splice(i, 1); l.push({ ...p, n: 1, de: (p.de + d + 24) % 24, a: (p.a + d + 24) % 24, bouge: d, etait: p }); const a = horaire(postes)[p.role], b = horaire(l)[p.role]; return b.some((v, h) => !v && a[h]) ? null : l; };
/** Cherche sur les journées du réglage, puis mesure le meilleur de chaque sorte sur celles de la vérification : un essai chanceux ne passe pas. */
export const essayer = (S, K, avance = () => {}) => {
  const k = K[0];
  const arr = habiller(part(S, false), S.t0, 31), juge = (postes, plus) => COUT(vivre(S, arr, k, postes, plus)), base = juge(S.postes); let n = 0; const DEC = [-4, -3, -2, -1, 1, 2, 3, 4], total = S.postes.length * DEC.length * 2 + 40, tour = () => avance(min(.9, .9 * ++n / total)), sortes = [];
  const meilleur = (cands) => { let b = null; for (const c of cands) { const e = juge(c.postes || S.postes, c.plus); tour(); if (!b || e < b.e) b = { ...c, e }; } return b; }, decales = (postes) => postes.flatMap((p, i) => (heures(p).length === 24 || p.bouge ? [] : DEC.map((d) => ({ postes: decaler(postes, i, d) })).filter((c) => c.postes)));
  const un = meilleur(decales(S.postes)); if (un && un.e < base) { sortes.push({ sorte: "un", ...un }); const deux = meilleur(decales(un.postes)); if (deux && deux.e < un.e) sortes.push({ sorte: "deux", ...deux }); }
  for (const role of Object.keys(ROLES)) { const b = meilleur(Array.from({ length: 8 }, (_, i) => { const de = 8 + 2 * i, p = { role, de: de % 24, a: (de + 4) % 24, n: 1, neuf: true }; return { postes: [...S.postes, p], poste: p }; })); sortes.push({ sorte: "renfort", role, ...b }); } sortes.push({ sorte: "box", plus: { box: 2 }, postes: S.postes });
  // La mesure : mêmes patients avant et après, sur trois tirages, jour par jour.
  const l = part(S, true), A = [41, 42, 43].map((g) => habiller(l, S.t0, g)), jours = (postes, plus, k) => { const J = new Map(); for (const a of A) for (const p of vivre(S, a, k, postes, plus || {})) { const d = floor(p.t / JOUR), q = J.get(d) || J.set(d, { n: 0, w: 0, s: 0, m: 0, psa: 0 }).get(d); if (!p.reoriented) { q.n++; q.w += p.wait; } if (p.psa) q.psa++; else if (p.outAt != null) { q.s += p.outAt - p.t; q.m++; } } return J; }, avant = K.map((k) => jours(S.postes, null, k)), somme = (J, c) => [...J.values()].reduce((a, q) => a + q[c], 0), resume = (J) => ({ attente: somme(J, "w") / somme(J, "n"), passage: somme(J, "s") / somme(J, "m"), psa: somme(J, "psa") / somme(J, "n") });
  const note = (J0, J) => { const D = [...J].map(([d, q]) => [J0.get(d), q]).filter(([a]) => a), N = D.reduce((a, [q]) => a + q.n, 0), g = resume(J0).attente - resume(J).attente, m = D.length; return { g, e: 1.96 * Math.sqrt(D.reduce((a, [x, y]) => a + (x.w - y.w - g * x.n) ** 2, 0) * m / max(1, m - 1)) / N }; };
  const essais = sortes.map((s, i) => { const J = K.map((k) => jours(s.postes, s.plus, k)), G = J.map((q, j) => note(avant[j], q)), gain = moyenne(G.map((q) => q.g)); avance(.9 + .1 * (i + 1) / sortes.length); return { ...s, ...resume(J[0]), gain, bas: min(...G.map((q) => q.g - q.e)), haut: max(...G.map((q) => q.g + q.e)), sur: G.every((q) => q.g > q.e) && gain >= 1 }; });
  return { avant: resume(avant[0]), essais, jours: avant[0].size, reglages: K.length };
};

/* ---------- L'hôpital d'essai ---------- */
/** Un fichier fabriqué par ce même moteur, avec d'autres réglages : il montre comment la page marche, il ne prouve pas sa précision. */
const POSTES = [["doc", 8, 20, 2], ["doc", 20, 8, 1], ["doc", 11, 21, 1], ["ide", 7, 19, 2], ["ide", 19, 7, 2], ["ide", 11, 23, 1], ["br", 8, 20, 2], ["br", 20, 8, 1]].map(([role, de, a, n]) => ({ role, de, a, n }));
export const exemple = (jours = 63, postes = POSTES, { d = 74, box = 11, k = { doc: 1.17, delai: 1.3, lits: .95 }, graine = 2027 } = {}) => {
  const S = { parJour: d, hospJour: d * .172, box, debit: BASE.HOURS.map((h) => h / 100 * d) }, r = rng(graine), arr = [], deb = Date.UTC(2026, 8, 1) / 60000, t0 = mardi(deb), z = deb - t0; for (let t = z; ;) { const lam = d * BASE.HOURS[hourOf(t)] / 100 / 60; t -= log(1 - r()) / lam; if (t >= z + jours * JOUR) break; arr.push({ ...draw(r, r() < BASE.AMB), t }); }
  regler(S, k); const l = run(arr, equipe(S, postes), { aval: 1 }, z, z + (jours + 2) * JOUR).filter((p) => !p.open && (p.outAt || p.psa)).sort((a, b) => a.t - b.t), ecrit = (m) => { const x = new Date((t0 + round(m)) * 60000), n = (v) => String(v).padStart(2, "0"); return `${n(x.getUTCDate())}/${n(x.getUTCMonth() + 1)}/${x.getUTCFullYear()} ${n(x.getUTCHours())}:${n(x.getUTCMinutes())}`; };
  return { box, postes, texte: "Arrivée;Tri;Premier contact médecin;Sortie;Mode de sortie;Transport\n" + l.map((p) => [ecrit(p.t), p.grav === 4 ? 1 : p.grav === 3 ? 2 : p.grav === 2 ? 3 : p.uTri < .6 ? 4 : 5, p.psa || p.reoriented ? "" : ecrit(p.t + p.wait), ecrit(max(p.t + 1, p.psa ? p.t + p.wait : p.outAt)), p.psa ? "Parti sans attendre" : p.hosp ? "Hospitalisation" : "Domicile", p.amb ? "Ambulance" : "Moyens personnels"].join(";")).join("\n") + "\n" };
};
