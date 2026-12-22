// Qui est qui : la peau, les cheveux, la tenue de chacun, et ce que les soins changent sur lui (plâtre, béquilles...).
// Une personne est une liste de modèles (art/models.py) et une palette de huit couleurs :
// peau, cheveux, haut, bas, chaussures, accent, drap, objet.
const SKIN = ["#F8D3B4", "#F2C19B", "#E3A87C", "#C98A5E", "#A2683F", "#754628"];
const HAIR = ["#2B211C", "#4A3024", "#7B4B2A", "#B9783C", "#E6BC62", "#C8553D"], GREY = ["#D9DDE2", "#BCC3CB", "#F1F1EE"];
const TOPS = ["#F4796B", "#5BB7E5", "#FFCB47", "#8FCF7A", "#B7A3E8", "#FF9F5A", "#3FB8AF", "#F28FB1", "#5D7FC9", "#E9E2D3"], PANTS = ["#3E5C8A", "#5B6B82", "#8C6A4F", "#4A5160", "#A48FC4", "#6E8B5B"], SHOES = ["#FFFFFF", "#F4796B", "#4A5160", "#5BB7E5", "#FFCB47", "#8C5A3A"];
const F_HAIR = ["hairBob", "hairLong", "hairBun", "hairPony", "hairAfro", "hairShort", "veil"], M_HAIR = ["hairShort", "hairQuiff", "hairSide", "hairBuzz", "hairAfro", "hairBald"];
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
  smur: { top: "#FFFFFF", bottom: "#FFFFFF", shoes: "#1B2533", accent: "#F0803C", wear: ["sleevesL", "vest", "stripes", "stetho"] },
};
export const lookOf = (seed, { role = null, age = 35, f = false } = {}) => {
  const r = (n) => { const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }, pick = (a, n) => a[Math.floor(r(n) * a.length)];
  const kid = age < 14 && !role, old = age >= 72 && !role, st = role && STAFF[role], L = { kid, old, scale: kid ? .72 + .022 * age : old ? 1.12 : f ? 1.15 : 1.2, head: kid ? 1.2 : 1.07, wear: ["head", "hands", "torso"] };
  let hair = kid ? (f ? pick(["hairPigtails", "hairBob", "hairPony"], 1) : pick(["hairShort", "hairQuiff", "hairAfro"], 1)) : pick(f ? F_HAIR : M_HAIR, 1);
  if (old) hair = f ? pick(["hairBun", "hairBob", "hairShort"], 1) : pick(["hairBald", "hairSide", "hairBald"], 1);
  const cap = st && (st.wear.includes("calot") || st.wear.includes("cap")); if (!cap) L.wear.push(hair); else L.wear.push("hairBuzz"); if (hair === "veil") L.veil = true;
  if (!f && !kid) { if (r(2) < .22) L.wear.push("beard"); else if (r(2) < (old ? .55 : .32)) L.wear.push("moustache"); }
  if ((r(3) < (old ? .6 : .18)) && !st?.wear.includes("glasses")) L.wear.push("glasses");
  const accent = pick(TOPS, 7);
  if (st) { L.wear.push(...st.wear, role === "adm" && f ? "skirt" : "legs"); L.col = { ...st }; if (role === "adm") L.col.top = f ? "#F28FB1" : "#5BB7E5"; }
  else {
    const top = pick(TOPS, 4), k = r(5), short = r(6) < .5;
    L.wear.push(short ? "sleevesS" : "sleevesL"); L.wear.push(f && k < .3 ? "dress" : null, f && k < .3 ? "legsBare" : f && k < .5 ? "skirt" : kid || k > .86 ? "legsBare" : "legs");
    if (r(8) < .24 && !short) L.wear.push("hood"); else if (r(8) < .4) L.wear.push("stripes"); else if (old && r(8) < .75) L.wear.push("scarf");
    if (kid && r(9) < .45) L.wear.push("backpack");
    L.col = { top, bottom: f && k < .3 ? top : pick(PANTS, 10), shoes: pick(SHOES, 11), accent: accent === top ? "#FFFFFF" : accent };
  }
  L.wear = L.wear.filter(Boolean);
  const sk = Math.floor(r(12) * SKIN.length), hr = old ? pick(GREY, 13) : HAIR[Math.floor(r(13) * (sk > 3 ? 2 : sk > 2 ? 3 : HAIR.length))];
  L.pal = [SKIN[sk], hr, L.col.top, L.col.bottom, L.col.shoes, L.col.accent, "#DDF1F8", pick(TOPS, 14)].map(rgb);
  return L;
};
/** Les modèles à dessiner : la tenue, moins ce que la chemise d'hôpital remplace, plus les soins et ce qui est tenu. */
const UNDER = new Set(["sleevesL", "sleevesS", "coat", "tunic", "hood", "stripes", "scarf", "dress", "skirt", "legs", "legsBare", "torso", "tie", "vest", "backpack"]);
export const dress = (L, { gown = false, add = [] } = {}) => {
  const w = gown ? [...L.wear.filter((n) => !UNDER.has(n)), "gown", "legsBare"] : [...L.wear];
  for (const n of add) if (n && !w.includes(n)) w.push(n);
  // Sous un bandage, pas de houppe qui dépasse.
  if (w.includes("bandHead")) for (let i = 0; i < w.length; i++) if (/^hair(Quiff|Afro|Bun|Side|Short)$/.test(w[i])) w[i] = "hairBuzz"; else if (w[i] === "calot" || w[i] === "cap") w[i] = "";
  // Sous une casquette, les cheveux sont plaqués.
  if (w.includes("cap")) for (let i = 0; i < w.length; i++) if (/^hair(Quiff|Afro|Bun|Side|Short)$/.test(w[i])) w[i] = "hairBuzz";
  return w.filter(Boolean).includes("castLeg") && w.includes("splint") ? w.filter((n) => n && n !== "splint") : w.filter(Boolean);
};

