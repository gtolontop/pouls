// L'année du pied de page.
for (const el of document.querySelectorAll(".year")) el.textContent = new Date().getFullYear();

// Les blocs .rv apparaissent quand ils entrent à l'écran.
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("on"); seen.unobserve(e.target); }
}, { rootMargin: "0px 0px -10% 0px" });
for (const el of document.querySelectorAll(".rv")) seen.observe(el);

// Les dessins des étapes : chargés et lancés quand ils arrivent à l'écran.
const bps = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    bps.unobserve(e.target);
    import(`/assets/blueprints/${e.target.dataset.bp}.js?v=15`).then((m) => m.mount(e.target)).catch(() => {});
  }
}, { rootMargin: "200px" });
for (const el of document.querySelectorAll("[data-bp]")) bps.observe(el);

// La demande de démo : un e-mail prérempli vers l'adresse du formulaire, quand elle est renseignée.
for (const form of document.querySelectorAll("form.demo")) {
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const note = form.querySelector(".note");
    const to = form.dataset.to;
    if (!to) { note.textContent = "Les demandes de démo ouvrent très bientôt."; return; }
    const d = Object.fromEntries(new FormData(form));
    const body = `Nom : ${d.nom}\nÉtablissement : ${d.etablissement}\nE-mail : ${d.email}\nService : ${d.service || "-"}`;
    location.href = `mailto:${to}?subject=${encodeURIComponent("Demande de démo Pouls")}&body=${encodeURIComponent(body)}`;
    note.textContent = "Votre messagerie s'ouvre avec la demande prête à envoyer.";
  });
}
