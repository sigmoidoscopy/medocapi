// Onglet « Pédiatrie » : âge, poids, puis un médicament ou un besoin. Le calcul est dans pediatrie.js, les posologies dans pediatrie-donnees.js.
import { BESOINS } from './pediatrie-donnees.js';
import { ageEnClair, calculer, chercher, desaccords, lireQuestion, lisible, phrasePresente, poidsPlausible, quantite } from './pediatrie.js';
import { charger, chargerEma, convertir } from './rcp.js';
import { STATUTS, estCommercialise } from './search.js';
import { repli } from './vue-rcp.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}
const externe = ({ nom, lien }) => el('a', { href: lien, target: '_blank', rel: 'noopener' }, nom);
const externes = (liens) => [liens ?? []].flat().flatMap((l, i) => (i ? [' ; ', externe(l)] : [externe(l)]));
const nombre = (s) => (s.trim() ? Number(s.trim().replace(',', '.')) : null);

const lus = new Map(); // cis -> promesse du texte du RCP, null s'il n'est pas sur le site
function texteRcp(cis) {
  if (!lus.has(cis)) {
    lus.set(cis, (async () => {
      const r = await charger(cis);
      if (r?.html) return convertir(r.html).contenu.textContent;
      if (r?.ema) return (await chargerEma(r.ema))?.parties?.map((p) => Object.values(p.rubriques).join(' ')).join(' ') || null;
      return null;
    })().catch((err) => { console.error(err); lus.delete(cis); return null; }));
  }
  return lus.get(cis);
}

function resultatCalcul(med, s, enfant, sortie) {
  const unite = med.court ?? med.unite;
  const choix = {};
  const afficher = () => {
    const c = calculer(s, enfant.poids, choix);
    if (c.erreur) { sortie.replaceChildren(el('p', { className: 'non-lu' }, c.erreur)); return; }
    const kg = enfant.poids.toLocaleString('fr-FR');
    const dose = c.dose.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
    const formule = s.parJour
      ? `${dose} ${unite}/kg/jour × ${kg} kg = ${lisible(c.brutJour)} ${unite}/jour${c.plafonne ? `, plafonné à ${lisible(c.jour)}` : ''}${c.prises > 1 ? `, divisé par ${c.prises}` : ''}`
      : `${dose} ${unite}/kg par prise × ${kg} kg${c.plafonne ? ` = ${lisible(c.brutJour / c.prises)} ${unite}, plafonné à ${lisible(c.prise)}` : ''}`;
    const quantites = med.formes.flatMap((f) => { const q = quantite(f, c.prise, enfant); return q ? [{ f, q }] : []; });
    sortie.replaceChildren(...[
      el('p', { className: 'dose' }, el('strong', {}, `${lisible(c.prise)} ${unite} par prise`), ` ${s.parPrise || s.auPlus ? 'jusqu\'à ' : ''}${c.prises} fois par jour`),
      quantites.length ? el('ul', { className: 'quantites' }, ...quantites.map(({ f, q }) => el('li', {}, el('strong', {}, `${q.texte} par prise`), ` : ${f.nom}`,
        q.donne < c.prise * 0.98 ? ` (soit ${lisible(q.donne)} ${unite}, arrondi vers le bas)` : '',
        f.seringue ? el('span', { className: 'sous' }, ` ${f.seringue}`) : '')))
        : el('p', { className: 'note' }, 'Aucune forme préparée ici ne correspond à ce poids ou à cet âge : choisir le dosage dans les spécialités.'),
      el('p', { className: 'note' }, `Calcul : ${formule}. Soit ${lisible(c.jour)} ${unite} par jour.`)].filter(Boolean));
  };
  const [min, max, propose] = s.parJour ?? s.parPrise;
  const champs = [];
  if (min !== max) {
    const i = el('input', { inputMode: 'decimal', size: 7, value: propose.toLocaleString('fr-FR', { maximumFractionDigits: 3, useGrouping: false }) });
    i.addEventListener('input', () => { choix.dose = nombre(i.value) ?? NaN; afficher(); });
    const f = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
    champs.push(el('label', {}, `${unite}/kg${s.parJour ? '/jour' : ' par prise'} (${f(min)} à ${f(max)})`, i));
  }
  if (s.prises.length > 1) {
    const p = el('select', {}, ...s.prises.map((n) => el('option', { value: n }, n)));
    p.addEventListener('change', () => { choix.prises = Number(p.value); afficher(); });
    champs.push(el('label', {}, 'Prises par jour', p));
  }
  afficher();
  return champs.length ? el('div', { className: 'champs' }, ...champs) : null;
}