// Ce que l'on voit d'un motif : avant les soins, après. walk : sa démarche ; hold : ce qu'il se tient ; chair : il ne peut pas marcher.
export const SIGNS = {
  0: { walk: "limp", iao: ["ice"], after: ["splint", "crutches"], out: "crutch" }, 1: { hold: "hand", add: ["rag"], after: ["bandHand"] }, 2: { hold: "belly", hurt: 1 }, 3: { hold: "chest" }, 4: { add: ["bandHead"], after: ["bandHead", "bandKnee", "cane"] },
  5: { add: [], iao: ["mask"], cough: 1 }, 6: { hold: "head" }, 7: { hold: "chest", chair: 1, iao: ["oxygen"], cough: 1 }, 8: { hold: "head", iao: ["bandHead"], after: ["bandHead"] }, 9: { hold: "arm", iao: ["sling"], after: ["castArm", "sling"], outHold: "sling" },
  10: { hold: "belly", hurt: 1, pace: 1 }, 11: { hold: "head" }, 12: { add: ["scarf"], cough: 1 }, 13: { sleepy: 1 }, 14: { sleepy: 1 }, 15: { out_: 1 }, 16: { hold: "back" }, 17: { hold: "hand", add: ["rag"], after: ["bandHand"] },
  18: { walk: "limp", chair: 1, iao: ["splint"], after: ["castLeg", "crutches"], out: "crutch" }, 19: { add: ["collar"], hurt: 1, after: ["bandHead", "castArm", "sling"], outHold: "sling" },
  20: { hold: "belly", hurt: 1 }, 21: { pace: 1 }, 22: { chair: 1, sleepy: 1 }, 23: { hold: "chest", cough: 1 }, 24: { hold: "belly", pace: 1 }, 25: { hold: "chest" },
};
