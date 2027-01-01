// Ajoute la version publiée à l'adresse de chaque module et de la feuille de style : `npm run versionner <version>`.
// GitHub Pages laisse le navigateur garder un fichier dix minutes : sans cela, une page peut mêler des modules
// de deux versions après une publication, et ne plus répondre du tout. À lancer sur la copie à publier, pas dans le dépôt.
import { readFile, readdir, writeFile } from 'node:fs/promises';

export const versionnerModule = (code, v) => code.replace(/(\bfrom\s+|\bimport\s*\(?\s*)'(\.\/[\w-]+\.js)'/g, `$1'$2?v=${v}'`);
export const versionnerPage = (html, v) => html.replace(/(src|href)="([\w-]+\.(?:js|css))"/g, `$1="$2?v=${v}"`);

if (import.meta.filename === process.argv[1]) {
  const v = process.argv[2];
  if (!/^[\w-]+$/.test(v ?? '')) throw new Error('Version attendue : lettres, chiffres ou tirets');
  const site = new URL('../site/', import.meta.url);
  const modules = (await readdir(site)).filter((f) => f.endsWith('.js'));
  for (const f of modules) await writeFile(new URL(f, site), versionnerModule(await readFile(new URL(f, site), 'utf8'), v));
  await writeFile(new URL('index.html', site), versionnerPage(await readFile(new URL('index.html', site), 'utf8'), v));
  console.log(`${modules.length} modules en version ${v}`);
}
