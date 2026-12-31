// Vérifie que chaque posologie de site/pediatrie-donnees.js est encore écrite dans son RCP (site/rcp/), et qu'elle a une spécialité.
// Ne modifie rien. Un écart est signalé dans le journal de publication ; le site masque de lui-même la dose concernée.
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { MEDICAMENTS } from '../site/pediatrie-donnees.js';
import { phrasePresente } from '../site/pediatrie.js';
import { buildIndex, estCommercialise } from '../site/search.js';
import { paragraphesHtml } from './indications.mjs';

const lire = async (chemin) => JSON.parse(gunzipSync(await readFile(new URL(`../site/rcp/${chemin}.gz`, import.meta.url))));
async function texte(cis) {
  const r = await lire(cis);
  if (r.html) return paragraphesHtml(r.html).join(' ');
  if (!r.ema) return '';
  const lu = await lire(`ema/${r.ema.split('/').at(-1).replace(/\.pdf$/i, '')}`);
  return lu.parties.flatMap((p) => Object.values(p.rubriques)).join(' ');
}

const { items } = buildIndex(JSON.parse(await readFile(new URL('../site/data/medicaments.json', import.meta.url), 'utf8')));
const alertes = [];
let vues = 0;
for (const m of MEDICAMENTS) {
  for (const { ref } of m.schemas) {
    if (!ref) continue;
    vues++;
    const t = await texte(ref.cis).catch(() => null);
    if (t == null) alertes.push(`${m.nom} : RCP ${ref.cis} absent du site`);
    else if (!phrasePresente(t, ref.phrase)) alertes.push(`${m.nom} : phrase introuvable dans le RCP ${ref.cis} : « ${ref.phrase} »`);
  }
  for (const f of m.formes) if (!items.some((i) => estCommercialise(i) && f.motif.test(i.nomNorm))) alertes.push(`${m.nom} : aucune spécialité commercialisée pour ${f.nom ?? f.motif}`);
}
for (const a of alertes) console.log(`::warning::Pédiatrie, à relire. ${a}`);
console.log(`Pédiatrie : ${vues} posologies vérifiées, ${alertes.length} à relire.`);
