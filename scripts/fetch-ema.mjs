// Lit les RCP européens (PDF de l'EMA) signalés par fetch-rcp.mjs et garde leurs rubriques 4.1 à 4.6
// dans site/rcp/ema/<nom du PDF>.gz, pour les indications, les interactions, la fonction rénale et la grossesse. Demande pdftotext (poppler-utils).
// Même principe que fetch-rcp.mjs : d'abord les manquants, puis les plus anciens ; un échec garde la version précédente.
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { lireEma, lireParties } from './ema.mjs';

const executer = promisify(execFile);
const RCP = new URL('../site/rcp/', import.meta.url);
const OUT = new URL('ema/', RCP);
const REFRESH = Number(process.env.EMA_REFRESH ?? 150); // par exécution
const DELAI = Number(process.env.EMA_DELAI ?? 1.5); // secondes entre deux PDF : au-delà, l'EMA répond 429
const DEADLINE = Date.now() + Number(process.env.EMA_MINUTES ?? 40) * 60_000;

await executer('pdftotext', ['-v']); // arrêt immédiat s'il manque
await mkdir(OUT, { recursive: true });
const indexFile = new URL('index.json', OUT);
const index = await readFile(indexFile, 'utf8').then(JSON.parse, () => ({}));

const voulus = new Map(); // nom du PDF -> adresse
for (const f of await readdir(RCP)) {
  if (!f.endsWith('.gz')) continue;
  const { ema } = JSON.parse(gunzipSync(await readFile(new URL(f, RCP))));
  if (ema) voulus.set(ema.split('/').at(-1).replace(/\.pdf$/i, ''), ema);
}
for (const nom of Object.keys(index)) {
  if (voulus.has(nom)) continue;
  await rm(new URL(`${nom}.gz`, OUT), { force: true });
  delete index[nom];
}
// Les fichiers lus par une version précédente n'ont pas toutes les rubriques : ils sont relus en priorité, et servent en attendant.
const incomplets = new Map(); // nom -> 1 si le fichier a déjà une partie des rubriques, 0 sinon
for (const nom of Object.keys(index)) {
  const lu = await readFile(new URL(`${nom}.gz`, OUT)).then((o) => JSON.parse(gunzipSync(o)), () => ({}));
  if (!lu.parties?.length || !lu.parties.every((p) => '4.6' in p.rubriques && '4.1' in p.rubriques)) incomplets.set(nom, lu.parties?.length ? 1 : 0);
}
const manquants = [...voulus.keys()].filter((n) => !index[n] || incomplets.has(n))
  .sort((a, b) => (incomplets.get(a) ?? 0) - (incomplets.get(b) ?? 0)); // les moins complets d'abord
const anciens = Object.keys(index).filter((n) => !incomplets.has(n)).sort((a, b) => index[a].localeCompare(index[b])).slice(0, REFRESH);
const queue = [...manquants, ...anciens];
let ok = 0;
let echecs = 0;
let pauses = 0; // refus 429 d'affilée
const attendre = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function lire() {
  const pdf = join(tmpdir(), `ema-${process.pid}.pdf`);
  while (queue.length && Date.now() < DEADLINE) {
    if (echecs > 20 && echecs > ok / 5) break; // site indisponible ou PDF modifiés : on s'arrête
    const nom = queue.shift();
    await attendre(DELAI);
    try {
      const res = await fetch(voulus.get(nom), {
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; recherche-medicaments)' },
        signal: AbortSignal.timeout(120_000),
      });
      if (res.status === 429) {
        // L'EMA demande de ralentir : on attend, puis on reprend le même PDF. Le reste suivra à la prochaine exécution.
        if (++pauses > 4) { console.log('L\'EMA limite les téléchargements : suite à la prochaine exécution.'); break; }
        queue.unshift(nom);
        await attendre(Math.min(Number(res.headers.get('retry-after')) || 60 * pauses, 300));
        continue;
      }
      pauses = 0;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await writeFile(pdf, new Uint8Array(await res.arrayBuffer()));
      const { stdout } = await executer('pdftotext', ['-layout', '-enc', 'UTF-8', pdf, '-'], { maxBuffer: 2 ** 28 });
      const blocs = lireEma(stdout);
      if (!blocs) throw new Error('rubriques 4.3 ou 4.5 introuvables');
      const recupere = new Date().toISOString();
      await writeFile(new URL(`${nom}.gz`, OUT), gzipSync(JSON.stringify({ recupere, blocs, parties: lireParties(stdout) }), { level: 9 }));
      index[nom] = recupere;
      ok++;
    } catch (err) {
      echecs++;
      if (echecs <= 20) console.warn(`${nom} : ${err.message}`);
    }
  }
  await rm(pdf, { force: true });
}
await lire();
await writeFile(indexFile, JSON.stringify(index));
console.log(`RCP européens : ${ok} lus, ${echecs} échecs, ${Object.keys(index).length}/${voulus.size} disponibles`);
if (echecs > 20 && echecs > ok / 5) console.log('::warning::Trop d\'échecs : les RCP européens déjà lus sont conservés.');
