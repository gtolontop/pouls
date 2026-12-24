// Qui est qui : la peau, les cheveux, la tenue de chacun, et ce que les soins changent sur lui (plâtre, béquilles...).
// Une personne est une liste de modèles (art/models.py) et une palette de huit couleurs :
// peau, cheveux, haut, bas, chaussures, accent, drap, objet.
const SKIN = ["#F8D3B4", "#F2C19B", "#E3A87C", "#C98A5E", "#A2683F", "#754628"];
const HAIR = ["#2B211C", "#4A3024", "#7B4B2A", "#B9783C", "#E6BC62", "#C8553D"], GREY = ["#D9DDE2", "#BCC3CB", "#F1F1EE"];
const TOPS = ["#F4796B", "#5BB7E5", "#FFCB47", "#8FCF7A", "#B7A3E8", "#FF9F5A", "#3FB8AF", "#F28FB1", "#5D7FC9", "#E9E2D3"], PANTS = ["#3E5C8A", "#5B6B82", "#8C6A4F", "#4A5160", "#A48FC4", "#6E8B5B"], SHOES = ["#FFFFFF", "#F4796B", "#4A5160", "#5BB7E5", "#FFCB47", "#8C5A3A"];
const F_HAIR = ["hairBob", "hairLong", "hairBun", "hairPony", "hairAfro", "hairShort", "veil", "hairCurls", "hairBraids", "hairFringe", "hairPixie", "hairWavy", "hairWavy", "hairDreads"], M_HAIR = ["hairShort", "hairQuiff", "hairSide", "hairBuzz", "hairAfro", "hairBald", "hairCurls", "hairSpiky", "hairManbun", "hairDreads", "hairPixie"];
const CASTS = ["#F7F4EC", "#F7F4EC", "#5BB7E5", "#F28FB1", "#8FCF7A", "#FF9F5A", "#B7A3E8"];      // la résine d'un plâtre se choisit
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const cache = new Map();
export const rgb = (h) => { let c = cache.get(h); if (!c) cache.set(h, (c = hex(h))); return c; };

// Les métiers : ce que l'on reconnaît d'un coup d'œil.
const STAFF = {
  doc: { top: "#8FD0F0", bottom: "#3E5C8A", shoes: "#FFFFFF", accent: "#FFFFFF", wear: ["coat", "stetho"] },
  ide: { top: "#35B8A6", bottom: "#35B8A6", shoes: "#FFFFFF", accent: "#FFFFFF", wear: ["tunic", "sleevesS"] },
  iao: { top: "#F58F3C", bottom: "#FFFFFF", shoes: "#FFFFFF", accent: "#F58F3C", wear: ["tunic", "sleevesS", "stetho"] },
  as: { top: "#B08BE0", bottom: "#FFFFFF", shoes: "#FFFFFF", accent: "#B08BE0", wear: ["tunic", "sleevesS"] },
  br: { top: "#3D6FD6", bottom: "#2C4A8A", shoes: "#FFCB47", accent: "#FFCB47", wear: ["tunic", "sleevesS"] },
  adm: { top: "#F28FB1", bottom: "#4A5160", shoes: "#4A5160", accent: "#FFCB47", wear: ["sleevesL", "scarf"] },
  manip: { top: "#8A6FD1", bottom: "#8A6FD1", shoes: "#FFFFFF", accent: "#FFFFFF", wear: ["tunic", "sleevesS"] },
  lab: { top: "#B7A3E8", bottom: "#4A5160", shoes: "#FFFFFF", accent: "#FFFFFF", wear: ["coat", "glasses"] },
  ash: { top: "#FFD35C", bottom: "#5B6B82", shoes: "#5BB7E5", accent: "#5BB7E5", wear: ["sleevesS", "calot"] },
  guard: { top: "#2B3D54", bottom: "#1F2C3D", shoes: "#1B2533", accent: "#2B3D54", wear: ["sleevesL", "belt", "tie", "cap"] },
  sp: { top: "#24365C", bottom: "#24365C", shoes: "#1B2533", accent: "#EF4444", wear: ["sleevesL", "redband", "belt"] },
  amb: { top: "#FFFFFF", bottom: "#2C6FD1", shoes: "#1B2533", accent: "#2C6FD1", wear: ["sleevesS", "vest"] },
  // Ceux que le joueur ne commande pas : ni le blanc du médecin, ni le vert, le bleu ou le jaune de son équipe.
  med: { top: "#C9A7B8", bottom: "#6B7686", shoes: "#FFFFFF", accent: "#F0DCCB", wear: ["coat", "stetho"] },
  etu: { top: "#D8CFE8", bottom: "#7A8595", shoes: "#FFFFFF", accent: "#E2E8D2", wear: ["coat"] },
  tech: { top: "#A7B0BC", bottom: "#6B7686", shoes: "#8C5A3A", accent: "#F0A860", wear: ["sleevesL", "belt", "casquette"] },
  benevole: { top: "#F3E6CF", bottom: "#7A8595", shoes: "#8C5A3A", accent: "#E88FA8", wear: ["sleevesL", "vest"] },
  smur: { top: "#FFFFFF", bottom: "#FFFFFF", shoes: "#1B2533", accent: "#F0803C", wear: ["sleevesL", "vest", "stripes", "stetho"] },
};
/** Le portrait d'une graine. vie : dans le jeu, toutes les silhouettes, les handicaps et les tenues ; nuit, decor : l'heure et la situation ;
    motif : ce qui l'amène (une jambe à lame ne se foule pas la cheville) ; sorte : ce qui distingue un soignant. */
