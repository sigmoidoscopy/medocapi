// Recherche tolérante : abréviations, mots collés et fautes de frappe. Sans accès à la page (testée dans test/).
// Une correction n'est retenue que si elle désigne une seule substance, et elle est toujours montrée.

/** Écriture proche de la prononciation : « elikis », « ibuprofen » et « metphormine » retrouvent leur nom. */
export const sonner = (s) => s.replace(/ph/g, 'f').replace(/th/g, 't').replace(/ch(?=[lr])/g, 'k').replace(/y/g, 'i').replace(/qu?|c(?![eihy])/g, 'k').replace(/z/g, 's').replace(/h/g, '')
  .replace(/(.)\1+/g, '$1').replace(/e$/, '');

/** Distance entre deux mots (ajout, oubli, remplacement ou inversion de lettres), ou max + 1 au-delà de max. */
export function distance(a, b, max = 3) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant = [];
  let ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const suite = [i];
    for (let j = 1; j <= b.length; j++) {
      suite[j] = Math.min(ligne[j] + 1, suite[j - 1] + 1, ligne[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) suite[j] = Math.min(suite[j], avant[j - 2] + 1);
    }
    if (Math.min(...suite) > max) return max + 1;
    [avant, ligne] = [ligne, suite];
  }
  return ligne[b.length];
}

const tolerance = (mot) => (mot.length < 5 ? 0 : mot.length < 9 ? 1 : 2);

/** Mots de la liste les plus proches : { mots, ecart } ; mots est vide si rien n'est assez proche. candidats : [{ mot, son }]. */
export function plusProches(mot, candidats) {
  let ecart = tolerance(mot);
  const son = sonner(mot);
  let trouves = [];
  for (const c of candidats) {
    if (c.mot.length < 5 || c.son[0] !== son[0]) continue; // la première lettre est rarement fausse : « urticaire » n'est pas l'articaïne
    const d = Math.min(distance(son, c.son, ecart), distance(mot, c.mot, ecart));
    if (d < ecart || (d === ecart && !trouves.length)) { ecart = d; trouves = [c.mot]; } else if (d === ecart) trouves.push(c.mot);
  }
  return { mots: trouves, ecart };
}

const SITUATION = 'insuffisant insuffisante insuffisance renal renale hepatique clairance creatinine grossesse enceinte allaitement allaitante dialyse hemodialyse cirrhose nourrisson severe moderee terminale chronique'.split(' ')
  .map((mot) => ({ mot, son: sonner(mot) }));

/** Écriture usuelle d'une question : mots séparés, unités reconnues, mots de la situation corrigés. connu(mot) : vrai pour un nom de médicament, laissé tel quel. */
export function assouplir(question, connu) {
  return question
    .replace(/([a-z]{4,})(\d)/g, '$1 $2') // tinzaparine3500
    .replace(/(\d) ?(?:iu|u ?i|unites? ?internationales?|unites?)(?![a-z])/g, '$1 ui')
    .replace(/(\d) ?(ui|mg)(?=[a-z]{4})/g, '$1 $2 ') // 3500uiinsuffisant
    .replace(/(?<![\d.])(\d{1,3})\.(\d{3})(?= ?ui)/g, '$1$2') // 3.500 UI
    .replace(/(?<!\w)cl[ae]i?r+[ae]n[cs]e?s?(?!\w)/g, 'clairance')
    .replace(/(?<!\w)ins(?:uf+(?:i\w*)?)?\.? (?=ren|rein|hep)/g, 'insuffisance ')
    .replace(/(?<!\w)(insuffisan\w*) r(?:en?a?)?(?= *$)/, '$1 renal') // mot en cours de frappe
    .replace(/(?<!\w)(insuffisan\w*) h(?:ep?a?t?)?(?= *$)/, '$1 hepatique')
    .replace(/[a-z]{5,}/g, (m) => {
      if (connu(m) || SITUATION.some((c) => c.mot === m)) return m;
      const { mots } = plusProches(m, SITUATION);
      return mots[0] ?? m;
    });
}
