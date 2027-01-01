// Fiches pratiques « grossesse » du CRI (Club Rhumatismes et Inflammations, cri-net.com), lues le 01/01/2027.
// Le CRI n'autorise la reproduction de ses textes que pour un usage personnel (cri-net.com/mentions-legales) :
// chaque fiche est donc résumée ici avec nos mots, sans citation, avec sa date et un lien. Ne pas y coller de texte du CRI.
// « depuis » : ce que disent les recommandations EULAR 2024, parues après la fiche (résumé de l'article seulement).
import { cle } from './interactions.js';

const PDF = 'https://cri-net.com/ckfinder/userfiles/files/fiches-pratiques/';
export const EULAR = 'https://doi.org/10.1016/j.ard.2025.02.023';

const BIO = 'les biothérapies autres que les anti-TNF peuvent être utilisées pendant la grossesse si besoin, et toutes les biothérapies sont jugées compatibles avec l\'allaitement et chez le père.';
const SUIVI = 'Arrêter le traitement, surveiller par échographie, déclarer à la pharmacovigilance. La grossesse peut se poursuivre si le suivi est normal.';

export const FICHES_CRI = [
  { classe: 'anti-TNF', date: 'novembre 2020', url: `${PDF}Anti-TNF_Nov2020/Anti_TNF_Grossesse.pdf`,
    substances: ['adalimumab', 'certolizumab', 'etanercept', 'golimumab', 'infliximab'],
    points: [
      ['Projet de grossesse', 'Traitement possible jusqu\'à la confirmation de la grossesse si la maladie le justifie.'],
      ['Pendant la grossesse', 'Au cas par cas, selon la gravité de la maladie. Adalimumab, golimumab, infliximab : dernière dose au début du 3e trimestre. Si un anti-TNF est indispensable au 3e trimestre : plutôt certolizumab ou étanercept.'],
      ['Nouveau-né', 'Exposé au 3e trimestre : prévenir l\'équipe (risque infectieux théorique), pas de vaccin vivant, BCG compris, dans les 6 mois qui suivent la dernière injection.'],
      ['Allaitement', 'Possible.'],
      ['Père', 'Traitement poursuivi.'],
    ],
    depuis: 'tous les anti-TNF peuvent être utilisés pendant toute la grossesse, après évaluation individuelle du bénéfice et du risque.' },
  { classe: 'anti-IL6R', date: 'novembre 2020', url: `${PDF}antiIL6_nov2020/Anti_IL6R_Grossesse.pdf`,
    substances: ['tocilizumab', 'sarilumab'],
    points: [
      ['Pendant la grossesse', 'Non recommandé, faute de données suffisantes.'],
      ['Arrêt avant conception', '3 mois, sous contraception efficace.'],
      ['Grossesse sous traitement', SUIVI],
      ['Allaitement', 'Non : ne pas reprendre le traitement avant la fin de l\'allaitement.'],
      ['Père', 'Traitement poursuivi.'],
    ], depuis: BIO },
  { classe: 'anti-IL17', date: 'novembre 2020', url: `${PDF}antiIL17_nov2020/Anti_IL17_Grossesse.pdf`,
    substances: ['secukinumab', 'ixekizumab'],
    points: [
      ['Pendant la grossesse', 'Non recommandé, faute de données suffisantes.'],
      ['Arrêt avant conception', 'Sécukinumab : 20 semaines. Ixékizumab : 10 semaines. Sous contraception efficace.'],
      ['Grossesse sous traitement', SUIVI],
      ['Allaitement', 'Non, par précaution : choisir entre le traitement et l\'allaitement.'],
      ['Père', 'Traitement poursuivi.'],
    ], depuis: BIO },
  { classe: 'anti-IL1', date: 'mai 2026', url: `${PDF}antiIL1-2026/_13_GROSSESSE_MAJ_revised_SM_17052026_CLEAN.pdf`,
    substances: ['anakinra', 'canakinumab'],
    points: [
      ['Projet de grossesse', 'Consultation préconceptionnelle. Anakinra préféré au canakinumab (demi-vie courte, plus de données, faible passage placentaire).'],
      ['Pendant la grossesse', 'Possible si le spécialiste le juge indispensable. Canakinumab : dernière dose si possible au milieu du 2e trimestre.'],
      ['Nouveau-né', 'Prévenir l\'équipe. Vaccins vivants (BCG, rotavirus) à reporter de 4 à 6 mois après la dernière injection de la mère.'],
      ['Allaitement', 'Envisageable si l\'enfant va bien ; à réévaluer en cas d\'infection sévère.'],
      ['Père', 'Traitement poursuivi.'],
    ] },
  { classe: 'ustékinumab', date: 'février 2017', url: `${PDF}ustekinumab-dec2016/USK_12_Grossesse_V2.pdf`,
    substances: ['ustekinumab'],
    points: [
      ['Pendant la grossesse', 'À éviter, sauf maladie sévère sans autre option.'],
      ['Arrêt avant conception', '15 semaines, sous contraception efficace.'],
      ['Grossesse sous traitement', 'Arrêter dès que possible, déclarer à la pharmacovigilance et au CRAT, adresser pour un suivi échographique renforcé.'],
      ['Allaitement', 'Choisir entre le traitement et l\'allaitement, selon le bénéfice de chacun.'],
      ['Père', 'Traitement poursuivi.'],
    ], depuis: BIO },
  { classe: 'abatacept', date: 'décembre 2015', url: `${PDF}Fiches-Aba-Dec2015/ABA_13_Grossesse.pdf`,
    substances: ['abatacept'],
    points: [
      ['Pendant la grossesse', 'Ne pas débuter : données insuffisantes.'],
      ['Arrêt avant conception', 'Au moins 14 semaines, sous contraception efficace.'],
      ['Grossesse sous traitement', SUIVI],
      ['Allaitement', 'Non recommandé.'],
      ['Père', 'Arrêt conseillé, avec un délai comparable (14 semaines).'],
    ], depuis: BIO },
  { classe: 'rituximab', date: 'décembre 2016', url: `${PDF}rituximab2017/RTX_12_Grossesse.pdf`,
    substances: ['rituximab'],
    points: [
      ['Pendant la grossesse', 'Ne pas débuter : données insuffisantes.'],
      ['Arrêt avant conception', 'Au moins 6 mois selon les experts du CRI ; le RCP cité par la fiche demande 12 mois de contraception.'],
      ['Grossesse sous traitement', SUIVI],
      ['Nouveau-né', 'Exposé pendant la grossesse, surtout au 3e trimestre : lymphocytes B bas, risque infectieux accru, pas de vaccin vivant ; prévenir l\'équipe.'],
      ['Allaitement', 'Non recommandé.'],
      ['Père', 'Un délai identique (6 mois) peut être conseillé.'],
    ], depuis: BIO },
  { classe: 'bélimumab', date: 'décembre 2013', url: `${PDF}belimumab/F15_GROSSESSE_VDEF.pdf`,
    substances: ['belimumab'],
    points: [
      ['Pendant la grossesse', 'Contre-indiqué selon la fiche, faute de données suffisantes.'],
      ['Arrêt avant conception', '3,5 mois selon les experts du CRI ; le RCP cité par la fiche demande 4 mois.'],
      ['Grossesse sous traitement', SUIVI],
      ['Allaitement', 'Non : ne pas reprendre le traitement avant la fin de l\'allaitement.'],
      ['Père', 'Arrêt 3 mois avant la conception.'],
    ], depuis: BIO },
  { classe: 'anti-JAK', date: 'juillet 2018', url: `${PDF}JAKi-juillet2018/JAK_11_Grossesse_VDEF_1218.pdf`,
    substances: ['tofacitinib', 'baricitinib'],
    points: [
      ['Pendant la grossesse', 'Contre-indiqué (tératogène chez l\'animal).'],
      ['Arrêt avant conception', 'Tofacitinib : 4 semaines. Baricitinib : 1 semaine. Sous contraception efficace.'],
      ['Grossesse sous traitement', SUIVI],
      ['Allaitement', 'Non, par précaution.'],
      ['Père', 'Traitement poursuivi.'],
    ],
    depuis: 'les anti-JAK ne sont pas cités parmi les traitements compatibles avec la grossesse ou l\'allaitement.' },
  { classe: 'méthotrexate', date: 'août 2016', url: `${PDF}MTX-Dec2016/MTX_13.pdf`,
    substances: ['methotrexate'],
    points: [
      ['Pendant la grossesse', 'À proscrire : tératogène et abortif.'],
      ['Arrêt avant conception', 'Contraception poursuivie jusqu\'à la fin du cycle en cours après l\'arrêt.'],
      ['Grossesse sous traitement', 'Arrêter au plus vite, déclarer à la pharmacovigilance, adresser pour un dépistage échographique ciblé.'],
      ['Allaitement', 'Par prudence, attendre 24 heures après la prise.'],
      ['Père', 'De préférence, arrêt 3 mois avant la conception.'],
    ],
    depuis: 'le méthotrexate est jugé compatible chez le père ; il n\'est pas cité parmi les traitements compatibles avec la grossesse ou l\'allaitement.' },
  { classe: 'hydroxychloroquine', date: 'mai 2021', url: `${PDF}Hydroxychloroquine_mai2021/Plaquenil_Contraception_grossesse.pdf`,
    substances: ['hydroxychloroquine'],
    points: [
      ['Projet de grossesse', 'Dans le lupus, ne pas arrêter avant une grossesse. Le CRI s\'écarte ici du RCP, qu\'il juge trop restrictif.'],
      ['Pendant la grossesse', 'À poursuivre si la maladie de la mère le nécessite.'],
      ['Allaitement', 'Possible selon les experts : passage dans le lait négligeable.'],
    ],
    depuis: 'les antipaludéens sont jugés compatibles avec la grossesse, l\'allaitement et chez le père.' },
];

/** Fiches du CRI pour une spécialité. « Certolizumab pégol » est reconnu par son premier mot. */
export function fichesCri(item) {
  const mots = new Set(item.substances.flatMap(([nom]) => cle(nom).split(' ')));
  return FICHES_CRI.filter((f) => f.substances.some((s) => mots.has(s)));
}
