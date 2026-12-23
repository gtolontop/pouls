// Vos données, la lecture : un export d'hôpital (CSV, ou RPU en XML) devient une liste de passages. Tout se fait dans le navigateur.
// On ne garde que les colonnes utiles : heures, tri, orientation, arrivée. Un nom ou un numéro de dossier n'est jamais lu au-delà de cette page.
const MIN = 60000, simple = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Ce que l'on cherche. exige : sans elle, rien n'est possible. noms : ce que les colonnes s'appellent d'habitude, le plus sûr d'abord. */
export const COLONNES = {
  arrivee: { nom: "Arrivée", exige: true, noms: [/^entree$/, /arriv/, /(date|heure|dh).*(entree|admission|enregistr)/, /^(entree|admission)/] },
  medecin: { nom: "Premier contact avec un médecin", noms: [/(medecin|medical|pec|prise en charge|examen)/] },
  sortie: { nom: "Sortie", exige: true, noms: [/^sortie$/, /(date|heure|dh).*(sortie|depart|fin)/, /^(depart|sortie)(?!.*(mode|orient|dest))/] },
  tri: { nom: "Niveau de tri", noms: [/(^| )(tri|french|ccmu|gravite|ciotat)( |$)/] },
  devenir: { nom: "Sortie vers", noms: [/(mode).*(sortie)/, /(devenir|orientation|destination|hospitalis)/] },
  transport: { nom: "Moyen d'arrivée", noms: [/(transport|moyen|vecteur)/] },
};

/** Une ligne de CSV, guillemets compris. */
const couper = (texte, sep) => {
  const L = []; let l = [], c = "", q = false;
  for (let i = 0; i < texte.length; i++) {
    const x = texte[i];
    if (q) { if (x === '"') { if (texte[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"' && !c) q = true; else if (x === sep) { l.push(c); c = ""; }
    else if (x === "\n") { l.push(c.replace(/\r$/, "")); L.push(l); l = []; c = ""; } else c += x;
  }
  if (c || l.length) { l.push(c.replace(/\r$/, "")); L.push(l); } return L.filter((r) => r.some((v) => v.trim()));
};
/** Le tableau d'un fichier : { cols, rows, rpu }. Le format RPU (Fedoru) est reconnu à ses balises. */
export const tableau = (texte) => {
  texte = texte.replace(/^\uFEFF/, "");
  if (/^\s*</.test(texte)) {
    const B = ["ENTREE", "SORTIE", "GRAVITE", "MODE_SORTIE", "TRANSPORT"], rows = [];
    for (const m of texte.matchAll(/<PATIENT(?:\s[^>]*)?>([\s\S]*?)<\/PATIENT>/gi)) rows.push(B.map((b) => m[1].match(new RegExp(`<${b}(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</${b}>`, "i"))?.[1] ?? ""));
    return { cols: B, rows, rpu: true };
  }
  const tete = texte.slice(0, 5000).split("\n")[0], sep = [";", "\t", ",", "|"].map((s) => [tete.split(s).length, s]).sort((a, b) => b[0] - a[0])[0][1], L = couper(texte, sep), cols = (L.shift() || []).map((c) => c.trim());
  return { cols, rows: L, rpu: cols.some((c) => /^mode_sortie$/i.test(c)) };
};
/** Pour chaque chose cherchée, l'indice de la colonne qui lui ressemble, ou -1. Une colonne ne sert qu'une fois. */
export const deviner = (cols) => { const pris = new Set(), n = cols.map(simple), o = {}; for (const k of ["devenir", "arrivee", "sortie", "tri", "transport", "medecin"]) { let j = -1; for (const re of COLONNES[k].noms) { j = n.findIndex((c, i) => !pris.has(i) && re.test(c)); if (j >= 0) break; } if (j >= 0) pris.add(j); o[k] = j; } return o; };

/** Une date en minutes, à l'heure du mur : 24/12/2026 14:05, 2026-12-24T14:05, 24/12/26 14h05, ou un nombre d'Excel. null si elle ne se lit pas. */
export const quand = (s) => {
  s = String(s ?? "").trim(); if (!s) return null; let m, a, o, j, r;
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})[ T,]+(?:à )?(\d{1,2})[:hH](\d{2})?/))) [, j, o, a, ...r] = m; else if ((m = s.match(/^(\d{4})[/.-](\d{2})[/.-](\d{2})[ T]+(\d{1,2})[:hH](\d{2})?/))) [, a, o, j, ...r] = m;
  else if (/^\d{5}([.,]\d+)$/.test(s)) return Math.round((parseFloat(s.replace(",", ".")) - 25569) * 1440); else return null;
  a = +a < 100 ? 2000 + +a : +a; const h = +r[0], mi = +(r[1] || 0), d = new Date(Date.UTC(a, o - 1, +j, h, mi)); return h < 24 && mi < 60 && d.getUTCMonth() === o - 1 && d.getUTCDate() === +j ? d.getTime() / MIN : null;
};
/** La gravité du modèle, de 1 (léger) à 4 (vital). FRENCH : 1 est le plus grave. CCMU : 5 est le plus grave, P (psychiatrique) ne dit rien, D est un décès. */
export const gravite = (s, echelle) => { const v = String(s ?? "").trim().toUpperCase().replace(/^(TRI|NIVEAU|CCMU|P(?=\d))\s*/, ""); return echelle === "ccmu" ? { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 }[v] ?? null : { 1: 4, 2: 3, 3: 2, "3A": 2, "3B": 2, 4: 1, 5: 1 }[v] ?? null; };
/** Hospitalisé (vrai), rentré (faux), ou inconnu. Les codes sont ceux du RPU : 6 mutation, 7 transfert, 8 domicile, 9 décès. */
export const devenir = (s) => { const v = simple(s ?? ""); if (!v) return null; if (/^(6|7|1|oui|o)$/.test(v) || /(hospit|mutation|transfer|uhcd|service|\brea)/.test(v)) return !/^non/.test(v); if (/^(8|0|non|n)$/.test(v) || /(domicile|retour|externe|maison)/.test(v)) return false; return null; };
/** Parti sans attendre la fin : compté, mais pas dans les délais. */
export const parti = (s) => /(sans soin|sans attendre|\bpsa\b|fugue|non vu|sans avoir vu|contre avis)/.test(simple(s ?? ""));
const vehicule = (s) => { const v = simple(s ?? ""); return v ? /(amb|vsa|vsl|smur|pompier|heli|sapeur|samu|\bfo\b)/.test(v) : null; };

/** Les passages lisibles, dans l'ordre des arrivées, et pourquoi les autres sont écartés. */
export const passages = ({ rows }, col, echelle) => {
  const l = [], ecarts = { arrivee: 0, sortie: 0, ordre: 0, longs: 0 }, v = (r, k) => (col[k] >= 0 ? r[col[k]] : null); let mal = 0;
  for (const r of rows) {
    const a = quand(v(r, "arrivee")), s = quand(v(r, "sortie")); let m = quand(v(r, "medecin")); if (a == null) { ecarts.arrivee++; continue; } if (s == null) { ecarts.sortie++; continue; } if (s <= a) { ecarts.ordre++; continue; } if (s - a > 72 * 60) { ecarts.longs++; continue; }
    if (m != null && (m < a || m > s)) { m = null; mal++; }
    l.push({ a, m, s, grav: gravite(v(r, "tri"), echelle), hosp: devenir(v(r, "devenir")), psa: parti(v(r, "devenir")), amb: vehicule(v(r, "transport")) });
  }
  l.sort((x, y) => x.a - y.a); return { l, total: rows.length, ecarts, medecinFaux: mal };
};
