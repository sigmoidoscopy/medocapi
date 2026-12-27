// Rassemble les rubriques 4.1 des RCP déjà téléchargés dans site/data/indications.json, pour la recherche par indication.
// À lancer après fetch-rcp.mjs et fetch-ema.mjs.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { completerClasses, detailler, estPropose, preparerIndications } from '../site/indications.js';
import { buildIndex } from '../site/search.js';
import { SITUATIONS } from '../site/situations.js';
import { assembler, lireIndications, paragraphesHtml, phrasesEma } from './indications.mjs';

const RCP = new URL('../site/rcp/', import.meta.url);
const lire = async (url) => JSON.parse(gunzipSync(await readFile(url)));

const ema = new Map(); // un PDF européen sert à plusieurs présentations
async function lireEuropeen(adresse) {
  const nom = adresse.split('/').at(-1).replace(/\.pdf$/i, '');
  if (!ema.has(nom)) {
    ema.set(nom, await lire(new URL(`ema/${nom}.gz`, RCP)).then(({ blocs, parties }) => ({
      ...lireIndications(blocs.map((b) => b.texte)),
      phrases: [...new Set((parties ?? []).flatMap((p) => phrasesEma(p.rubriques['4.1'] ?? '')))],
    }), () => null));
  }
  return ema.get(nom);
}

const lus = new Map();
let sansIndication = 0;
for (const f of (await readdir(RCP)).sort()) {
  if (!f.endsWith('.gz')) continue;
  const r = await lire(new URL(f, RCP)).catch(() => ({}));
  const lu = r.html ? lireIndications(paragraphesHtml(r.html)) : r.ema ? await lireEuropeen(r.ema) : null;
  if (lu?.phrases.length) lus.set(f.replace('.gz', ''), lu);
  else if (r.html || r.ema) sansIndication++;
}
const donnees = assembler(lus);
await writeFile(new URL('../site/data/indications.json', import.meta.url), JSON.stringify(donnees));
console.log(`Indications : ${lus.size} spécialités, ${donnees.phrases.length} phrases, ${sansIndication} RCP sans rubrique 4.1 lue`);

// Un groupe préparé qui ne trouve plus rien signale un retrait du marché ou un RCP réécrit : la liste est à revoir.
const { items } = buildIndex(JSON.parse(await readFile(new URL('../site/data/medicaments.json', import.meta.url), 'utf8')));
const proposes = items.filter(estPropose);
const ind = preparerIndications(donnees);
completerClasses(ind, proposes);
for (const s of SITUATIONS) {
  for (const g of detailler(ind, proposes, s).groupes) {
    if (!g.lignes.length) console.log(`::warning::Situation « ${s.nom} », groupe « ${g.titre} » : aucune spécialité trouvée`);
  }
}
