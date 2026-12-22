import { charger, convertir } from './rcp.js';
import { STATUTS, avecStatut, buildIndex, equivalents, estCommercialise, search } from './search.js';

const PAGE = 50;
const $ = (id) => document.getElementById(id);
const state = { onglet: 'recherche', statut: 1, limite: PAGE };
let index;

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
  const div = el('div', { className: 'fiche' }, versRcp,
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
  for (const t of ['recherche', 'rupture']) {
    if (t === state.onglet) $(`tab-${t}`).setAttribute('aria-current', 'page');
    else $(`tab-${t}`).removeAttribute('aria-current');
    $(`filtres-${t}`).hidden = t !== state.onglet;
  }
  $('q-label').textContent = rupture ? 'Filtrer la liste par nom, substance active ou code' : 'Nom, substance active ou code CIP / CIS';
  if (!index) return;

  let trouves = [];
  let resume;
  if (rupture) {
    for (const b of $('filtres-rupture').children) b.setAttribute('aria-pressed', String(Number(b.dataset.statut) === state.statut));
    trouves = search(avecStatut(index.items, state.statut), q);
    resume = `${pluriel(trouves.length, 'spécialité', 'spécialités')} : ${STATUTS[state.statut].long.toLowerCase()}`;
  } else if (q.length < 2) {
    resume = `Tapez au moins 2 caractères pour chercher parmi ${pluriel(index.items.length, 'spécialité', 'spécialités')}.`;
  } else {
    const tous = search(index.items, q);
    trouves = $('commercialises').checked ? tous.filter((m) => estCommercialise(m) || m.dispos.length) : tous;
    const masques = tous.length - trouves.length;
    resume = pluriel(trouves.length, 'résultat', 'résultats')
      + (masques ? `, ${pluriel(masques, 'non commercialisé masqué', 'non commercialisés masqués')}` : '');
  }
  $('resume').textContent = resume;
  $('resultats').replaceChildren(...trouves.slice(0, state.limite).map(carte));
  $('plus').hidden = trouves.length <= state.limite;
}

function lireAdresse() {
  const [onglet, q = ''] = location.hash.slice(1).split('/');
  state.onglet = onglet === 'rupture' ? 'rupture' : 'recherche';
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
} catch (err) {
  console.error(err);
  $('resume').textContent = '';
  $('alerte').textContent = 'Les données n\'ont pas pu être chargées. Rechargez la page ou réessayez plus tard.';
  $('alerte').hidden = false;
}
