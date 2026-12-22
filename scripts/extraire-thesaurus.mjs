// Extrait les interactions des PDF du thésaurus de l'ANSM et écrit site/interactions.json.
// À relancer à la main quand l'ANSM publie une nouvelle version (voir README).
// Usage : node scripts/extraire-thesaurus.mjs thesaurus.pdf index-substances.pdf index-classes.pdf "septembre 2023"
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { assembler, lireIndex, lireInteractions, lirePages } from './thesaurus.mjs';

const PAGE = 'https://ansm.sante.fr/documents/reference/thesaurus-des-interactions-medicamenteuses-1';
const [pdf, pdfSubstances, pdfClasses, version] = process.argv.slice(2);
if (!version) throw new Error('Il faut les trois PDF puis la version, voir le début du script');

const pages = (f) => lirePages(execFileSync('pdftotext', ['-bbox', f, '-'], { encoding: 'utf8', maxBuffer: 1e9 }));
const { donnees, controles } = assembler(
  lireInteractions(pages(pdf)), lireIndex(pages(pdfSubstances)), lireIndex(pages(pdfClasses)));

console.log(`${Object.keys(donnees.substances).length} substances, ${donnees.interactions.length} interactions`);
for (const c of controles) console.log(`À vérifier : ${c}`);
await writeFile(new URL('../site/interactions.json', import.meta.url),
  `${JSON.stringify({ version, page: PAGE, ...donnees }, null, 1)}\n`);
