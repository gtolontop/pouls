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
  for (const box of document.querySelectorAll(".fit")) {
    const lines = [...box.children]; box.classList.remove("libre"); lines.forEach((l) => (l.style.letterSpacing = "")); box.style.fontSize = "100px";
    const width = () => lines.map((l) => l.getBoundingClientRect().width), W = box.clientWidth, w = Math.max(...width()); box.style.fontSize = (99.5 * W / w).toFixed(2) + "px";
    if (box.matches("p") && parseFloat(box.style.fontSize) < 15) { box.style.fontSize = ""; box.classList.add("libre"); continue; }
    const ws = width(); lines.forEach((l, i) => { const b = parseFloat(getComputedStyle(l).letterSpacing) || 0; l.style.letterSpacing = (b + (W * .995 - ws[i]) / l.textContent.length).toFixed(3) + "px"; });
  }
};
fit(); addEventListener("resize", fit); document.fonts.ready.then(fit);
