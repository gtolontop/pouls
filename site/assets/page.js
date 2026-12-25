// La page autour de la scène : le menu, et les titres dont chaque ligne remplit sa colonne.
const bar = document.querySelector(".bar"), mb = document.querySelector(".menu-btn");
if (mb) {
  const menu = (on) => { bar.classList.toggle("open", on); mb.setAttribute("aria-expanded", on); };
  mb.addEventListener("click", () => menu(!bar.classList.contains("open")));
  for (const a of bar.querySelectorAll(".drop a")) a.addEventListener("click", () => menu(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && bar.classList.contains("open")) { menu(false); mb.focus(); } });
  addEventListener("click", (e) => { if (!bar.contains(e.target)) menu(false); });
}
// L'année du pied de page.
for (const el of document.querySelectorAll(".year")) el.textContent = new Date().getFullYear();
// Titre et description : deux lignes chacun. La plus longue remplit exactement sa colonne, l'autre est élargie par
// l'espacement des lettres, pas par des trous entre les mots. Trop étroit pour rester lisible : le texte revient à la ligne, comme ailleurs.
const fit = () => {
  // Tout écrire, puis tout lire : la page n'est mise en place que deux fois, quel que soit le nombre de titres.
  const L = [...document.querySelectorAll(".fit")].map((box) => ({ box, lines: [...box.children] })), width = (q) => q.lines.map((l) => l.getBoundingClientRect().width);
  for (const { box, lines } of L) { box.classList.remove("libre"); lines.forEach((l) => (l.style.letterSpacing = "")); box.style.fontSize = "100px"; }
  for (const q of L) { q.W = q.box.clientWidth; q.f = (99.5 * q.W / Math.max(...width(q))).toFixed(2); q.libre = q.box.matches("p") && q.f < 15; }
  for (const { box, f, libre } of L) { box.style.fontSize = libre ? "" : f + "px"; box.classList.toggle("libre", libre); }
  for (const q of L) if (!q.libre) { const ws = width(q); q.e = q.lines.map((l, i) => ((parseFloat(getComputedStyle(l).letterSpacing) || 0) + (q.W * .995 - ws[i]) / l.textContent.length).toFixed(3) + "px"); }
  for (const { lines, e } of L) if (e) lines.forEach((l, i) => (l.style.letterSpacing = e[i]));
};
fit(); addEventListener("resize", fit); document.fonts.ready.then(fit);
