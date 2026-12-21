// Les données du modèle : qui vient, quand, dans quel état, et combien de temps prend chaque geste.
//
// [D] = mesuré. DREES, enquête Urgences 2023 (58 500 patients, 719 services) : Études et Résultats n° 1334 (mars 2025),
//       1372 et 1373 (juin 2026). Échelle de tri : SFMU, FRENCH V1.1. Score d'alerte : Royal College of Physicians, NEWS2.
// [H] = hypothèse. Aucune source publique ne donne le chiffre : il est choisi pour que l'ensemble retombe sur les mesures [D].
// node art/calibrage.mjs compare le modèle aux mesures.

export const P = {
  CC: 2, BOX: 6, SAUV: 2, UHCD: 3,   // salles du circuit court, box, déchocage, lits d'UHCD : le plan dessiné
  // Les gestes, en minutes (médianes ; chaque patient a son facteur, voir draw). [H]
  CALL: 5,                            // s'asseoir, être appelé, entrer au tri
  TRI: 8, TRI_AMB: 6,                 // le tri par l'infirmière d'accueil (la SFMU compte 5 à 8 patients par heure et par infirmière)
  EXAM: [0, 14, 21, 28, 38],           // premier examen médical, dossier compris, par gravité
  SYN: 10,                             // le médecin relit les résultats, conclut, explique
  INST: 9, ECG: 4,                    // installation, constantes, prise de sang, perfusion ; l'ECG en plus
  LAB: 70,                            // du prélèvement au résultat, transport compris (44 à 107 min en médiane dans la littérature)
  RADIO: 7, SCAN: 14,                 // le temps en salle
  READ: { radio: 18, radioW: 18, scan: 50 }, // jusqu'au compte rendu
  AVIS: 65,                           // un spécialiste rappelle, ou descend
  FIND: 10,                           // [D] trouver un lit d'étage quand il y en a un (médiane)
  OUT: 12,                             // ordonnance, courrier, départ
  // Les trajets, mesurés dans la simulation visible (node art/essai.mjs).
  WALK: 8, CCWALK: 8, DOCWALK: 1, IDEWALK: 1, RADIO_WALK: 8, RADIO_TRIP: 8, SCAN_TRIP: 8, HOSP_TRIP: 10, AWAY: 9, UHCD_TRIP: 9,
  AMB: .27,                           // [D] 13 % en ambulance, 13 % par les pompiers, 1 % par le SMUR
  REO: .068,                          // part des cas légers venus à pied réorientés vers la ville ; [D] 3,4 % de l'ensemble
  TARGET: [0, 120, 60, 20, 1],        // délai maximal avant le médecin, par gravité (FRENCH)
  PSA: 240,                           // ce que coûte, en minutes, un patient parti sans soins [H]
  COST: { doc: 100, ide: 45, iao: 50, br: 35, uhcd: 110 }, // euros de l'heure [H]
  MIN_STAFF: { doc: 1, ide: 1, iao: 1, br: 1, uhcd: 0 },
  MAX_STAFF: { doc: 6, ide: 6, iao: 2, br: 4, uhcd: 1 },
  DAY: 62,                            // passages par jour : un service de 41 à 80 passages
  // [D] 74 % des arrivées entre 8 h et 20 h, 10 % entre minuit et 8 h, 4,6 % entre 8 h et 9 h ; la forme entre ces repères est [H].
  HOURS: [2.1, 1.6, 1.25, 1, .9, .9, 1, 1.25, 4.6, 6.4, 7, 6.6, 5.7, 6.1, 6.6, 6.3, 6.4, 6.5, 6.2, 5.6, 5.1, 4.4, 3.7, 2.8],
  // Lundi à dimanche : le pic du lundi est documenté, sa hauteur est [H] ; les étages libèrent moins de lits le week-end [H].
  WEEK: [1.1, 1, .99, .98, 1, .97, .96], WEEK_BEDS: [1, 1, 1, 1, 1.1, .6, .5],
  // Les lits que les étages libèrent, heure par heure : les sorties se font l'après-midi [H].
  AVAL: [.2, .2, .1, .1, .1, .1, .2, .3, .4, .6, .9, 1, .8, .9, 1.4, 1.6, 1.6, 1.4, 1.1, .8, .6, .5, .4, .3],
  AVAL_MAX: 2                         // au-delà, un lit libre part à une hospitalisation programmée [H],
};
P.LAMBDA = P.HOURS.map((h) => h / 100 * P.DAY);
export const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
// L'enquête a eu lieu un mardi ; le jeu commence un mardi.
export const dayOf = (t) => (((Math.floor(t / 1440) + 1) % 7) + 7) % 7;

