// Ce que la vérification deux à deux ne montre pas : trios à risque, et médicaments différents d'une même classe.
// Sans accès à la page (testé dans test/).
import { analyser, cle } from './interactions.js';
import { normalize } from './search.js';

const GENERALE = /^(?:orale|sublinguale|sous-cutanee|intraveineuse|intramusculaire|rectale|transdermique|gastrique|gastro-enterale|voie parenterale autre)$/;
const parVoie = (item, motif) => !item.voies?.length || item.voies.some((v) => motif.test(normalize(v)));

// thesaurus : classe du thésaurus ANSM, qui donne la liste des substances ; plus : substances qui n'y sont pas.
const IEC = { thesaurus: 'inhibiteurs de l enzyme de conversion' };
const SARTANS = { thesaurus: 'antagonistes des recepteurs de l angiotensine ii' };
const AINS = { thesaurus: 'anti inflammatoires non steroidiens' };
const INHALEE = /^inhalee$/;
export const CLASSES = [
  { nom: 'Inhibiteurs de la pompe à protons (IPP)', thesaurus: 'antisecretoires inhibiteurs de la pompe a protons' },
  { nom: 'Anti-inflammatoires non stéroïdiens (AINS)', ...AINS },
  { nom: 'Antihistaminiques H2', thesaurus: 'antisecretoires antihistaminiques h2' },
  { nom: 'Inhibiteurs de l\'enzyme de conversion (IEC)', ...IEC },
  { nom: 'Sartans (ARA2)', ...SARTANS },
  { nom: 'Bêta-bloquants', plus: 'acebutolol atenolol betaxolol bisoprolol carvedilol celiprolol labetalol metoprolol nadolol nebivolol pindolol propranolol sotalol timolol' },
  { nom: 'Inhibiteurs calciques (dihydropyridines)', thesaurus: 'dihydropyridines' },
  { nom: 'Diurétiques thiazidiques et apparentés', thesaurus: 'diuretiques thiazidiques et apparentes' },
  { nom: 'Diurétiques de l\'anse', thesaurus: 'diuretiques de l anse' },
  { nom: 'Diurétiques épargneurs de potassium', thesaurus: 'diuretiques epargneurs de potassium seuls ou associes' },
  { nom: 'Alpha-bloquants à visée urologique', thesaurus: 'alphabloquants a visee urologique' },
  { nom: 'Statines', thesaurus: 'inhibiteurs de l hmg coa reductase statines' },
  { nom: 'Fibrates', thesaurus: 'fibrates' },
  { nom: 'Anticoagulants oraux', thesaurus: 'anticoagulants oraux' },
  { nom: 'Sulfamides hypoglycémiants', thesaurus: 'sulfamides hypoglycemiants' },
  { nom: 'Gliptines', thesaurus: 'gliptines', plus: 'alogliptine' },
  { nom: 'Gliflozines', plus: 'dapagliflozine empagliflozine canagliflozine ertugliflozine sotagliflozine' },
  { nom: 'Analogues du GLP-1', plus: 'semaglutide liraglutide dulaglutide exenatide lixisenatide tirzepatide' },
  { nom: 'Benzodiazépines et apparentés', thesaurus: 'benzodiazepines et apparentes' },
  { nom: 'Antidépresseurs inhibiteurs de la recapture de la sérotonine', thesaurus: 'inhibiteurs selectifs de la recapture de la serotonine' },
  { nom: 'Antidépresseurs imipraminiques', thesaurus: 'antidepresseurs imipraminiques' },
  { nom: 'Triptans', thesaurus: 'triptans' },
  { nom: 'Antalgiques opioïdes de palier II', thesaurus: 'analgesiques morphiniques de palier ii' },
  { nom: 'Antalgiques opioïdes de palier III', thesaurus: 'analgesiques morphiniques de palier iii' },
  { nom: 'Corticoïdes par voie générale', thesaurus: 'glucocorticoides sauf hydrocortisone' },
  { nom: 'Bisphosphonates', thesaurus: 'bisphosphonates' },
  { nom: 'Antihistaminiques H1', plus: 'cetirizine levocetirizine loratadine desloratadine fexofenadine ebastine bilastine rupatadine mizolastine mequitazine dexchlorpheniramine hydroxyzine alimemazine promethazine cyproheptadine doxylamine' },
  { nom: 'Inhibiteurs de la phosphodiestérase de type 5', thesaurus: 'inhibiteurs de la phosphodiesterase de type 5' },
  { nom: 'Bêta-2 mimétiques inhalés de longue durée', plus: 'formoterol salmeterol indacaterol olodaterol vilanterol', voie: INHALEE },
  { nom: 'Anticholinergiques inhalés de longue durée', plus: 'tiotropium glycopyrronium umeclidinium aclidinium', voie: INHALEE },
  { nom: 'Corticoïdes inhalés', plus: 'beclometasone budesonide fluticasone ciclesonide mometasone', voie: INHALEE },
];

/** Substances d'un médicament qui appartiennent à une classe, sous un nom court (« acide tiaprofénique » : « tiaprofenique »). */
function membres(analyse, { thesaurus, plus = '', voie = GENERALE }) {
  if (!parVoie(analyse.item, voie)) return [];
  const listes = plus.split(' ');
  return [...new Set([
    ...analyse.connues.filter((s) => s.classes.includes(thesaurus)).map((s) => s.cle.replace(/^acide /, '').split(' ')[0]),
    ...analyse.item.substances.filter(([nom]) => !/homeopathi|homepathi/.test(cle(nom)))
      .flatMap(([nom]) => cle(nom).split(' ').filter((m) => m && listes.includes(m))),
  ])];
}

/** Classes représentées par au moins deux médicaments sans substance commune : [{ nom, items }]. */
export function memeClasse(ref, items) {
  const analyses = items.map((i) => analyser(ref, i));
  return CLASSES.map((c) => {
    const vus = analyses.map((a) => ({ item: a.item, noms: membres(a, c) })).filter((v) => v.noms.length);
    const concernes = vus.filter((v) => vus.some((w) => w !== v && !w.noms.some((n) => v.noms.includes(n))));
    return { nom: c.nom, items: concernes.map((v) => v.item) };
  }).filter((c) => c.items.length);
}

const TRIOS = [{
  nom: 'IEC ou sartan, diurétique et AINS',
  roles: [
    ['IEC ou sartan', [IEC, SARTANS, { plus: 'aliskiren' }]],
    ['Diurétique', [{ thesaurus: 'diuretiques' }]],
    ['AINS', [AINS]],
  ],
  risque: 'Risque d\'insuffisance rénale aiguë, surtout chez le patient âgé ou déshydraté.',
  // Entrée du thésaurus qui décrit ce risque, citée avec sa conduite à tenir.
  source: [AINS.thesaurus, IEC.thesaurus],
}];

/** Trios présents dans l'ordonnance, même si une spécialité associe deux des trois : [{ nom, risque, roles, conduite }]. */
export function trios(ref, items) {
  const analyses = items.map((i) => analyser(ref, i));
  return TRIOS.map((t) => ({
    nom: t.nom,
    risque: t.risque,
    roles: t.roles.map(([nom, classes]) => ({ nom, items: analyses.filter((a) => classes.some((c) => membres(a, c).length)).map((a) => a.item) })),
    conduite: [...ref.parEntite.get(t.source[0])?.get(t.source[1]) ?? []][0]?.conduite ?? '',
  })).filter((t) => t.roles.every((r) => r.items.length));
}
