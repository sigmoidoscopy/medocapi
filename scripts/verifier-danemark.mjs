// Compare site/danemark.json, traduit et relu à la main, avec un extrait plus récent de la base danoise.
// Usage : node scripts/verifier-danemark.mjs extrait.xml
// Ne modifie rien : liste les entrées dont le texte danois ou l'avis a changé, à retraduire et à relire.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const AVIS = [[/undgås/, 'eviter'], [/dosisjustering/, 'dose'], [/forskudt/, 'decaler'], [/forholdsregler/, 'precautions']];
const PREUVES = { veldokumenteret: 'forte', dokumenteret: 'bonne', 'begrænset dokumenteret': 'limitee', 'ringe dokumenteret': 'faible' };

const decoder = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&nbsp;/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
export const nettoyer = (s = '') => decoder(decoder(s.replace(/<!\[CDATA\[|\]\]>/g, '')).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function* lignes(xml, table, element) {
  const debut = xml.indexOf(`<${table}>`);
  const bloc = xml.slice(debut, xml.indexOf(`</${table}>`, debut));
  for (const [, contenu] of bloc.matchAll(new RegExp(`<${element}>([\\s\\S]*?)</${element}>`, 'g'))) {
    yield Object.fromEntries([...contenu.matchAll(/<(\w+)>((?:<!\[CDATA\[[\s\S]*?\]\]>|[^<])*)<\/\1>/g)].map((m) => [m[1], m[2]]));
  }
}

/** Interactions de l'extrait : « nom|nom » (triés) -> { avis, preuves, texte, conduite }. */
export function lireExtrait(xml) {
  const table = (t, e, id, champ) => new Map([...lignes(xml, t, e)].map((l) => [l[id], nettoyer(l[champ])]));
  const stoffer = table('STOFFER', 'STOF', 'ID_Stof', 'Navn');
  const avis = table('REKOMMANDATIONER', 'REKOMMANDATION', 'ID_Rekommandation', 'Tekst');
  const preuves = table('DOKUMENTATIONSGRADER', 'DOKUMENTATIONSGRAD', 'ID_Dokumentationsgrad', 'Navn');
  const vues = new Map();
  for (const l of lignes(xml, 'NIVEAU3ER', 'NIVEAU3')) {
    vues.set([stoffer.get(l.ID_Stof1), stoffer.get(l.ID_Stof2)].sort().join('|'), {
      avis: AVIS.find(([motif]) => motif.test(avis.get(l.ID_Rekommandation)))?.[1] ?? 'possible',
      preuves: PREUVES[preuves.get(l.ID_Dokumentationsgrad)],
      texte: nettoyer(l.Tekst),
      conduite: nettoyer(l.Rekommandationstekst),
    });
  }
  return vues;
}

const serre = (s) => s.replace(/Konklusion:|Rekommandationstekst:/g, '').replace(/\s+/g, '');

export function comparer(donnees, extrait) {
  const ecarts = [];
  for (const i of donnees.interactions) {
    for (const noms of i.danois.noms) {
      const actuel = extrait.get([...noms].sort().join('|'));
      const change = !actuel ? ['disparue']
        : [actuel.avis !== i.avis && `avis : ${i.avis} -> ${actuel.avis}`, actuel.preuves !== i.preuves && `preuves : ${i.preuves} -> ${actuel.preuves}`,
          serre(actuel.texte) !== serre(i.danois.texte) && `texte : ${actuel.texte}`,
          serre(actuel.conduite) !== serre(i.danois.conduite) && `conduite : ${actuel.conduite}`].filter(Boolean);
      if (change.length) ecarts.push({ noms, change });
    }
  }
  return ecarts;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const donnees = JSON.parse(readFileSync(new URL('../site/danemark.json', import.meta.url)));
  const extrait = lireExtrait(readFileSync(process.argv[2], 'utf8'));
  const ecarts = comparer(donnees, extrait);
  for (const e of ecarts) console.log(`${e.noms.join(' + ')}\n  ${e.change.join('\n  ')}`);
  console.log(`${extrait.size} interactions danoises lues, ${ecarts.length} entrées à revoir.`);
}