// Les motifs : [nom, poids à pied, poids en véhicule, gravités 1..4, âges [min, médian, max], bio, ECG, radio, scanner ou écho, avis, hospitalisation]
export const MOTIFS = [
  ["Entorse de la cheville", 8, 1, [0.93, 0.07, 0, 0], [9, 27, 65], 0, 0, .75, 0, 0, .01],
  ["Plaie à suturer", 9.5, 1.5, [0.842, 0.14, 0.018, 0], [2, 31, 88], .02, 0, .15, 0, .1, .03],
  ["Douleur abdominale", 7, 3, [0.56, 0.35, 0.09, 0], [8, 36, 90], .85, .12, .05, .42, .22, .18],
  ["Douleur thoracique", 4.6, 4.2, [0.365, 0.38, 0.225, 0.03], [18, 52, 92], .97, 1, .6, .12, .18, .24],
  ["Chute de personne âgée", 1, 6, [0.397, 0.44, 0.153, 0.01], [75, 86, 100], .6, .55, .8, .45, .15, .36],
  ["Fièvre", 10, 1.8, [0.716, 0.23, 0.054, 0], [0, 12, 90], .45, .06, .3, .05, .04, .13],
  ["Malaise", 2.4, 4.4, [0.455, 0.4, 0.14, 0.005], [14, 52, 94], .85, 1, .06, .16, .1, .19],
  ["Essoufflement", 3.2, 4.2, [0.289, 0.32, 0.351, 0.04], [1, 62, 96], .82, .75, .85, .16, .15, .42],
  ["Traumatisme crânien", 5.2, 3.6, [0.697, 0.23, 0.068, 0.005], [1, 24, 95], .12, 0, .04, .45, .06, .08],
  ["Fracture du poignet", 6, .8, [0.651, 0.34, 0.009, 0], [5, 33, 90], .06, 0, 1, .03, .25, .07],
  ["Colique néphrétique", 2.6, .8, [0.34, 0.48, 0.18, 0], [20, 43, 70], 1, 0, .02, .62, .12, .1],
  ["Céphalées", 3, .8, [0.649, 0.27, 0.081, 0], [8, 36, 82], .45, .03, 0, .38, .12, .08],
  ["Angine", 6.5, 0, [0.97, 0.03, 0, 0], [2, 16, 50], .04, 0, 0, 0, .03, .01],
  ["Intoxication", .7, 3, [0.396, 0.35, 0.234, 0.02], [15, 34, 65], .8, .75, 0, .06, .4, .22],
  ["AVC suspecté", .3, 1.6, [0, .05, .62, .33], [42, 74, 97], 1, 1, .02, 1, .95, .82],
  ["Détresse vitale", 0, .55, [0, 0, 0, 1], [30, 70, 92], 1, 1, .5, .4, .8, .95],
  ["Lombalgie", 4.2, 1.2, [0.881, 0.11, 0.009, 0], [18, 44, 82], .08, 0, .12, .04, .03, .03],
  ["Brûlure", 1.2, .25, [0.793, 0.18, 0.027, 0], [1, 28, 75], 0, 0, 0, 0, .12, .05],
  ["Fracture de la cheville", 2.2, 1.7, [0.502, 0.48, 0.018, 0], [10, 44, 88], .12, 0, 1, .06, .5, .24],
  ["Accident de la route", 0, 1.2, [0.288, 0.39, 0.252, 0.07], [15, 33, 82], .75, .3, .75, .5, .3, .3],
  ["Gastro-entérite", 4, 0.4, [0.861, 0.13, 0.009, 0], [0, 7, 80], .3, 0, 0, .03, .02, .06],
  ["Crise d'angoisse", 3, 2, [0.59, 0.32, 0.09, 0], [14, 33, 75], .3, .35, 0, .01, .75, .14],
  ["Altération de l'état général", 1, 3.6, [0.339, 0.48, 0.171, 0.01], [48, 82, 100], .97, .75, .55, .28, .18, .5],
  ["Réaction allergique", 2.6, .7, [0.787, 0.14, 0.063, 0.01], [1, 27, 75], .06, .08, 0, 0, .04, .04],
  ["Infection urinaire", 4, .5, [0.753, 0.22, 0.027, 0], [2, 40, 92], .9, 0, 0, .15, .08, .1],
  ["Palpitations", 1.3, 0.8, [0.423, 0.37, 0.202, 0.005], [17, 54, 90], .9, 1, .15, .02, .22, .16],
];
export const AVP = 19, TRAUMA = [0, 1, 4, 8, 9, 17, 18, 19], GASTRO = [2, 20], CARDIO = [3, 6, 15, 25];

