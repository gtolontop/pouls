// La page autour de la scène : le menu, et les titres dont chaque ligne remplit sa colonne.
const bar = document.querySelector(".bar"), mb = document.querySelector(".menu-btn");
if (mb) {
  mb.addEventListener("click", () => mb.setAttribute("aria-expanded", bar.classList.toggle("open")));
  for (const a of bar.querySelectorAll(".drop a")) a.addEventListener("click", () => { bar.classList.remove("open"); mb.setAttribute("aria-expanded", false); });
}
// Titre et description : deux lignes chacun. La plus longue remplit exactement sa colonne, l'autre est élargie par
// l'espacement des lettres, pas par des trous entre les mots.
const fit = () => {
  for (const box of document.querySelectorAll(".fit")) {
    const lines = [...box.children]; lines.forEach((l) => (l.style.letterSpacing = "")); box.style.fontSize = "100px";
    const width = () => lines.map((l) => l.getBoundingClientRect().width), W = box.clientWidth, w = Math.max(...width()); box.style.fontSize = (99.5 * W / w).toFixed(2) + "px";
    const ws = width(); lines.forEach((l, i) => { const b = parseFloat(getComputedStyle(l).letterSpacing) || 0; l.style.letterSpacing = (b + (W * .995 - ws[i]) / l.textContent.length).toFixed(3) + "px"; });
  }
};
fit(); addEventListener("resize", fit); document.fonts.ready.then(fit);
