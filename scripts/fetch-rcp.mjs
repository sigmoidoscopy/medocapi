// Télécharge les RCP dans site/rcp/<cis>.gz (JSON compressé), sans surcharger le site officiel.
// Le dossier est conservé d'une exécution à l'autre : on prend les RCP manquants, puis on
// rafraîchit les plus anciens. Un échec garde la version précédente.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { extractRcp } from './rcp.mjs';

const OUT = new URL('../site/rcp/', import.meta.url);
const PARALLEL = 4;
const REFRESH = Number(process.env.RCP_REFRESH ?? 1500); // par exécution
const MAX = Number(process.env.RCP_MAX ?? Infinity);
const DEADLINE = Date.now() + Number(process.env.RCP_MINUTES ?? 150) * 60_000;

const { medicaments, disponibilites } = JSON.parse(
  await readFile(new URL('../site/data/medicaments.json', import.meta.url), 'utf8'));
await mkdir(OUT, { recursive: true });
const indexFile = new URL('index.json', OUT);
const index = await readFile(indexFile, 'utf8').then(JSON.parse, () => ({}));

const signales = new Set(disponibilites.map((d) => d.cis));
const voulus = new Set(medicaments
  .filter((m) => /^commercialis/i.test(m.etat) || signales.has(m.cis)).map((m) => m.cis));
for (const cis of Object.keys(index)) {
  if (voulus.has(cis)) continue;
  await rm(new URL(`${cis}.gz`, OUT), { force: true });
  delete index[cis];
}

const manquants = [...voulus].filter((cis) => !index[cis]);
const anciens = Object.keys(index).sort((a, b) => index[a].localeCompare(index[b])).slice(0, REFRESH);
const queue = [...manquants, ...anciens].slice(0, MAX);
const total = queue.length;
let ok = 0;
let echecs = 0;

async function worker() {
  while (queue.length && Date.now() < DEADLINE) {
    if (echecs > 50 && echecs > ok / 5) return; // site indisponible ou page modifiée : on s'arrête
    const cis = queue.shift();
    await new Promise((r) => setTimeout(r, 200)); // courtoisie envers le site officiel
    try {
      const res = await fetch(`https://base-donnees-publique.medicaments.gouv.fr/medicament/${cis}/extrait`, {
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; recherche-medicaments)' },
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const recupere = new Date().toISOString();
      await writeFile(new URL(`${cis}.gz`, OUT), gzipSync(JSON.stringify({ recupere, ...extractRcp(await res.text()) }), { level: 9 }));
      index[cis] = recupere;
      if (++ok % 1000 === 0) {
        console.log(`${ok}/${total}`);
        await writeFile(indexFile, JSON.stringify(index));
      }
    } catch (err) {
      echecs++;
      if (echecs <= 20) console.warn(`${cis} : ${err.message}`);
    }
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));
await writeFile(indexFile, JSON.stringify(index));
console.log(`RCP : ${ok} récupérés, ${echecs} échecs, ${Object.keys(index).length}/${voulus.size} disponibles`);
if (echecs > 50 && echecs > ok / 5) console.log('::warning::Trop d\'échecs : les RCP déjà récupérés sont conservés.');