function vueSchema(med, s, enfant, officiel) {
  const zone = el('div', { className: 'schema' }, s.titre ? el('h4', {}, s.titre) : '');
  const corps = el('div');
  if (s.texte) corps.append(el('p', { className: 'dose' }, el('strong', {}, s.texte)));
  else {
    const sortie = el('div', {});
    sortie.setAttribute('aria-live', 'polite');
    const champs = resultatCalcul(med, s, enfant, sortie);
    corps.append(...[champs, sortie].filter(Boolean));
  }
  corps.append(...[s.intervalle && el('p', {}, `${s.intervalle[0].toUpperCase()}${s.intervalle.slice(1)}.`), s.duree && el('p', {}, `Durée : ${s.duree[0].toLowerCase()}${s.duree.slice(1)}`),
    s.note && el('p', { className: 'note' }, s.note), s.limite && el('p', { className: 'note' }, `Choix du site : ${s.limite}`)].filter(Boolean));
  zone.append(corps);
  if (s.source) zone.append(el('p', { className: 'note' }, 'Source : ', externe(s.source), '. Saisie à la main, à relire à chaque mise à jour.'));
  const autres = desaccords(s, enfant, med.court ?? med.unite);
  if (autres.length) {
    zone.append(el('div', { className: 'desaccord' }, el('strong', {}, 'Sources en désaccord'), el('ul', {},
      el('li', {}, 'Affiché ci-dessus : ', s.source ? externe(s.source) : officiel(s.ref.cis, 'RCP officiel'), '.'),
      ...autres.map((a) => el('li', {}, a.source ? externe(a.source) : officiel(a.cis, 'RCP officiel'), ` : ${a.texte}`)))));
  }
  if (s.ref) {
    const etat = el('span', {}, ' Vérification du RCP en cours…');
    zone.append(el('p', { className: 'cite' }, `« ${s.ref.phrase} » `, officiel(s.ref.cis, 'RCP officiel'), etat));
    texteRcp(s.ref.cis).then((texte) => {
      if (texte == null) etat.textContent = ' (RCP non relu : phrase à vérifier sur le site officiel)';
      else if (phrasePresente(texte, s.ref.phrase)) etat.textContent = ' (phrase présente dans le RCP du site)';
      else {
        etat.textContent = '';
        corps.replaceChildren(el('p', { className: 'non-lu' }, el('strong', {}, 'Le RCP a changé depuis la saisie de cette posologie : dose masquée. '), 'Lire la posologie dans le RCP.'));
      }
    });
  }
  return zone;
}

function specialites(med, items) {
  return items.filter((i) => (estCommercialise(i) || i.dispos.length) && med.formes.some((f) => f.motif.test(i.nomNorm)))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
}

function carteMed({ med, schemas }, contexte) {
  const { enfant, besoin, items, carte, officiel } = contexte;
  const liste = specialites(med, items);
  const ruptures = liste.filter((i) => i.dispos.some((d) => d.statut === 1)).length;
  return el('article', { className: 'interaction pedia' },
    el('h3', {}, med.nom, ' ', ruptures ? el('span', { className: `badge ${STATUTS[1].classe}` }, liste.length === 1 ? 'Rupture' : `${ruptures} sur ${liste.length} en rupture`) : ''),
    med.role?.[besoin] || med.seulement ? el('p', { className: 'gras' }, `${med.role?.[besoin] ?? med.seulement}.`) : null,
    ...schemas.map((s) => vueSchema(med, s, enfant, officiel)),
    med.attention || med.lien ? el('p', {}, el('strong', {}, 'Attention : '), med.attention ?? '', ' ', ...externes(med.lien)) : null,
    liste.length ? repli(`Spécialités, contre-indications et RCP (${liste.length})`, () => [el('ul', { className: 'specialites' }, ...liste.map(carte))])
      : el('p', { className: 'note' }, 'Aucune spécialité commercialisée trouvée dans les données du jour.'));
}

const avis = () => el('div', { className: 'avis avertissement' }, el('strong', {}, 'Dose calculée à vérifier, logiciel non certifié'),
  el('p', {}, 'Calcul pour un enfant né à terme, aux fonctions rénale et hépatique normales. Vérifiez la dose, les contre-indications et les allergies dans le RCP avant de prescrire. La décision revient au professionnel de santé.'));

/**
 * Branche l'onglet. outils : { items(), carte(item), officiel(cis, texte), saisir(texte) }.
 * Renvoie rendre(question), qui affiche les réponses et renvoie les mots à chercher parmi les autres médicaments, ou ''.
 */
