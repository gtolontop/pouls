// Répartit des cas indépendants entre quelques fils et rend les résultats dans l'ordre des cas : la sortie est celle d'un seul fil.
//   const { seul, repartir } = ouvriers(import.meta.url, jouer);      jouer(cas) rend un objet simple ; il ne doit rien écrire ni rien retenir d'un cas à l'autre
//   if (!seul) for await (const r of repartir(cas)) …                  OUVRIERS=1 : tout dans le même fil ; 4 sinon, pour laisser la machine aux autres
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { availableParallelism } from "node:os";
export const ouvriers = (url, jouer) => {
  if (!isMainThread) parentPort.on("message", ({ i, cas }) => parentPort.postMessage({ i, r: jouer(cas) }));
  return {
    seul: !isMainThread,
    async *repartir(cas) {
      const n = Math.min(cas.length, Math.max(1, +process.env.OUVRIERS || Math.min(4, availableParallelism()))); if (n < 2) { for (const c of cas) yield jouer(c); return; }
      let i = 0, faute = null, reveil = () => {}; const faits = new Map(), fils = Array.from({ length: n }, () => {
        const w = new Worker(new URL(url), { argv: process.argv.slice(2) }), va = () => { if (i < cas.length) w.postMessage({ i, cas: cas[i++] }); };
        w.on("message", ({ i, r }) => { faits.set(i, r); va(); reveil(); }); w.on("error", (e) => { faute = e; reveil(); }); va(); return w;
      });
      try { for (let k = 0; k < cas.length; k++) { while (!faits.has(k)) { if (faute) throw faute; await new Promise((r) => (reveil = r)); } yield faits.get(k); faits.delete(k); } } finally { await Promise.all(fils.map((w) => w.terminate())); }
    },
  };
};
