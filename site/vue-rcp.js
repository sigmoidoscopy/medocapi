// RCP d'une fiche : la posologie d'abord, puis les contre-indications et le texte complet, repliés.
import { charger, chargerEma, convertir } from './rcp.js';
import { choisirParties } from './rein.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}
const jour = (iso) => new Date(iso).toLocaleDateString('fr-FR');

/** Bloc replié ; son contenu n'est construit qu'à l'ouverture. apres : appelé une fois le contenu dans la page. */
export function repli(titre, contenu, apres) {
  const d = el('details', { className: 'section' }, el('summary', {}, titre));
  d.addEventListener('toggle', () => {
    if (!d.open || d.children.length > 1) return;
    d.append(...contenu());
    apres?.();
  });
  return d;
}

/** Texte limité à une hauteur d'écran, avec un bouton pour tout voir : pas de défilement dans le défilement sur téléphone. */
function extrait(contenu, bouton) {
  const texte = el('div', { className: 'extrait' }, ...contenu);
  const plus = el('button', { type: 'button', hidden: true }, bouton);
  plus.addEventListener('click', () => { texte.classList.add('entier'); plus.hidden = true; });
  // La hauteur n'est connue qu'une fois le bloc affiché.
  const suivi = new ResizeObserver(() => {
    if (!texte.isConnected || texte.classList.contains('entier')) return;
    const coupe = texte.scrollHeight > texte.clientHeight + 4;
    plus.hidden = !coupe;
    texte.classList.toggle('coupe', coupe);
  });
  suivi.observe(texte);
  return [texte, plus];
}

/** Copie d'une rubrique du RCP français, sans son titre ; null si elle est introuvable ou vide. */
function rubrique(contenu, titres, numero) {
  const motif = new RegExp(`^\\s*${numero.replace('.', '\\.\\s?')}(?!\\d)`);
  const i = titres.findIndex((t) => motif.test(t.textContent));
  if (i < 0) return null;
  const zone = document.createRange();
  zone.setStartAfter(titres[i]);
  if (titres[i + 1]) zone.setEndBefore(titres[i + 1]);
  else zone.setEndAfter(contenu.lastChild);
  const copie = zone.cloneContents();
  return copie.textContent.trim() ? el('div', { className: 'rcp-texte' }, copie) : null;
}

/**
 * Texte d'un PDF européen : les lignes d'un paragraphe sont recollées pour se lire sur un téléphone.
 * Un bloc à colonnes (tableau) garde sa mise en page.
 */
export function blocsPdf(texte) {
  const lignes = texte.split('\n');
  const large = Math.max(...lignes.map((l) => l.trim().length));
  return texte.split(/\n\s*\n/).filter((b) => b.trim()).map((bloc) => {
    const ls = bloc.split('\n').filter((l) => l.trim());
    // Une puce est souvent suivie de plusieurs espaces : ce n'est pas une colonne.
    if (ls.some((l) => /\S {3,}\S/.test(l.trim().replace(/^[•●▪o–-]\s+/, '')))) return { tableau: true, texte: ls.join('\n') };
    return { tableau: false, texte: ls.reduce((t, l, i) => {
      if (!i) return l.trim();
      const titre = ls[i - 1].trim().length < large * 0.7;
      return `${t}${titre || /^\s*[•●▪–-]\s/.test(l) ? '\n' : ' '}${l.trim()}`;
    }, '') };
  });
}
const afficherPdf = (texte) => blocsPdf(texte).map((b) => el(b.tableau ? 'pre' : 'p', b.tableau ? { tabIndex: 0 } : {}, b.texte));

/** Une rubrique des parties retenues d'un RCP européen, avec le nom du dosage s'il y en a plusieurs. */
function rubriqueEma(parties, numero, nommer) {
  return parties.filter((p) => p.rubriques[numero]?.trim()).flatMap((p) => [
    nommer && p.nom ? el('p', { className: 'gras' }, p.nom) : '', ...afficherPdf(p.rubriques[numero])]).filter(Boolean);
}

