// Télécharge les données et les écrit dans site/data/. En cas de problème, le script
// échoue : le site déjà en ligne reste alors en place avec ses dernières données valides.
import { mkdir, writeFile } from 'node:fs/promises';
import { compactMedicament, decode, parseDisponibilites } from './transform.mjs';

const API = 'https://medicaments-api.giygas.dev/v1/medicaments/export';
const RUPTURES = 'https://base-donnees-publique.medicaments.gouv.fr/download/file/CIS_CIP_Dispo_Spec.txt';
const OUT = new URL('../site/data/', import.meta.url);

async function download(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 3) throw new Error(`Téléchargement impossible de ${url} : ${err.message}`);
      await new Promise((r) => setTimeout(r, attempt * 5000));
    }
  }
}

const [apiBytes, dispoBytes] = await Promise.all([download(API), download(RUPTURES)]);

const raw = JSON.parse(decode(apiBytes));
const medicaments = (Array.isArray(raw) ? raw : raw.data ?? [])
  .map(compactMedicament)
  .filter((m) => m.cis && m.nom);
const disponibilites = parseDisponibilites(decode(dispoBytes));

// Mieux vaut ne rien publier qu'un onglet « Rupture » vide à tort.
if (medicaments.length < 5000) throw new Error(`Export anormalement court : ${medicaments.length} médicaments`);
if (!disponibilites.some((d) => d.statut === 1)) throw new Error('Aucune rupture lue : le format du fichier a peut-être changé');

await mkdir(OUT, { recursive: true });
await writeFile(new URL('medicaments.json', OUT), JSON.stringify({
  genere: new Date().toISOString(),
  ruptures: disponibilites.map((d) => d.maj).sort().at(-1),
  medicaments,
  disponibilites,
}));
console.log(`${medicaments.length} médicaments, ${disponibilites.length} lignes de disponibilité`);