// Le soin qui suit la décision du médecin : [minutes, où, ce qu'on fait]. platre : dans la salle des plâtres.
export const CARE = [
  [9, "box", "Pose d'une attelle"], [18, "box", "Points de suture"], [6, "box", "Antalgique"], [5, "box", "Traitement"], [9, "box", "Pansements"], [5, "box", "Paracétamol"], [4, "box", "Resucrage"],
  [12, "box", "Aérosol"], [14, "box", "Points de suture"], [22, "platre", "Pose du plâtre"], [7, "box", "Antalgique"], [5, "box", "Antalgique"], [3, "box", "Ordonnance"], [6, "box", "Perfusion"], [5, "box", "Traitement"],
  [8, "box", "Traitement"], [6, "box", "Injection"], [15, "box", "Pansement de brûlure"], [24, "platre", "Pose du plâtre"], [12, "box", "Pansements"],
  [5, "box", "Réhydratation"], [8, "box", "Écoute et anxiolytique"], [8, "box", "Perfusion"], [6, "box", "Antihistaminique"], [4, "box", "Antibiotique"], [5, "box", "Traitement"],
];

// Ce que l'on lit sur la fiche : [bilan demandé, radio, scanner ou écho, premier traitement, conclusion simple, conclusion si hospitalisé]
export const DETAIL = [
  ["", "Cheville", "", "Glace, paracétamol", "Entorse, pas de fracture", "Entorse grave"],
  ["NFS, coagulation", "Main", "", "Nettoyage, anesthésie locale", "Plaie simple, suturée", "Atteinte d'un tendon"],
  ["NFS, CRP, lipase", "Abdomen", "Scanner abdominal", "Paracétamol, antispasmodique", "Douleur sans gravité", "Appendicite"],
  ["Troponine, NFS", "Thorax", "Angioscanner", "Aspirine si coronaire", "Douleur pariétale", "Syndrome coronarien"],
  ["NFS, ionogramme, CPK", "Bassin, hanche", "Scanner cérébral", "Paracétamol, réchauffement", "Contusions", "Fracture du col du fémur"],
  ["NFS, CRP, hémocultures", "Thorax", "Échographie", "Paracétamol", "Infection virale", "Pneumopathie"],
  ["Glycémie, troponine, NFS", "Thorax", "Scanner cérébral", "Position allongée, glycémie", "Malaise vagal", "Trouble du rythme"],
  ["Gaz du sang, BNP, NFS", "Thorax", "Angioscanner", "Oxygène, aérosol", "Bronchite", "Décompensation cardiaque"],
  ["NFS, coagulation", "Rachis cervical", "Scanner cérébral", "Paracétamol, surveillance", "Traumatisme bénin", "Hématome intracrânien"],
  ["NFS", "Poignet", "Scanner du poignet", "Immobilisation, antalgique", "Fracture non déplacée", "Fracture à opérer"],
  ["Créatinine, bandelette", "Abdomen", "Scanner sans injection", "Anti-inflammatoire", "Calcul, sortie sous traitement", "Calcul infecté"],
  ["NFS, CRP", "", "Scanner cérébral", "Paracétamol, repos au calme", "Migraine", "Bilan en neurologie"],
  ["NFS", "", "", "Paracétamol", "Angine", "Phlegmon"],
  ["Paracétamolémie, alcoolémie", "", "Scanner cérébral", "Surveillance, perfusion", "Surveillance terminée", "Intoxication à surveiller"],
  ["Coagulation, glycémie", "Thorax", "Imagerie cérébrale", "Alerte neurovasculaire", "Accident transitoire", "AVC ischémique"],
  ["Gaz du sang, lactates", "Thorax", "Scanner corps entier", "Réanimation", "Stabilisé", "Admis en réanimation"],
  ["Bandelette, CRP", "Rachis lombaire", "Scanner lombaire", "Antalgique, myorelaxant", "Lumbago", "Hernie déficitaire"],
  ["", "", "", "Refroidissement, antalgique", "Brûlure superficielle", "Brûlure profonde"],
  ["NFS, coagulation", "Cheville", "Scanner de la cheville", "Immobilisation, antalgique", "Fracture non déplacée", "Fracture à opérer"],
  ["NFS, groupe, lactates", "Thorax, bassin", "Scanner corps entier", "Collier, antalgique", "Contusions", "Fractures multiples"],
  ["Ionogramme, NFS", "", "Échographie", "Solution de réhydratation", "Gastro-entérite", "Déshydratation"],
  ["Ionogramme, TSH", "", "Scanner cérébral", "Mise au calme", "Crise passée", "Hospitalisé en psychiatrie"],
  ["NFS, ionogramme, CRP", "Thorax", "Scanner abdominal", "Perfusion", "Retour avec aides", "Bilan en gériatrie"],
  ["Tryptase", "", "", "Antihistaminique", "Urticaire", "Réaction sévère surveillée"],
  ["Bandelette, ECBU, CRP", "", "Échographie rénale", "Paracétamol", "Cystite", "Pyélonéphrite"],
  ["Ionogramme, troponine, TSH", "Thorax", "Échographie cardiaque", "Repos, scope", "Extrasystoles bénignes", "Fibrillation auriculaire"],
];