function vueEma(r, lu, item) {
  const pdf = (texte) => el('a', { href: r.ema, target: '_blank', rel: 'noopener' }, texte);
  const { propres, autres } = choisirParties(lu?.parties ?? [], item.nom);
  const parties = propres.length ? propres : autres;
  const nommer = parties.length > 1 || !propres.length;
  const [posologie, contre] = ['4.2', '4.3'].map((n) => rubriqueEma(parties, n, nommer));
  return [
    ...(posologie.length ? [...extrait(posologie, 'Afficher toute la posologie'),
      el('p', { className: 'note' }, `Texte tiré du PDF de l'EMA le ${jour(lu.recupere)}. Un tableau peut être abîmé : `, pdf('vérifier dans le PDF'), '.')]
      : [el('p', {}, 'La posologie n\'a pas pu être lue dans le PDF de l\'EMA. ', pdf('Ouvrir le RCP (PDF)'))]),
    contre.length ? repli('Contre-indications', () => [el('div', { className: 'pdf' }, ...contre)]) : '',
    el('p', { className: 'complet' }, pdf('RCP complet (PDF de l\'EMA)')),
  ];
}

function vueComplete(contenu, titres, item) {
  const choix = el('select', {}, el('option', { value: '' }, 'Aller à la rubrique…'),
    ...titres.map((t, i) => el('option', { value: i }, t.textContent.trim())));
  choix.setAttribute('aria-label', 'Aller à une rubrique du RCP');
  const cadre = el('div', { className: 'rcp', tabIndex: 0 }, contenu);
  cadre.setAttribute('role', 'region');
  cadre.setAttribute('aria-label', `RCP de ${item.nom}`);
  // Seul le cadre défile : la page reste où elle est.
  const aller = () => {
    const t = titres[choix.value];
    if (t) cadre.scrollTop += t.getBoundingClientRect().top - cadre.getBoundingClientRect().top - 8;
  };
  choix.addEventListener('change', aller);
  const i = titres.findIndex((t) => /^\s*4\.\s?2(?!\d)/.test(t.textContent));
  return repli('RCP complet', () => [choix, cadre], () => { if (i >= 0) { choix.value = i; aller(); } });
}

/** Posologie, contre-indications et RCP complet d'une spécialité. officiel : fabrique le lien vers la fiche officielle. */
export function vueRcp(item, officiel) {
  const zone = el('div', { className: 'rcp-zone' }, el('p', {}, 'Chargement de la posologie…'));
  const remplir = async () => {
    const r = await charger(item.cis);
    if (r?.ema) {
      const lu = await chargerEma(r.ema).catch(() => null);
      zone.replaceChildren(...vueEma(r, lu, item));
      return;
    }
    if (!r?.html) {
      zone.replaceChildren(el('p', {}, r ? 'Aucun RCP publié pour cette spécialité. ' : 'RCP non repris sur ce site. ',
        officiel(item.cis, 'Voir la fiche officielle')));
      return;
    }
    const { contenu, titres } = convertir(r.html);
    const posologie = rubrique(contenu, titres, '4.2');
    const contre = rubrique(contenu, titres, '4.3');
    zone.replaceChildren(
      ...(posologie ? extrait([posologie], 'Afficher toute la posologie')
        : [el('p', {}, 'La rubrique 4.2 n\'a pas été repérée dans ce RCP : ouvrez le RCP complet ci-dessous.')]),
      el('p', { className: 'note' }, `RCP officiel, rubrique 4.2, récupéré le ${jour(r.recupere)}. `, officiel(item.cis, 'Vérifier sur le site officiel')),
      contre ? repli('Contre-indications', () => [contre]) : '',
      vueComplete(contenu, titres, item));
  };
  remplir().catch((err) => {
    console.error(err);
    zone.replaceChildren(el('p', {}, 'Le RCP n\'a pas pu être chargé. ', officiel(item.cis, 'Le lire sur le site officiel')));
  });
  return zone;
}