export const lookOf = (seed, { role = null, age = 35, f = false, vie = false, nuit = false, decor = "", motif = -1, sorte = null } = {}) => {
  const r = (n) => { const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }, pick = (a, n) => a[Math.floor(r(n) * a.length)];
  const kid = age < 14 && !role, old = age >= 72 && !role, st = role && STAFF[role], L = { kid, old, scale: kid ? .72 + .022 * age : old ? 1.12 : f ? 1.15 : 1.2, head: kid ? 1.2 : 1.07, wear: ["head", "hands", "torso"] };
  let hair = kid ? (f ? pick(["hairPigtails", "hairBob", "hairPony", "hairBraids", "hairFringe", "hairCurls"], 1) : pick(["hairShort", "hairQuiff", "hairAfro", "hairSpiky", "hairCurls", "hairFringe"], 1)) : pick(f ? F_HAIR : M_HAIR, 1);
  if (old) hair = f ? pick(["hairBun", "hairBob", "hairShort", "hairCurls", "hairPixie"], 1) : pick(["hairBald", "hairSide", "hairBald", "hairShort"], 1);
  const cap = st && (st.wear.includes("calot") || st.wear.includes("cap")); if (!cap) L.wear.push(hair); else L.wear.push("hairBuzz"); if (hair === "veil") L.veil = true;
  if (!f && !kid) { if (r(2) < .22) L.wear.push("beard"); else if (r(2) < (old ? .55 : .32)) L.wear.push("moustache"); }
  if ((r(3) < (old ? .6 : .18)) && !st?.wear.includes("glasses")) L.wear.push("glasses");
  const accent = pick(TOPS, 7), sk = Math.floor(r(12) * SKIN.length), nat = hair !== "veil";
  // Le visage et la silhouette : ce qui fait que deux personnes ne se confondent pas.
  if (old) L.wear.push("rides"); if (sk < 3 && r(20) < (kid ? .4 : .2)) L.wear.push("taches"); if (f && !old && r(21) < .55) L.wear.push("cils"); if (f && !kid && nat && r(22) < .4) L.wear.push("boucles"); if (!kid && r(23) < .3 && !(st && st.wear.includes("coat"))) L.wear.push("montre");
  L.large = kid ? .96 + .12 * r(24) : old ? .94 + .22 * r(24) : .92 + .26 * r(24) ** 1.5; L.scale *= kid ? 1 : .955 + .09 * r(25); L.bras = .6 + .75 * r(26); L.hanche = f ? .9 + .8 * r(27) : .6 + .6 * r(27); L.port = -.05 + .13 * r(28); L.ecart = -.05 + .2 * r(29); L.pas = .9 + .18 * r(30);
  if (st) { L.wear.push(...st.wear, role === "adm" && f ? "skirt" : "legs"); L.col = { ...st }; if (role === "adm") L.col.top = f ? "#F28FB1" : "#5BB7E5"; }
  else {
    const top = pick(TOPS, 4), k = r(5), short = r(6) < .5;
    L.wear.push(short ? "sleevesS" : "sleevesL"); L.wear.push(f && k < .3 ? "dress" : null, f && k < .3 ? "legsBare" : f && k < .5 ? "skirt" : kid || k > .86 ? "legsBare" : "legs");
    if (r(8) < .24 && !short) L.wear.push("hood"); else if (r(8) < .4) L.wear.push("stripes"); else if (old && r(8) < .75) L.wear.push("scarf");
    if (kid && r(9) < .45) L.wear.push("backpack"); else if (!kid && r(9) < .16) L.wear.push("besace");
    // Ce que l'on porte par-dessus, ou ce que le tee-shirt raconte ; un chapeau, parfois.
    const plus = L.wear.some((n) => n === "hood" || n === "scarf" || n === "stripes"), robe = L.wear.includes("dress"), v = r(31);
    if (!plus && !robe) L.wear.push(kid ? (v < .3 && !L.wear.includes("skirt") ? "salopette" : v < .8 ? pick(["imprimeCoeur", "imprimeRond", "imprimeEclair"], 32) : null) : old ? (v < .5 ? "cardigan" : v < .8 ? "chemise" : null) : v < .2 ? "chemise" : v < .34 && !short ? "cardigan" : v < .46 ? "doudoune" : v < .53 && !L.wear.includes("skirt") ? "salopette" : v < .72 ? pick(["imprimeCoeur", "imprimeRond", "imprimeEclair"], 32) : null);
    const w = r(33); if (nat) L.wear.push(w < .09 && (GONFLE.test(hair) || hair === "hairBuzz" || hair === "hairBald") ? "casquette" : w < .13 && !L.wear.includes("glasses") ? "casqueAudio" : f && w > .86 && !old ? "serretete" : null);
    L.col = { top, bottom: f && k < .3 ? top : pick(PANTS, 10), shoes: pick(SHOES, 11), accent: accent === top || (L.wear.includes("doudoune") && accent === "#E9E2D3") ? (top === "#5D7FC9" ? "#FFCB47" : "#5D7FC9") : accent };
  }
  if (vie) silhouette(L, r, pick, { role, age, f, sk, nuit, decor, motif, sorte });
  L.wear = L.wear.filter(Boolean);
  const hr = old || sorte === "ancien" ? pick(GREY, 13) : HAIR[Math.floor(r(13) * (sk > 3 ? 2 : sk > 2 ? 3 : HAIR.length))];
  L.pal = [SKIN[sk], hr, L.col.top, L.col.bottom, L.col.shoes, L.col.accent, "#DDF1F8", pick(CASTS, 14)].map(rgb);
  return L;
};
/** Un passant, un visiteur : jamais une toque ni un casque de chantier hors du travail. */
export const passantDe = (seed, o) => { for (let j = 0; ; j++) { const L = lookOf(seed + j * 17.3, o); if (j > 40 || !L.wear.some((n) => /^(toque|casqueC)$/.test(n))) return L; } };