export function brancherPediatrie(form, sortie, outils) {
  let choisi = null; // besoin choisi par un bouton
  let question = '';
  const lireForm = () => {
    const { age, unite, poids } = form.elements;
    const a = nombre(age.value);
    return { age: a == null ? null : a * Number(unite.value), poids: nombre(poids.value) };
  };
  const boutons = BESOINS.map((b) => {
    const bouton = el('button', { type: 'button' }, b.nom);
    bouton.addEventListener('click', () => { choisi = choisi === b.id ? null : b.id; outils.saisir(''); });
    return bouton;
  });
  form.append(el('div', { className: 'situations', role: 'group', ariaLabel: 'Besoin' }, ...boutons));

  function rendre(q = question) {
    if (q !== question) {
      question = q;
      const lu = lireQuestion(q);
      // L'âge et le poids écrits dans la question remplissent le formulaire, où ils restent visibles et modifiables.
      if (lu.age != null) {
        const ans = lu.age >= 24 && Number.isInteger(lu.age / 12);
        form.elements.unite.value = ans ? '12' : '1';
        form.elements.age.value = String(ans ? lu.age / 12 : lu.age).replace('.', ',');
      }
      if (lu.poids != null) form.elements.poids.value = String(lu.poids).replace('.', ',');
    }
    const { besoin: ecrit, meds, reste } = lireQuestion(question);
    if (ecrit || meds.length || reste) choisi = null;
    const besoin = meds.length ? null : ecrit ?? choisi;
    boutons.forEach((b, i) => b.setAttribute('aria-pressed', String(BESOINS[i].id === besoin)));
    const enfant = lireForm();
    const message = (texte) => { sortie.replaceChildren(el('p', { className: 'invite' }, texte)); };
    const autres = besoin || meds.length ? '' : reste;
    if (!besoin && !meds.length) {
      if (reste) message(`Pas de calcul préparé pour « ${reste} ». Les spécialités ci-dessous s'ouvrent sur la posologie de leur RCP.`);
      else message('Indiquez l\'âge et le poids, puis choisissez un besoin ou écrivez un médicament dans la barre de recherche.');
      return autres;
    }
    if (enfant.age == null || enfant.poids == null) { message('Indiquez l\'âge et le poids de l\'enfant pour obtenir la dose.'); return autres; }
    if (!(enfant.age >= 0 && enfant.age < 216 && enfant.poids > 0)) { message('Vérifiez l\'âge et le poids : l\'onglet concerne l\'enfant de moins de 18 ans.'); return autres; }
    if (enfant.poids < 1.5 || !poidsPlausible(enfant.age, enfant.poids)) {
      message(`${enfant.poids.toLocaleString('fr-FR')} kg à ${ageEnClair(enfant.age)} : poids très inhabituel. Vérifiez la saisie et l'unité de l'âge ; aucune dose n'est calculée.`);
      return autres;
    }
    const { retenus, ecartes } = chercher({ besoin, meds, ...enfant });
    const b = BESOINS.find((x) => x.id === besoin);
    const contexte = { enfant, besoin, items: outils.items(), carte: outils.carte, officiel: outils.officiel };
    sortie.replaceChildren(...[
      el('h2', {}, `${b ? b.nom : 'Posologie'} : enfant de ${ageEnClair(enfant.age)}, ${enfant.poids.toLocaleString('fr-FR')} kg`),
      b?.note ? el('p', {}, b.note, ' ', ...externes(b.lien)) : null,
      ...retenus.map((r) => carteMed(r, contexte)),
      retenus.length ? null : el('p', { className: 'invite' }, 'Aucun médicament préparé ici ne convient à cet âge et à ce poids. Cela ne veut pas dire qu\'il n\'en existe pas.'),
      ecartes.length ? el('div', { className: 'avis' }, el('strong', {}, 'Écartés pour cet âge ou ce poids'), el('ul', {}, ...ecartes.map(({ med, raison }) => el('li', {}, el('strong', {}, med.nom), ` : ${raison}`)))) : null,
      avis(),
      el('p', { className: 'note' }, 'Liste tenue à la main, limitée aux médicaments courants : un médicament absent n\'est pas forcément contre-indiqué. Volumes arrondis au dixième de mL inférieur.')].filter(Boolean));
    return autres;
  }
  form.addEventListener('input', () => rendre());
  form.addEventListener('submit', (e) => e.preventDefault());
  return rendre;
}
