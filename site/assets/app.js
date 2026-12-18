// L'année du pied de page.
for (const el of document.querySelectorAll(".year")) el.textContent = new Date().getFullYear();

// Les blocs .rv apparaissent quand ils entrent à l'écran.
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("on"); seen.unobserve(e.target); }
}, { rootMargin: "0px 0px -10% 0px" });
for (const el of document.querySelectorAll(".rv")) seen.observe(el);