/* ---------- L'état du patient ---------- */
// Ce que chaque motif dérègle, à pleine intensité : fréquence cardiaque, tension, fréquence respiratoire, saturation, température,
// conscience (Glasgow) ; puis la douleur (0 à 10) et la fièvre, présentes dès les cas légers. [H], bornés par les seuils de la grille FRENCH.
const SIG = {
  0: [8, 4, 2, 0, 0, 0, 5, 0], 1: [10, 4, 2, 0, 0, 0, 4, 0], 2: [24, -14, 5, 0, .4, 0, 6, .3], 3: [26, 18, 8, -5, 0, 0, 6, 0], 4: [16, 10, 4, -3, -.6, -1, 5, 0], 5: [42, -26, 11, -5, .6, -1, 2, 2],
  6: [-18, -34, 2, -2, 0, -2, 1, 0], 7: [34, 12, 19, -11, .3, -1, 2, .4], 8: [8, 14, 2, -1, 0, -4, 5, 0], 9: [14, 8, 3, 0, 0, 0, 6, 0], 10: [22, 18, 5, 0, .2, 0, 8, .1], 11: [8, 20, 2, 0, .2, -1, 7, .1],
  12: [10, 0, 2, 0, .1, 0, 5, 1.6], 13: [16, -20, -5, -6, -.5, -6, 1, 0], 14: [10, 48, 4, -3, 0, -4, 1, 0], 15: [30, -48, 8, -12, -.6, -9, 0, 0], 16: [8, 6, 2, 0, 0, 0, 7, 0], 17: [22, 0, 4, 0, 0, 0, 7, 0],
  18: [16, 10, 3, 0, 0, 0, 7, 0], 19: [40, -38, 10, -7, -.5, -4, 7, 0], 20: [28, -20, 4, 0, .2, 0, 4, 1], 21: [34, 16, 12, 0, 0, 0, 1, 0], 22: [20, -20, 6, -5, .3, -2, 2, .5], 23: [36, -34, 11, -7, 0, 0, 2, 0], 24: [24, -16, 5, 0, .5, 0, 5, 1.3], 25: [72, -18, 5, -3, 0, 0, 1, 0],
};
const K = [0, .15, .45, .8, 1.15], clampv = (v, a, b) => Math.max(a, Math.min(b, v));
/** Les constantes d'un patient au départ. hr, sbp, dbp, rr, spo2, temp, gcs, pain. */
export const vitals = (info, r = Math.random) => {
  const a = info.age, n = () => r() + r() + r() - 1.5, s = SIG[info.motif];
  const base = { hr: a < 2 ? 132 : a < 6 ? 108 : a < 12 ? 92 : a < 16 ? 82 : 74, sbp: a < 16 ? 88 + 2 * a : 116 + (a - 16) * .38, rr: a < 2 ? 34 : a < 6 ? 25 : a < 12 ? 20 : 15, spo2: a > 75 ? 96.2 : 98.2, temp: 36.8 };
  base.hr += 9 * n(); base.sbp += 11 * n(); base.rr += 1.6 * n(); base.spo2 += .8 * n(); base.temp += .3 * n();
  const v = { base, s, k: K[info.grav] * (1 + .16 * n()), pain0: clampv(s[6] + 1.6 * n(), 0, 10), tx: {}, worse: 0 }; aim(v); for (const q of KEYS) v[q] = v.to[q]; return v;
};
const KEYS = ["hr", "sbp", "dbp", "rr", "spo2", "temp", "gcs", "pain"];
// Vers quoi il tend : son état de fond, ce que la maladie dérègle, ce que le traitement corrige.
const aim = (v) => {
  const { base: b, s, tx } = v, k = v.k + v.worse, f = tx.fluid ? .4 : 1, o = tx.o2 ? .3 : 1, g = tx.stable ? .35 : 1, p = tx.pain ? .35 : 1;
  const sbp = b.sbp + s[1] * k * f * g; v.to = { hr: b.hr + s[0] * k * (.45 + .3 * f + .25 * p) * g, sbp, dbp: sbp * .6 + 3, rr: Math.max(6, b.rr + s[2] * k * (.5 + .5 * o)), spo2: Math.min(100, b.spo2 + s[3] * k * o), temp: b.temp + (s[4] * k + s[7]) * (tx.temp ? .35 : 1), gcs: Math.max(3, 15 + s[5] * k * g), pain: clampv(v.pain0 * p, 0, 10) };
};
const TAU = { hr: 6, sbp: 9, dbp: 9, rr: 6, spo2: 3, temp: 45, gcs: 15, pain: 18 };
/** Fait vivre les constantes pendant m minutes. */
export const live = (v, m) => { aim(v); for (const q of KEYS) v[q] += (v.to[q] - v[q]) * (1 - Math.exp(-m / TAU[q])); };
/** NEWS2 (Royal College of Physicians, 2017, échelle SpO2 n° 1). Pour les 16 ans et plus. */
export const news2 = (v, o2 = !!v.tx?.o2) => {
  const h = Math.round(v.hr), b = Math.round(v.sbp), r = Math.round(v.rr), s = Math.round(v.spo2), t = Math.round(v.temp * 10) / 10;
  return (r <= 8 ? 3 : r <= 11 ? 1 : r <= 20 ? 0 : r <= 24 ? 2 : 3) + (s <= 91 ? 3 : s <= 93 ? 2 : s <= 95 ? 1 : 0) + (o2 ? 2 : 0) + (b <= 90 ? 3 : b <= 100 ? 2 : b <= 110 ? 1 : b <= 219 ? 0 : 3)
    + (h <= 40 ? 3 : h <= 50 ? 1 : h <= 90 ? 0 : h <= 110 ? 1 : h <= 130 ? 2 : 3) + (Math.round(v.gcs) < 15 ? 3 : 0) + (t <= 35 ? 3 : t <= 36 ? 1 : t <= 38 ? 0 : t <= 39 ? 1 : 2);
};
/** Le niveau de tri de la grille FRENCH. */
export const triLevel = (i) => (i.grav === 4 ? "1" : i.grav === 3 ? "2" : i.grav === 2 ? (i.age > 75 || i.uTri < .45 ? "3A" : "3B") : i.uTri < .62 || i.motif === 9 || i.motif === 18 ? "4" : "5");
