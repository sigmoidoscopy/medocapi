import { charger, convertir } from './rcp.js';
import { NIVEAUX, preparer, verifier, voieLocale } from './interactions.js';
import { STATUTS, avecStatut, buildIndex, equivalents, estCommercialise, search } from './search.js';

const PAGE = 50;
const $ = (id) => document.getElementById(id);
const state = { onglet: 'recherche', statut: 1, limite: PAGE };
let index;
let thesaurus; // null si son chargement a échoué
let infosThesaurus;

/** Crée un élément ; les données ne passent que par du texte, jamais par du HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}

const date = (iso) => iso.split('-').reverse().join('/');
const euros = (n) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const pluriel = (n, un, plusieurs) => `${n.toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`;

const badges = (item) =>
  [...new Set(item.dispos.map((d) => d.statut))].sort()
    .map((s) => el('span', { className: `badge ${STATUTS[s].classe}` }, STATUTS[s].court));

function ligneDispo(item, d) {
  const pres = d.cip13 && item.presentations.find((p) => p.cip13 === d.cip13);
  const portee = d.cip13 ? (pres?.libelle || `CIP ${d.cip13}`) : 'toutes les présentations';
  const infos = [
    d.debut && `depuis le ${date(d.debut)}`,
    d.maj && `mis à jour le ${date(d.maj)}`,
    d.remise && `remise à disposition : ${date(d.remise)}`,
  ].filter(Boolean).join(', ');
  const li = el('li', {},
    el('strong', { className: STATUTS[d.statut].classe }, STATUTS[d.statut].long),
    ` (${portee})${infos ? ` : ${infos}` : ''}. `);
  if (d.lien) li.append(el('a', { href: d.lien, target: '_blank', rel: 'noopener' }, 'Fiche ANSM'));
  return li;
}

function bloc(titre, lignes) {
  return lignes.length ? [el('h3', {}, titre), el('ul', {}, ...lignes)] : [];
}

const officiel = (cis, texte) => el('a', {
  href: `https://base-donnees-publique.medicaments.gouv.fr/medicament/${cis}/extrait#tab-rcp`,
  target: '_blank', rel: 'noopener',
}, texte);

function rcp(item) {
  const zone = el('div', { className: 'rcp-zone' }, el('p', {}, 'Chargement du RCP…'));
  charger(item.cis).then((r) => {
    if (r?.ema) {
      zone.replaceChildren(el('p', {}, 'Médicament autorisé au niveau européen : son RCP est un PDF publié par l\'EMA. ',
        el('a', { href: r.ema, target: '_blank', rel: 'noopener' }, 'Ouvrir le RCP (PDF)')));
      return;
    }
    if (!r?.html) {
      zone.replaceChildren(el('p', {}, r ? 'Aucun RCP publié pour cette spécialité. ' : 'RCP non repris sur ce site. ',
        officiel(item.cis, 'Voir la fiche officielle')));
      return;
    }
    const { contenu, titres } = convertir(r.html);
    const choix = el('select', {}, el('option', { value: '' }, 'Aller à la rubrique…'),
      ...titres.map((t, i) => el('option', { value: i }, t.textContent.trim())));
    choix.setAttribute('aria-label', 'Aller à une rubrique du RCP');
    const cadre = el('div', { className: 'rcp', tabIndex: 0 }, contenu);
    cadre.setAttribute('role', 'region');
    cadre.setAttribute('aria-label', `RCP de ${item.nom}`);
    choix.addEventListener('change', () => {
      const t = titres[choix.value];
      if (t) cadre.scrollTop += t.getBoundingClientRect().top - cadre.getBoundingClientRect().top - 8;
    });
    zone.replaceChildren(choix, cadre, el('p', { className: 'note' },
      `Texte officiel récupéré le ${new Date(r.recupere).toLocaleDateString('fr-FR')}. `,
      officiel(item.cis, 'Vérifier sur le site officiel')));
  }).catch((err) => {
    console.error(err);
    zone.replaceChildren(el('p', {}, 'Le RCP n\'a pas pu être chargé. ', officiel(item.cis, 'Le lire sur le site officiel')));
  });
  return zone;
}

function fiche(item) {
  const eq = equivalents(index, item);
  const titreRcp = el('h3', {}, 'Résumé des caractéristiques du produit (RCP)');
  const versRcp = el('button', { type: 'button', className: 'vers-rcp' }, 'Aller au RCP');
  versRcp.addEventListener('click', () => titreRcp.scrollIntoView());
  const div = el('div', { className: 'fiche' }, versRcp, ' ', boutonOrdonnance(item),
    ...bloc('Disponibilité (ANSM)', item.dispos.map((d) => ligneDispo(item, d))),
    ...bloc('Composition', item.substances.map(([nom, dose]) => el('li', {}, dose ? `${nom}, ${dose}` : nom))),
    ...bloc('Présentations', item.presentations.map((p) => el('li', {}, [
      p.libelle, `CIP ${p.cip13 || p.cip7}`, p.prix && euros(p.prix), p.taux && `remboursé ${p.taux}`,
      !/^déclaration de commercialisation$/i.test(p.etat) && p.etat,
    ].filter(Boolean).join(' · ')))),
    ...bloc('Prescription et délivrance', item.conditions.map((c) => el('li', {}, c))),
    ...bloc(`Même groupe générique, commercialisés (${eq.length})`, eq.map((m) => {
      const li = el('li', {}, m.nom);
      for (const b of badges(m)) li.append(' ', b);
      return li;
    })),
  );
  if (!item.inconnu) {
    div.append(el('h3', {}, 'Informations'), el('ul', {},
      item.voies.length ? el('li', {}, `Voie : ${item.voies.join(', ')}`) : null,
      item.titulaire && el('li', {}, `Titulaire : ${item.titulaire}`),
      el('li', {}, [item.amm, item.etat].filter(Boolean).join(' · ')),
      item.surveillance ? el('li', {}, 'Surveillance renforcée (▼)') : null,
      el('li', {}, `CIS ${item.cis} · `, officiel(item.cis, 'Fiche officielle et notice'))));
  }
  div.append(titreRcp, rcp(item));
  return div;
}

// L'ordonnance vit dans l'onglet du navigateur : rien n'est envoyé, et tout s'efface à sa fermeture.
const ordonnance = {
  lire() {
    try { return JSON.parse(sessionStorage.getItem('ordonnance')) ?? []; } catch { return []; }
  },
  ecrire(liste) { sessionStorage.setItem('ordonnance', JSON.stringify(liste)); compterOrdonnance(); },
};
const compterOrdonnance = () => {
  const n = ordonnance.lire().length;
  $('nb-ordonnance').textContent = n ? `(${n})` : '';
};

function boutonOrdonnance(item, apres) {
  const b = el('button', { type: 'button' });
  const etat = () => {
    const present = ordonnance.lire().includes(item.cis);
    b.textContent = present ? 'Déjà dans l\'ordonnance' : 'Ajouter à l\'ordonnance';
    b.disabled = present;
  };
  b.addEventListener('click', () => {
    ordonnance.ecrire([...new Set([...ordonnance.lire(), item.cis])]);
    etat();
    apres?.();
  });
  etat();
  return b;
}

function suggestion(item) {
  const b = boutonOrdonnance(item, () => { $('q').value = ''; saisie(); $('q').focus(); });
  b.setAttribute('aria-label', `${b.textContent} : ${item.nom}`);
  return el('li', { className: 'suggestion' }, el('div', {},
    el('span', { className: 'nom' }, item.nom),
    el('span', { className: 'sous' }, item.substances.map(([nom]) => nom).join(', '))), b);
}

function carteInteraction(i) {
  const locales = [i.x, i.y].filter(voieLocale).map((m) => `${m.nom} (voie ${voieLocale(m)})`);
  return el('li', { className: `interaction ${NIVEAUX[i.niveaux[0]].classe}` },
    el('p', { className: 'niveau' }, i.niveaux.map((n) => NIVEAUX[n].long).join(' ou ')
      + (i.niveaux.length > 1 ? ', selon le cas' : '')),
    el('p', { className: 'nom' }, `${i.x.nom} + ${i.y.nom}`),
    el('p', { className: 'sous' }, `Thésaurus : ${i.a} + ${i.b}`),
    i.risque ? el('p', {}, i.risque) : null,
    i.conduite ? el('p', {}, el('strong', {}, 'Conduite à tenir : '), i.conduite) : null,
    locales.length ? el('p', { className: 'sous' }, `Voie locale : ${locales.join(', ')}. Le passage dans le sang est à apprécier, le thésaurus vise surtout la voie générale.`) : null);
}

function vueOrdonnance() {
  const items = ordonnance.lire().map((cis) => index.parCis.get(cis)).filter(Boolean);
  if (!items.length) {
    return [el('p', {}, 'Cherchez un médicament ci-dessus, puis ajoutez-le. Les interactions s\'affichent à partir de deux médicaments.')];
  }
  const vider = el('button', { type: 'button' }, 'Tout effacer');
  vider.addEventListener('click', () => { ordonnance.ecrire([]); render(); $('q').focus(); });
  const vue = [el('h2', {}, pluriel(items.length, 'médicament', 'médicaments')),
    el('ul', { className: 'lignes' }, ...items.map((item) => {
      const b = el('button', { type: 'button' }, 'Retirer');
      b.setAttribute('aria-label', `Retirer ${item.nom}`);
      b.addEventListener('click', () => {
        ordonnance.ecrire(ordonnance.lire().filter((c) => c !== item.cis));
        render();
        $('q').focus();
      });
      return el('li', {}, el('span', { className: 'nom' }, item.nom),
        el('span', { className: 'badges' }, ...badges(item)), b);
    })), vider];

  if (!thesaurus) {
    vue.push(el('p', { className: 'avis' }, thesaurus === null
      ? 'Le thésaurus des interactions n\'a pas pu être chargé : aucune interaction n\'est vérifiée. Rechargez la page.'
      : 'Chargement du thésaurus des interactions…'));
    return vue;
  }
  const { interactions, doublons, remarques, nonVerifies } = verifier(thesaurus, items);
  if (nonVerifies.length) {
    vue.push(el('div', { className: 'avis' }, el('strong', {}, 'Vérification incomplète'),
      el('ul', {}, ...nonVerifies.map(({ item, absentes, partiel }) => el('li', {}, `${item.nom} : `
        + (absentes.length ? `${absentes.join(', ')} absent du thésaurus` : 'composition inconnue')
        + (partiel ? ', le reste est vérifié.' : ', aucune interaction vérifiée.'))))));
  }
  if (doublons.length) {
    vue.push(el('div', { className: 'avis' }, el('strong', {}, 'Même substance en double'),
      el('ul', {}, ...doublons.map((d) => el('li', {}, `${d.substance} : ${d.x.nom} et ${d.y.nom}`)))));
  }
  if (items.length > 1) {
    for (const r of remarques) {
      vue.push(el('details', { className: 'avis' }, el('summary', {}, el('strong', {}, 'Antivitamine K : remarque du thésaurus sur les antibiotiques et l\'INR')), el('p', {}, r)));
    }
    vue.push(el('h2', {}, interactions.length
      ? pluriel(interactions.length, 'interaction trouvée', 'interactions trouvées')
      : 'Aucune interaction trouvée dans le thésaurus'),
    el('ul', { className: 'interactions' }, ...interactions.map(carteInteraction)));
  }
  vue.push(el('p', { className: 'note' },
    'L\'absence d\'interaction trouvée ne veut pas dire absence de risque : un médicament plus récent que le thésaurus peut y manquer. Cette aide ne tient compte ni de la dose, ni de la voie, '
    + 'ni du patient, ni de l\'alcool ou du pamplemousse, et n\'est pas un logiciel d\'aide à la prescription certifié. ',
    el('a', { href: infosThesaurus.page, target: '_blank', rel: 'noopener' }, `Thésaurus ANSM, version de ${infosThesaurus.version}`),
    '. L\'ordonnance reste dans cet onglet du navigateur et s\'efface à sa fermeture.'));
  return vue;
}

function carte(item) {
  const debut = state.onglet === 'rupture'
    && item.dispos.filter((d) => d.statut === state.statut).map((d) => d.debut).filter(Boolean).sort()[0];
  const sous = [item.substances.map(([nom]) => nom).join(', '), debut && `depuis le ${date(debut)}`,
    item.inconnu && "fiche absente de l'API", item.etat && !estCommercialise(item) ? item.etat : '']
    .filter(Boolean).join(' · ');
  const details = el('details', {}, el('summary', {},
    el('span', { className: 'nom' }, item.nom),
    el('span', { className: 'badges' }, ...badges(item)),
    el('span', { className: 'sous' }, sous)));
  details.addEventListener('toggle', () => {
    if (details.open && details.children.length === 1) details.append(fiche(item));
  });
  return el('li', {}, details);
}

function render() {
  const q = $('q').value.trim();
  const rupture = state.onglet === 'rupture';
  for (const t of ['recherche', 'rupture', 'ordonnance']) {
    if (t === state.onglet) $(`tab-${t}`).setAttribute('aria-current', 'page');
    else $(`tab-${t}`).removeAttribute('aria-current');
  }
  const prescrire = state.onglet === 'ordonnance';
  $('filtres-rupture').hidden = !rupture;
  $('filtres-recherche').hidden = rupture || prescrire;
  $('ordonnance').hidden = !prescrire;
  $('q-label').textContent = prescrire ? 'Ajouter un médicament : nom, substance active ou code' : rupture ? 'Filtrer la liste par nom, substance active ou code' : 'Nom, substance active ou code CIP / CIS';
  if (!index) return;

  let trouves = [];
  let resume;
  if (rupture) {
    for (const b of $('filtres-rupture').children) b.setAttribute('aria-pressed', String(Number(b.dataset.statut) === state.statut));
    trouves = search(avecStatut(index.items, state.statut), q);
    resume = `${pluriel(trouves.length, 'spécialité', 'spécialités')} : ${STATUTS[state.statut].long.toLowerCase()}`;
  } else if (q.length < 2) {
    resume = prescrire ? '' : `Tapez au moins 2 caractères pour chercher parmi ${pluriel(index.items.length, 'spécialité', 'spécialités')}.`;
  } else {
    const tous = search(index.items, q);
    trouves = prescrire || $('commercialises').checked ? tous.filter((m) => estCommercialise(m) || m.dispos.length) : tous;
    const masques = tous.length - trouves.length;
    resume = pluriel(trouves.length, 'résultat', 'résultats')
      + (masques ? `, ${pluriel(masques, 'non commercialisé masqué', 'non commercialisés masqués')}` : '');
  }
  $('resume').textContent = resume;
  $('resultats').replaceChildren(...trouves.slice(0, state.limite).map(prescrire ? suggestion : carte));
  if (prescrire) $('ordonnance').replaceChildren(...vueOrdonnance());
  $('plus').hidden = trouves.length <= state.limite;
}

function lireAdresse() {
  const [onglet, q = ''] = location.hash.slice(1).split('/');
  state.onglet = ['rupture', 'ordonnance'].includes(onglet) ? onglet : 'recherche';
  state.limite = PAGE;
  try { $('q').value = decodeURIComponent(q); } catch { $('q').value = ''; }
  render();
}

function saisie() {
  state.limite = PAGE;
  const q = $('q').value.trim();
  history.replaceState(null, '', `#${state.onglet}${q ? `/${encodeURIComponent(q)}` : ''}`);
  render();
}

async function chargerThesaurus() {
  try {
    const res = await fetch('interactions.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    infosThesaurus = await res.json();
    thesaurus = preparer(infosThesaurus);
  } catch (err) {
    console.error(err);
    thesaurus = null;
  }
  if (state.onglet === 'ordonnance') render();
}

let delai;
$('q').addEventListener('input', () => { clearTimeout(delai); delai = setTimeout(saisie, 120); });
$('commercialises').addEventListener('change', saisie);
$('plus').addEventListener('click', () => { state.limite += PAGE; render(); });
window.addEventListener('hashchange', lireAdresse);
lireAdresse();

try {
  const res = await fetch('data/medicaments.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  index = buildIndex(data);
  $('nb-ruptures').textContent = `(${avecStatut(index.items, 1).length})`;
  $('filtres-rupture').append(...Object.entries(STATUTS).map(([code, s]) => {
    const b = el('button', { type: 'button' }, `${s.long} (${avecStatut(index.items, Number(code)).length})`);
    b.dataset.statut = code;
    b.addEventListener('click', () => { state.statut = Number(code); state.limite = PAGE; render(); });
    return b;
  }));
  const genere = new Date(data.genere);
  $('fraicheur').textContent = `Données récupérées le ${genere.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}. `
    + `Dernière mise à jour ANSM sur les disponibilités : ${date(data.ruptures)}.`;
  if (Date.now() - genere > 3 * 86_400_000) {
    $('alerte').textContent = `Attention : ces données datent du ${genere.toLocaleDateString('fr-FR')}. Vérifiez les ruptures sur le site de l'ANSM.`;
    $('alerte').hidden = false;
  }
  render();
  compterOrdonnance();
  chargerThesaurus();
} catch (err) {
  console.error(err);
  $('resume').textContent = '';
  $('alerte').textContent = 'Les données n\'ont pas pu être chargées. Rechargez la page ou réessayez plus tard.';
  $('alerte').hidden = false;
}