/* ---------- Les silhouettes ----------
   Ce qui fait un public d'hôpital : des grands, des petits, des ronds, des ados, des tout-petits, des futures mamans, des gens qui roulent, qui
   signent ou qui balaient d'une canne. Rien de tout cela n'est un motif de consultation : on vient en fauteuil pour une angine. */
const METIERS = {
  ouvrier: { col: { top: "#5D7FC9", bottom: "#3E5C8A", shoes: "#8C5A3A", accent: "#FF9F1C" }, wear: ["sleevesL", "legs", "vest", "casqueC"] }, cuisinier: { col: { top: "#F1F5F8", bottom: "#4A5160", shoes: "#2B3A4E", accent: "#F4796B" }, wear: ["sleevesL", "legs", "tablier", "toque"] },
  livreur: { col: { top: "#3FB8AF", bottom: "#3E4757", shoes: "#2B3A4E", accent: "#3FB8AF" }, wear: ["sleevesL", "legs", "casquette", "sacCube"] }, police: { col: { top: "#8FB4E0", bottom: "#24365C", shoes: "#1B2533", accent: "#24365C" }, wear: ["sleevesS", "legs", "belt", "tie", "cap"] },
  coureur: { col: { top: "#FF7A59", bottom: "#2B3A4E", shoes: "#FFCB47", accent: "#5BB7E5" }, wear: ["sleevesS", "legsBare", "dossard", "serretete"] }, foot: { col: { top: "#E5484D", bottom: "#FFFFFF", shoes: "#2B3A4E", accent: "#FFFFFF" }, wear: ["sleevesS", "legsBare", "stripes"] },
  costume: { col: { top: "#F1F5F8", bottom: "#33415C", shoes: "#2B3A4E", accent: "#C8445A" }, wear: ["sleevesL", "legs", "tie"] }, pyjama: { col: { top: "#A9C8FA", bottom: "#A9C8FA", shoes: "#F28FB1", accent: "#FFFFFF" }, wear: ["sleevesL", "legs", "chemise"] },
};
// La situation habille une partie du public : [la tenue, sa part].
const HABITS = { chantier: ["ouvrier", .5], vapeurs: ["ouvrier", .5], marathon: ["coureur", .5], cyclisme: ["coureur", .4], match: ["foot", .4], tournoi: ["foot", .5], concert: ["casual", 0], fete: ["costume", .25], reveillon: ["costume", .4], cantine: ["costume", .4] };
const silhouette = (L, r, pick, { role, age, f, sk, nuit, decor, motif, sorte }) => {
  const { kid, old } = L, sans = (re) => { L.wear = L.wear.filter((n) => n && !re.test(n)); }, coiffe = (n) => { sans(/^(cap|casque|bob|kippa|turban|bonnet|serretete)/); L.wear.push(n); };
  if (role) {
    if (sorte === "enceinte") L.wear.push("belly"); if (sorte === "voile") { sans(/^(hair|calot|boucles)/); L.wear.push("veil"); L.veil = true; } if (sorte === "ancien") { L.wear.push("rides"); L.port = .1; L.pas *= .92; } if (sorte === "jeune") { L.scale *= .94; L.head = 1.13; L.pas *= 1.06; sans(/^(beard|moustache)$/); }
    if (L.veil && L.col.accent === "#FFFFFF") L.col = { ...L.col, accent: { doc: "#5D7FC9", ide: "#1F7F78" }[role] || "#4A5160" };
    const u = r(62); if (u < .1) { L.large = 1.24 + .1 * r(24); L.ecart += .12; } return;
  }
  // La taille : du très grand au très petit ; la carrure, du rond au très mince.
  if (!kid && !old) L.scale *= (.89 + .2 * r(25)) / (.955 + .09 * r(25)); const u = r(62);
  if (age > 7 && u < .1) { L.large = 1.24 + .18 * r(24); L.ecart += .2; L.gros = 1; L.pas *= .92; } else if (age > 13 && u < .16) { L.large = .84; L.port += .15; L.pas *= .95; }
  if (age < 6) { L.scale = .56 + .045 * age; L.head = 1.32 - .02 * age; if (age < 4) { L.petit = 1; L.pas *= .8; L.ecart += .12; } sans(/^(backpack|glasses|montre)$/); }
  if (age > 13 && age < 18) { L.ado = 1; L.scale *= .87 + .025 * (age - 13); L.head = 1.13; L.port += .1; sans(/^(beard|moustache|cardigan|besace|montre)$/); if (r(63) < .5) { sans(/^(stripes|chemise|cardigan|doudoune|salopette|scarf|hood|dress|sleevesS)$/); L.wear.push("hood", "sleevesL"); if (!L.wear.some((n) => /^(legs|skirt)/.test(n))) L.wear.push("legs"); } if (r(64) < .35 && !L.wear.includes("glasses")) { sans(/^(casquette|serretete)$/); L.wear.push("casqueAudio"); } }
  // Le visage : ce que la peau raconte, un appareil dentaire.
  const v = r(65); if (v < .014) L.wear.push("vitiligo"); else if (v < .026) L.wear.push("tacheVin"); else if (v < .04 && !kid) L.wear.push("cicatrice"); if (age > 9 && age < 17 && r(66) < .2) L.wear.push("dentaire");
  // Les coiffures et les coiffes.
  const c = r(67); if (f && sk > 3 && c < .3 && !L.veil) { sans(/^(hair|casquette)/); L.wear.push("hairPuff"); } else if (!L.veil && !L.wear.includes("casqueAudio")) { if (!f && c < .015) coiffe("kippa"); else if (!f && age > 13 && c < .035) { coiffe("turban"); if (r(68) < .7 && !L.wear.includes("beard")) L.wear.push("beard"); } else if (c > .96 && !nuit) coiffe("bob"); }
  // Une tenue de travail, de sport ; le soir, un pyjama.
  const h = HABITS[decor], t = r(69), q = r(70), m = !kid && age < 66 ? (h && h[1] && t < h[1] ? h[0] : t < (h ? .5 : 0) + .1 ? ["ouvrier", "cuisinier", "livreur", "police", "costume", "costume"][Math.floor(q * 6)] : null) : kid && age > 7 && h?.[0] === "foot" && t < .4 ? "foot" : null, tenue = m || (nuit && t > .82 && age > 1 ? "pyjama" : null);
  if (tenue) { const T = METIERS[tenue]; sans(/^(sleeves|legs|dress|skirt|hood|stripes|scarf|backpack|besace|cardigan|chemise|doudoune|salopette|imprime|casque|bonnet|casquette|bob|cap|serretete)/); L.wear.push(...T.wear.filter((n) => !((L.veil || L.wear.includes("turban") || L.wear.includes("kippa")) && /^(casqueC|toque|casquette|cap|serretete)$/.test(n)))); L.col = { ...T.col }; if (tenue === "pyjama") L.col.top = L.col.bottom = ["#A9C8FA", "#F7B9CB", "#BFE6D0", "#D9C8F7"][Math.floor(q * 4)]; if (tenue === "foot" && q < .5) L.col.top = "#2C6FD1"; L.tenue = tenue; }
  // Les handicaps, un à la fois. Aucune boiterie ajoutée à une lame, aucune pitié non plus.
  const d = r(60), jambe = [0, 4, 18, 19, 43].includes(motif), main_ = [1, 9, 17, 29, 33, 34, 39, 47].includes(motif);
  if (age > 13 && d < .02) { L.trait = "fauteuil"; sans(/^(besace|sacCube|backpack)$/); }
  else if (age > 13 && d < .03 && !jambe) { L.trait = "lame"; sans(/^(legs|skirt|dress|salopette)/); L.wear.push("legsLame"); }
  else if (age > 15 && d < .04 && !main_) { L.trait = "main"; sans(/^(hands|montre)$/); L.wear.push("handsP"); }
  else if (age > 13 && d < .05 && motif !== 41) { L.trait = "canne"; sans(/^glasses$/); L.wear.push("solaires", "canneB"); }
  else if (age > 4 && d < .06) { L.trait = "signe"; if (!L.veil) sans(/^casqueAudio$/); L.wear.push("aides"); }
  if (f && age > 19 && age < 43 && r(61) < .08 && L.trait !== "fauteuil") { L.enceinte = 1; L.wear.push("belly"); sans(/^(belt|salopette|besace)$/); }
};
/** Les modèles à dessiner : la tenue, moins ce que la chemise d'hôpital remplace, plus les soins et ce qui est tenu. */
const UNDER = new Set(["sleevesL", "sleevesS", "coat", "tunic", "hood", "stripes", "scarf", "dress", "skirt", "legs", "legsBare", "torso", "tie", "vest", "backpack", "chemise", "cardigan", "doudoune", "salopette", "imprimeCoeur", "imprimeRond", "imprimeEclair", "besace", "casquette", "bonnet", "casqueAudio", "solaires", "tablier", "dossard", "sacCube", "survie", "bob", "toque", "casqueC", "canneB"]);
const GONFLE = /^hair(Quiff|Afro|Bun|Side|Short|Curls|Spiky|Manbun|Pixie|Dreads)$/, COIFFE = /^(cap|casquette|bonnet|bandHead|turban|bob|toque|casqueC|casqueAudio|kippa)$/;      // les coupes qui dépassent ; ce qui se pose par-dessus les cheveux
export const dress = (L, { gown = false, add = [], assis = false } = {}) => {
  const w = gown ? [...L.wear.filter((n) => !UNDER.has(n)), "gown", L.trait === "lame" ? "legsLame" : "legsBare"] : [...L.wear];
  for (const n of add) if (n && !w.includes(n)) w.push(n);
  // Assis, la robe et la jupe se posent sur les cuisses.
  if (assis) for (let i = 0; i < w.length; i++) if (w[i] === "dress") w[i] = "dressSit"; else if (w[i] === "skirt") { w[i] = "skirtSit"; if (!w.includes("legsBare")) w.push("legsBare"); }
  // Sous un bandage, pas de houppe qui dépasse.
  if (w.includes("bandHead")) for (let i = 0; i < w.length; i++) if (/^(calot|cap|casquette|bonnet|serretete|casqueAudio|kippa|turban|bob|toque|casqueC)$/.test(w[i])) w[i] = "";
  if (w.includes("solaires") || w.includes("oeil")) for (let i = 0; i < w.length; i++) if (w[i] === "glasses") w[i] = "";
  if (w.includes("imprimeCoeur") || w.includes("imprimeRond") || w.includes("imprimeEclair")) if (w.includes("sling")) for (let i = 0; i < w.length; i++) if (w[i].startsWith("imprime")) w[i] = "";
  // Dans une chevelure crépue, bouclée ou en pointes, un serre-tête disparaît : on n'en met pas.
  if (w.includes("serretete") && w.some((n) => /^hair(Afro|Curls|Spiky|Puff|Quiff)$/.test(n))) w.splice(w.indexOf("serretete"), 1);
  // Sous un chapeau, chaque coupe a sa version plaquée : rien ne traverse la coiffe, ce qui dépasse dessous reste (art/models.py).
  if (w.some((n) => COIFFE.test(n))) for (let i = 0; i < w.length; i++) if (/^hair(?!Bald|Buzz)[A-Z]/.test(w[i]) && !w[i].endsWith("C")) w[i] += "C";
  return w.filter(Boolean).includes("castLeg") && w.includes("splint") ? w.filter((n) => n && n !== "splint") : w.filter(Boolean);
};

