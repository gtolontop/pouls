// Un travailleur : on lui donne une graine et un hôpital, il joue la garde des deux façons. La page, elle, ne s'arrête jamais.
import { comparer } from "./mesure.js";
onmessage = ({ data: { seed, v } }) => postMessage(comparer(seed, v));
