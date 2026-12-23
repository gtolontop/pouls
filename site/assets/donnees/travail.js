// Le travailleur de la page Vos données : il règle, vérifie, puis essaie. La page, elle, ne s'arrête jamais.
import { preparer, caler, verifier, essayer } from "./calage.js";
onmessage = ({ data: { l, per, equipe } }) => {
  const dit = (phase) => { let d = -1; return (u) => { const p = Math.round(u * 100); if (p !== d) postMessage({ phase, p: (d = p) }); }; }, S = preparer(l, per, equipe), K = caler(S, dit("regle")); postMessage({ phase: "verifie", p: 100 }); const v = verifier(S, K);
  postMessage({ fini: true, v, e: v.ok ? essayer(S, K, dit("essaie")) : null, regles: K, n: S.l.length });
};
