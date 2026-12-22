// Les icônes des tâches et les couleurs des métiers : les mêmes sur le plan (canvas) et dans les panneaux (SVG).
// Tracés d'après Lucide (licence ISC), sur une grille de 24.
const I = {
  tri: ["M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z", "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2", "M12 11h4M12 16h4M8 11h.01M8 16h.01"],
  bilan: ["m18 2 4 4M17 7l3-3", "M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5", "m9 11 4 4M5 19l-3 3M14 4l6 6"],
  exam: ["M11 2v2M5 2v2", "M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1", "M8 15a6 6 0 0 0 12 0v-3", "M22 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0"],
  syn: ["M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z", "M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8"],
  soin: ["M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", "M18 6v12M6 6v12M10 10h.01M10 14h.01M14 10h.01M14 14h.01"],
  rea: ["M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z", "M3.2 12h6.3l.5-1 2 4.5 2-7 1.5 3.5h5.3"],
  move: ["M5 12h14M12 5l7 7-7 7"], back: ["M9 14 4 9l5-5", "M4 9h10.5a5.5 5.5 0 0 1 0 11H11"],
  bloc: ["M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0", "M8.1 8.1 12 12M20 4 8.1 15.9M14.8 14.8 20 20"],
  lit: ["M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"], bell: ["M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.9 1.9 0 0 0 3.4 0"],
  nais: ["M9 12h.01M15 12h.01M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5", "M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"],
  plug: ["M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"], consult: ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z"],
  kine: ["M13 4a1 1 0 1 1-2 0 1 1 0 0 1 2 0M9 21l3-7 3 7M6 8l6 2 6-2M12 10v4"], clean: ["M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3z"],
  spill: ["M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"],
  pause: ["M9 5v14M15 5v14"], play: ["M7 4.5v15l12-7.5z"], des: ["M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M16 8h.01M8 8h.01M8 16h.01M16 16h.01M12 12h.01"], x: ["M18 6 6 18M6 6l12 12"], lien: ["M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7", "M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"],
  son: ["M11 5 6 9H2v6h4l5 4z", "M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"], muet: ["M11 5 6 9H2v6h4l5 4z", "M22 9l-6 6M16 9l6 6"], plein: ["M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"], revoir: ["M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8", "M3 3v5h5"], main: ["M9 11V5a2 2 0 0 1 4 0v5", "M13 10V9a2 2 0 0 1 4 0v2M17 11a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-1c-2.5 0-4-.8-5.5-2.3L4 15.5a2 2 0 0 1 2.800-2.800L9 15v-4"], coche: ["M20 6 9 17l-5-5"],
};
I.arret = I.rea; I.unplug = I.plug;
export const ICONES = I;
/** L'icône, en SVG. */
export const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k].map((d) => `<path d="${d}"/>`).join("")}</svg>`;
const P2 = {}; export const trace = (k) => (P2[k] ||= I[k].map((d) => new Path2D(d)));
/** Les métiers : la couleur de la tenue, ce que l'on écrit dessus, les noms. */
export const METIER = {
  doc: { c: "#0A1628", t: "#fff", un: "Médecin", des: "Médecins" }, ide: { c: "#1FA594", t: "#fff", un: "Infirmier", unf: "Infirmière", des: "Infirmiers" },
  br: { c: "#3D6FD6", t: "#fff", un: "Brancardier", unf: "Brancardière", des: "Brancardiers" }, ash: { c: "#FFCB47", t: "#0A1628", un: "Agent d'entretien", unf: "Agente d'entretien", des: "Entretien" },
};
export const GRAV = ["", "#22C55E", "#FACC15", "#FB923C", "#EF4444"];