// Ce que l'on voit d'un motif : avant les soins, après. walk : sa démarche ; hold : ce qu'il se tient ; chair : il ne peut pas marcher.
export const SIGNS = {
  0: { walk: "limp", iao: ["ice"], after: ["splint", "crutches"], out: "crutch" }, 1: { hold: "hand", add: ["rag"], after: ["bandHand"] }, 2: { hold: "belly", hurt: 1 }, 3: { hold: "chest" }, 4: { add: ["bandHead"], after: ["bandHead", "bandKnee", "cane"] },
  5: { add: [], iao: ["mask"], cough: 1 }, 6: { hold: "head" }, 7: { hold: "chest", chair: 1, iao: ["oxygen"], cough: 1 }, 8: { hold: "head", iao: ["bandHead"], after: ["bandHead"] }, 9: { hold: "arm", iao: ["sling"], after: ["castArm", "sling"], outHold: "sling" },
  10: { hold: "belly", hurt: 1, pace: 1 }, 11: { hold: "head" }, 12: { add: ["scarf"], cough: 1 }, 13: { sleepy: 1 }, 14: { sleepy: 1 }, 15: { out_: 1 }, 16: { hold: "back" }, 17: { hold: "hand", add: ["rag"], after: ["bandHand"] },
  18: { walk: "limp", chair: 1, iao: ["splint"], after: ["castLeg", "crutches"], out: "crutch" }, 19: { add: ["collar"], hurt: 1, after: ["bandHead", "castArm", "sling"], outHold: "sling" },
  20: { hold: "belly", hurt: 1 }, 21: { pace: 1 }, 22: { chair: 1, sleepy: 1 }, 23: { hold: "chest", cough: 1 }, 24: { hold: "belly", pace: 1 }, 25: { hold: "chest" },
  // 26 à 49 : asthme, convulsion, sucre, épaule, nez, corps étranger, nourrisson, morsure, courant, eau, fumées, chaleur, bronchiolite, coude, visage, œil, vessie, mollet, saignement, grossesse, dent, abcès, vertige, côtes.
  26: { hold: "chest", chair: 1, iao: ["oxygen"], cough: 1 }, 27: { sleepy: 1 }, 28: { sleepy: 1 }, 29: { hold: "arm", iao: ["sling"], after: ["sling"], outHold: "sling" }, 30: {}, 31: { cough: 1 }, 32: {}, 33: { hold: "hand", after: ["bandHand"] }, 34: { hold: "hand", after: ["bandHand"] }, 35: { iao: ["oxygen"], cough: 1, sleepy: 1 }, 36: { iao: ["oxygen"], hold: "head", cough: 1 }, 37: { iao: ["ice"], hold: "head", chair: 1 },
  38: { iao: ["oxygen"], cough: 1 }, 39: { hold: "arm" }, 40: { after: ["pansement"] }, 41: { hold: "head", after: ["oeil"] }, 42: { hold: "belly", hurt: 1, pace: 1 }, 43: { walk: "limp" }, 44: { hold: "belly", chair: 1 }, 45: { hold: "belly" }, 46: { hold: "head", iao: ["ice"] }, 47: { hold: "arm", after: ["bandHand"] }, 48: { hold: "head", chair: 1 }, 49: { hold: "chest", hurt: 1 },
};

// Ce que l'on voit de plus : le mal (anim.js), assis ou debout ; ce qu'il laisse sur la peau ; sa teinte ; sa démarche avant les soins.
const PALE = ["#F6F1EA", .3], ROUGE = ["#F0705A", .2], VERT = ["#B9D58A", .26], BLEU = ["#A9B7DC", .24];
export const MAUX = {
  0: { mal: "cheville" }, 1: { mal: "main" }, 2: { mal: "ventre", teint: PALE, add: ["sueur"] }, 3: { mal: "coeur", teint: PALE, add: ["sueur"], pas: "petit" }, 4: { mal: "perdu", add: ["egratignures"], pas: "petit" }, 5: { mal: "fievre", teint: ROUGE, add: ["sueur"] }, 6: { mal: "vertige", teint: PALE }, 7: { mal: "souffle", teint: BLEU, add: ["sueur"] },
  8: { mal: "vertige", add: ["egratignures"] }, 9: { mal: "bras" }, 10: { mal: "colique", teint: PALE, add: ["sueur"] }, 11: { mal: "migraine", add: ["cernes"] }, 12: { mal: "gorge", teint: ROUGE }, 13: { mal: "nausee", teint: VERT, add: ["cernes", "haricot"] }, 14: { mal: "avc", teint: PALE, pas: "traine" }, 16: { mal: "dos", pas: "petit" }, 17: { mal: "brulure" },
  18: { mal: "cheville", teint: PALE, pas: "cloche" }, 19: { mal: "choc", teint: PALE, add: ["egratignures"] }, 20: { mal: "nausee", teint: VERT, add: ["haricot", "cernes"] }, 21: { mal: "angoisse", add: ["sueur"] }, 22: { mal: "epuise", teint: PALE, add: ["cernes"], pas: "petit" }, 23: { mal: "gratte", teint: ROUGE, add: ["boutons"] }, 24: { mal: "pressee" }, 25: { mal: "coeur", teint: PALE },
  26: { mal: "souffle", teint: PALE, add: ["sueur"] }, 27: { mal: "epuise", teint: PALE, add: ["cernes"], pas: "petit" }, 28: { mal: "hypo", teint: PALE, add: ["sueur"], pas: "petit" }, 29: { mal: "epaule", teint: PALE, pas: "petit" }, 30: { mal: "nez", add: ["mouchoir"] }, 31: { mal: "avale" }, 32: { mal: "pleure", teint: ROUGE, add: ["larmes"] }, 33: { mal: "morsure", add: ["rag"] },
  34: { mal: "brulure" }, 35: { mal: "choc", teint: BLEU, add: ["survie"] }, 36: { mal: "nausee", teint: ["#8E8A86", .16], add: ["haricot"] }, 37: { mal: "chaud", teint: ROUGE, add: ["sueur"], pas: "petit" }, 38: { mal: "souffle", teint: PALE }, 39: { mal: "bras" }, 40: { mal: "joueCoupe", add: ["egratignures", "mouchoir"] }, 41: { mal: "oeil", add: ["mouchoir"] },
  42: { mal: "pressee", teint: PALE, add: ["sueur"], pas: "petit" }, 43: { mal: "mollet", pas: "limp" }, 44: { mal: "ventre", teint: PALE, add: ["sueur"], pas: "petit" }, 45: { mal: "ventre", teint: PALE }, 46: { mal: "joue", teint: ROUGE, add: ["cernes"] }, 47: { mal: "main", teint: ROUGE }, 48: { mal: "vertige", teint: VERT, add: ["haricot"], pas: "petit" }, 49: { mal: "cotes", pas: "petit" },
};
/** Le même motif ne fait pas toujours mal au même endroit : ce qui est écrit sur la fiche (dit) décide de la posture. */
const NUANCES = { 1: [[/doigt/i, "echarde"]], 19: [[/cou /, "torticolis"]], 31: [[/oreille/, "joue"], [/nez/, "nez"], [/gorge/, "gorge"]], 45: [[/Contractions/, "contraction", 1]], 47: [[/doigt/i, "echarde"], [/dos/, "dos"], [/sous le bras/, "bras"], [/./, "main"]] };
export const malDe = (motif, dit) => { const m = MAUX[motif]; for (const [re, mal, ventre] of NUANCES[motif] || []) if (re.test(dit)) return { ...m, mal, ventre }; return m || {}; };
// Comment on repart : [ce que l'on porte, sa démarche, ce que l'on tient, le geste d'adieu]. Un même mal ne finit pas toujours pareil.
const REPART = {
  0: [[["splint", "crutches"], "crutch", null, "essaie"], [["bandCheville"], "limp", null, "merci"], [["botte"], "raide", null, "soulage"], [["bandCheville", "crutches"], "crutch", null, "essaie"]],
  1: [[["bandHand"], "walk", null, "admire"], [["bandBras"], "walk", null, "merci"], [["bandHand", "sachet"], "walk", "bag", "merci"]],
  4: [[["bandHead", "cane"], "canne", null, "merci"], [["pansement", "rollator"], "roule", null, null], [["bandKnee", "cane"], "canne", null, "merci"], [["bandBras", "pansement", "rollator"], "roule", null, null]],
  5: [[["mask"], "walk", null, "merci"], [["mouchoir"], "walk", null, "soulage"], [["mask", "sachet"], "walk", "bag", "merci"]],
  7: [[["mask", "sachet"], "petit", "bag", "soulage"], [["sachet"], "walk", "bag", "soulage"]],
  8: [[["bandHead"], "walk", null, "merci"], [["pansement"], "walk", null, "soulage"], [["bandHead", "solaires"], "walk", null, "merci"]],
  9: [[["castArm", "sling"], "walk", "sling", "merci"], [["castArm"], "walk", null, "admire"], [["castArm"], "walk", null, "admire"]],
  11: [[["solaires"], "walk", null, "soulage"], [["sachet"], "walk", "bag", "merci"]], 12: [[["mouchoir"], "walk", null, "merci"], [["sachet", "mask"], "walk", "bag", "merci"]], 13: [[["solaires"], "walk", null, "soulage"], [["cernes"], "petit", null, "merci"]],
  16: [[["ceintureL"], "petit", null, "soulage"], [["ceintureL", "cane"], "canne", null, "merci"], [["sachet"], "walk", "bag", "soulage"]],
  17: [[["bandHand"], "walk", null, "admire"], [["bandBras", "sachet"], "walk", "bag", "merci"], [["bandHand", "bandBras"], "walk", null, "soulage"]],
  18: [[["castLeg", "crutches"], "crutch", null, "essaie"], [["botte", "crutches"], "crutch", null, "essaie"], [["botte"], "raide", null, "merci"], [["castLeg", "caneG"], "raide", null, "merci"]],
  19: [[["bandHead", "castArm", "sling"], "walk", "sling", "merci"], [["collar", "pansement", "bandBras"], "petit", null, "merci"], [["castLeg", "pansement", "crutches"], "crutch", null, "essaie"]],
  22: [[["rollator"], "roule", null, null], [["cane"], "canne", null, "merci"]], 21: [[[], "walk", null, "soulage"]], 6: [[[], "walk", null, "merci"], [["sachet"], "walk", "bag", "soulage"]],
  26: [[["sachet"], "walk", "bag", "soulage"], [[], "walk", null, "merci"]], 27: [[["cernes"], "petit", null, "merci"], [["sachet"], "walk", "bag", "merci"]], 28: [[["sachet"], "walk", "bag", "merci"], [[], "walk", null, "soulage"]], 29: [[["sling"], "walk", "sling", "merci"], [["sling"], "petit", "sling", "soulage"]],
  30: [[["mouchoir"], "walk", null, "merci"], [["pansement"], "walk", null, "soulage"]], 31: [[[], "walk", null, "soulage"], [["sachet"], "walk", "bag", "merci"]], 32: [[[], "walk", null, "soulage"], [["sachet"], "walk", "bag", "merci"]], 33: [[["bandHand", "sachet"], "walk", "bag", "merci"], [["bandBras"], "walk", null, "merci"], [["bandHand"], "walk", null, "admire"]],
  34: [[["bandHand"], "walk", null, "merci"], [["pansement"], "walk", null, "soulage"]], 35: [[["survie"], "petit", null, "merci"], [[], "walk", null, "soulage"]], 36: [[[], "walk", null, "soulage"], [["sachet"], "walk", "bag", "merci"]], 37: [[["casquette"], "walk", null, "merci"], [["sachet"], "petit", "bag", "soulage"]],
  38: [[["mouchoir"], "walk", null, "merci"], [["sachet"], "walk", "bag", "soulage"]], 39: [[[], "walk", null, "youpi"], [[], "walk", null, "admire"]], 40: [[["pansement"], "walk", null, "merci"], [["bandHead"], "walk", null, "soulage"]], 41: [[["solaires"], "walk", null, "merci"], [["oeil"], "walk", null, "soulage"], [["sachet"], "walk", "bag", "merci"]],
  42: [[["sachet"], "walk", "bag", "soulage"], [["cane"], "canne", null, "merci"], [[], "petit", null, "soulage"]], 43: [[["sachet"], "limp", "bag", "merci"], [["cane"], "canne", null, "merci"], [[], "limp", null, "soulage"]], 44: [[["sachet"], "petit", "bag", "merci"], [[], "petit", null, "soulage"]], 45: [[[], "walk", null, "soulage"], [["sachet"], "walk", "bag", "merci"]],
  46: [[["sachet"], "walk", "bag", "merci"], [["ice"], "walk", null, "soulage"]], 47: [[["bandBras"], "walk", null, "soulage"], [["pansement", "sachet"], "walk", "bag", "merci"]], 48: [[["cane"], "canne", null, "merci"], [[], "petit", null, "soulage"], [["sachet"], "walk", "bag", "merci"]], 49: [[["sachet"], "petit", "bag", "merci"], [[], "petit", null, "soulage"]],
};
const SINON = [[[], "walk", null, "youpi"], [["sachet"], "walk", "bag", "merci"], [[], "walk", null, "soulage"], [["sachet"], "walk", "bag", "soulage"]];
/** u, entre 0 et 1, choisit parmi les sorties possibles ; un enfant n'a ni canne ni déambulateur, un ancien ne saute pas de joie. */
export const repart = (motif, u, { kid = false, old = false } = {}) => { const l = (REPART[motif] || SINON).filter((q) => !(kid && q[0].some((n) => n === "cane" || n === "caneG" || n === "rollator" || n === "solaires")) && !(old && q[3] === "youpi")), q = (l.length ? l : [SINON[0]])[Math.floor(u * (l.length || 1))]; return { add: q[0], pas: q[1], tient: q[2], geste: q[3] }; };
const mele = (c, h, k) => { const q = rgb(h); return c.map((v, i) => v + (q[i] - v) * k); };
/** La palette de quelqu'un quand son mal le pâlit, le rougit ou le verdit ; k de 0 à 1. */
export const teinter = (pal, t, k) => (t && k > .02 ? [mele(pal[0], t[0], t[1] * k), ...pal.slice(1)] : pal);
