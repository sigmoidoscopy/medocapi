// Posologies de l'enfant, saisies à la main d'après les RCP, deux fiches HAS et, pour quelques situations, le Collège de pédiatrie et la SP2A. Aucune dose n'est déduite par le programme.
// Chaque schéma cite la phrase du RCP qui le fonde (ref) : si elle ne s'y trouve plus, le site suspend le calcul.
// `node scripts/verifier-pediatrie.mjs` contrôle toutes les phrases.
//
// Bornes d'un schéma : age [min, max[ en mois ; poidsMin et poidsMax compris, poidsPlus exclu (« plus de 15 kg »).
// Dose : parJour ou parPrise = [min, max, valeur proposée] par kg ; prises : nombres possibles, le premier est proposé ;
//   maxJour et maxPrise dans la même unité. Ou texte : dose fixe, sans calcul.
// pour : besoins auxquels ce schéma est réservé.
// Formes : motif (sur le nom sans accents) et contenance : parMl, ou unite avec contient et pas (fraction possible).
// autres : ce que disent d'autres sources en désaccord, avec leur lien (source) ou leur RCP (cis). Texte, ou dose calculée comme celle d'un schéma ;
//   age et poids limitent l'affichage aux enfants pour qui la réponse diffère.
// limite : borne choisie par le site, plus prudente que le RCP ou absente du RCP. Elle est affichée comme telle.

const ANS = 12;
const TOUJOURS = 18 * ANS; // le site s'arrête à 18 ans
const HAS_OMA = { nom: 'HAS, otite moyenne aiguë purulente de l\'enfant, juillet 2024', lien: 'https://www.has-sante.fr/jcms/c_2722749/fr/' };
const HAS_ANGINE = { nom: 'HAS, angine aiguë de l\'enfant, 2024', lien: 'https://www.has-sante.fr/jcms/p_3529229/fr/' };
const CNPU = (nom, chemin) => ({ nom: `Collège national des pédiatres universitaires, ${nom}`, lien: `https://www.pedia-univ.fr/deuxieme-cycle/referentiel/${chemin}` });
const CNPU_ASTHME = CNPU('asthme', 'pneumologie-cardiologie/asthme');
const CNPU_PNEUMONIE = CNPU('pneumonies aiguës', 'pneumologie-cardiologie/pneumonies-aigues-communautaires');
const CNPU_SINUSITE = CNPU('sinusites', 'infectiologie/sinusites');
const SP2A_CRISE = { nom: 'SP2A, crise d\'asthme de l\'enfant, points clés 2023', lien: 'https://www.sp2a.fr/wp-content/uploads/2023/05/GA-MARGUET-C-9H15.pdf' };
const SFP_CRISE = { nom: 'Société française de pédiatrie, crise d\'asthme de 6 à 12 ans, 2025', lien: 'https://pap-pediatrie.fr/download-article/mlf9' };
const GPIP = { nom: 'GPIP, guide d\'antibiothérapie 2023', lien: 'https://www.infectiologie.com/UserFiles/File/spilf/recos/guide-antibiotherapie-gpip-2023.pdf' };
const CRATB = { nom: 'CRAtb Île-de-France, antibiotiques de l\'enfant en ville, octobre 2024', lien: 'https://www.gilar.org/UserFiles/File/guides/reco-ped-cratb-v4-v1publiees.pdf' };
const PILLY_OMA = { nom: 'Pilly étudiant 2020, otites', lien: 'https://www.infectiologie.com/UserFiles/File/pilly-etudiant/ecn-2020-150-web.pdf' };
const CNPU_DOULEUR = CNPU('douleur', 'enfant-vulnerable-genetique/douleur-lenfant-evaluation-traitement-antalgiques');
const CNPU_ERUPTIONS = CNPU('éruptions fébriles', 'infectiologie/eruptions-febriles');
const CNPU_DIARRHEE = CNPU('diarrhée aiguë', 'infectiologie/diarrhee-aigue');
const CNPU_URINES = CNPU('infections urinaires', 'infectiologie/infections-urinaires');
const DUREE_PILLY = { source: PILLY_OMA, age: [0, 2 * ANS], texte: '8 jours avant 2 ans, au lieu de 10. Édition plus ancienne que la fiche HAS.' };
const DUREE_OMA = 'De 3 mois à 2 ans : 10 jours. Après 2 ans : 5 jours, 10 si otorrhée ou otites récidivantes.';
const OMA = { titre: 'Otite moyenne aiguë purulente', pour: ['otite'], age: [3, TOUJOURS], poidsMax: 39.9, duree: DUREE_OMA, source: HAS_OMA, prises: [2], autres: [DUREE_PILLY] };
const ANGINE = { titre: 'Angine, test rapide positif', pour: ['angine'], age: [3 * ANS, TOUJOURS], poidsMax: 39.9, source: HAS_ANGINE, prises: [2] };
const GINGIVO = [{ source: CNPU_ERUPTIONS, texte: 'gingivostomatite : 7 jours au lieu de 5, en commençant dans les 3 premiers jours.' }];
const VARICELLE = [{ source: CNPU_ERUPTIONS, texte: 'pas d\'aciclovir par la bouche dans la varicelle simple de l\'enfant.' }];
const BOUFFEES = [{ source: SP2A_CRISE, texte: '4 bouffées toutes les 15 à 20 minutes, ou 1 bouffée pour 2 kg sans dépasser 15.' }, { cis: '63883282', texte: '1 à 2 bouffées, à renouveler quelques minutes plus tard si besoin.' }];
const RECTAL = [{ source: CNPU_DOULEUR, texte: 'voie rectale déconseillée, car l\'absorption est faible et imprévisible ; préférer la voie orale.' }];
const LIMITE_3M = 'Avant 3 mois, pas de calcul ici : avis spécialisé.';
const LIMITE_40 = 'À partir de 40 kg : posologie de l\'adulte, à lire dans le RCP.';

export const BESOINS = [
  { id: 'douleur-fievre', nom: 'Douleur, fièvre', synonymes: ['antalgique', 'antipyretique', 'fievre', 'douleur', 'antidouleur', 'ains', 'anti inflammatoire'] },
  { id: 'vomissements', nom: 'Nausées, vomissements', synonymes: ['antiemetique', 'anti emetique', 'antivomitif', 'vomissement', 'nausee', 'vomit'],
    note: 'La réhydratation orale passe avant l\'antiémétique, surtout chez le nourrisson. Selon la HAS, il ne se justifie que si les vomissements exposent à des complications graves ou très gênantes. Le Collège de pédiatrie ne les recommande pas dans la gastro-entérite aiguë.',
    lien: [{ nom: 'Position de la HAS, résumée par Vidal', lien: 'https://www.vidal.fr/actualites/29971-antiemetiques-actualisation-de-la-strategie-therapeutique-par-la-has.html' }, CNPU_DIARRHEE] },
  { id: 'transports', nom: 'Mal des transports', synonymes: ['mal des transports', 'transport', 'voiture'] },
  { id: 'diarrhee', nom: 'Diarrhée', synonymes: ['antidiarrheique', 'anti diarrheique', 'diarrhee', 'gastro enterite', 'gastroenterite', 'gastro'], note: 'Le traitement de base est la réhydratation orale : ces médicaments viennent en complément.' },
  { id: 'constipation', nom: 'Constipation', synonymes: ['laxatif', 'constipation', 'constipe'] },
  { id: 'reflux', nom: 'Reflux', synonymes: ['reflux', 'rgo', 'regurgitation'] },
  { id: 'spasmes', nom: 'Douleurs abdominales, spasmes', synonymes: ['antispasmodique', 'spasme', 'colique', 'mal au ventre', 'douleur abdominale', 'douleurs abdominales'] },
  { id: 'otite', nom: 'Otite moyenne aiguë', synonymes: ['otite moyenne', 'otite', 'oma'], note: 'Otite congestive ou séromuqueuse : pas d\'antibiotique. Après 2 ans, avec des symptômes modérés : réévaluer à 48-72 h sans antibiotique. Otite externe : voir l\'onglet Recherche.' },
  { id: 'angine', nom: 'Angine', synonymes: ['angine', 'pharyngite', 'trod'], note: 'Pas d\'antibiotique sans test rapide positif, ni avant 3 ans.' },
  { id: 'antibiotique', nom: 'Antibiotique, autre infection', synonymes: ['antibiotique', 'antibiotherapie', 'infection', 'pneumonie', 'sinusite', 'cystite', 'pyelonephrite'], note: 'Doses du RCP, par ordre alphabétique et non de préférence. Le choix dépend de l\'infection : voir la recherche par indication et les fiches HAS.' },
  { id: 'allergie', nom: 'Allergie, urticaire, prurit', synonymes: ['antihistaminique', 'anti histaminique', 'allergie', 'urticaire', 'prurit', 'rhinite', 'demangeaison'] },
  { id: 'corticoide', nom: 'Corticoïde par la bouche', synonymes: ['corticoide', 'corticotherapie', 'cortisone'], note: 'Cure de moins de 10 jours : arrêt sans décroissance, selon les RCP.' },
  { id: 'asthme', nom: 'Asthme', synonymes: ['asthme', 'bronchodilatateur', 'crise d asthme'] },
  { id: 'vers', nom: 'Vers intestinaux, oxyures', synonymes: ['vermifuge', 'oxyure', 'oxyurose', 'ver', 'vers', 'antiparasitaire', 'ascaris'] },
  { id: 'gale', nom: 'Gale', synonymes: ['gale', 'scabiose'] },
  { id: 'muguet', nom: 'Muguet', synonymes: ['muguet', 'candidose buccale', 'candidose', 'antifongique'] },
  { id: 'herpes', nom: 'Herpès, varicelle', synonymes: ['herpes', 'varicelle', 'gingivostomatite'] },
  { id: 'grippe', nom: 'Grippe', synonymes: ['grippe', 'antiviral'], note: 'À commencer dans les 48 heures après le début des symptômes.' },
  { id: 'fer', nom: 'Carence en fer', synonymes: ['carence martiale', 'anemie', 'supplementation en fer', 'fer'] },
  { id: 'toux', nom: 'Toux', synonymes: ['antitussif', 'toux'] },
];

export const MEDICAMENTS = [
  // Douleur, fièvre
  { id: 'paracetamol', nom: 'Paracétamol, par la bouche', besoins: ['douleur-fievre'], synonymes: ['paracetamol', 'doliprane', 'efferalgan', 'dafalgan'], unite: 'mg',
    attention: 'Compter tout le paracétamol déjà donné. Contre-indiqué si insuffisance hépatique sévère.',
    schemas: [
      { poidsMin: 3, poidsMax: 40, parPrise: [15, 15, 15], prises: [4], maxPrise: 500, intervalle: '6 heures entre deux prises',
        ref: { cis: '66477582', phrase: 'La dose quotidienne de paracétamol recommandée est d’environ 60 mg/kg/jour, à répartir en 4 ou 6 prises, soit environ 15 mg/kg toutes les 6 heures.' } },
      { poidsPlus: 40, poidsMax: 49.9, texte: '500 mg par prise, à renouveler après 4 heures au moins, sans dépasser 3 g par jour ni 60 mg/kg/jour.',
        ref: { cis: '66731536', phrase: 'Posologie recommandée : environ 60 mg/kg/jour à répartir en plusieurs prises sans dépasser les doses maximales indiquées dans le tableau' } },
      { poidsMin: 50, texte: '500 mg à 1 g par prise, à renouveler après 4 heures au moins, sans dépasser 3 g par jour.',
        ref: { cis: '66731536', phrase: 'Posologie recommandée : environ 60 mg/kg/jour à répartir en plusieurs prises sans dépasser les doses maximales indiquées dans le tableau' } }],
    formes: [{ nom: 'Suspension 2,4 % (24 mg/mL)', motif: /paracetamol.* 2\.4 (pour cent|%)|doliprane 2\.4/, parMl: 24, poidsMax: 26, seringue: 'Seringue graduée en kg : tirer jusqu\'au poids de l\'enfant.' }] },
  { id: 'paracetamol-suppo', nom: 'Paracétamol, suppositoire', besoins: ['douleur-fievre'], synonymes: ['paracetamol', 'doliprane', 'suppositoire'], unite: 'mg',
    attention: 'Pas en cas de diarrhée. Compter tout le paracétamol déjà donné.',
    schemas: [
      { poidsMin: 3, poidsMax: 4.9, autres: RECTAL, texte: '½ suppositoire à 100 mg (50 mg), à renouveler après 6 heures si besoin, 4 fois par jour au plus.', ref: { cis: '66057393', phrase: 'la posologie est de 50 mg, soit un demi-suppositoire à 100 mg, à renouveler si besoin au bout de 6 heures' }, limite: 'Le RCP donne ½ suppositoire de 3 à 4 kg et 1 suppositoire de 5 à 8 kg.' },
      { poidsMin: 5, poidsMax: 8, autres: RECTAL, texte: '1 suppositoire à 100 mg, à renouveler après 6 heures si besoin, 4 fois par jour au plus.', ref: { cis: '66057393', phrase: 'Pour les nourrissons pesant 5 à 8 kg (environ 2 à 9 mois) : la posologie est d\'un suppositoire à 100 mg' } },
      { poidsPlus: 8, poidsMax: 12, autres: RECTAL, texte: '1 suppositoire à 150 mg, à renouveler après 6 heures si besoin, 4 fois par jour au plus.', ref: { cis: '60310861', phrase: 'La posologie est de 1 suppositoire à 150 mg, à renouveler si besoin au bout de 6 heures, sans dépasser 4 suppositoires par jour.' } },
      { poidsPlus: 12, poidsMax: 16, autres: RECTAL, texte: '1 suppositoire à 200 mg, à renouveler après 6 heures si besoin, 4 fois par jour au plus.', ref: { cis: '64361369', phrase: 'La posologie est de 1 suppositoire à 200 mg, à renouveler si besoin au bout de 6 heures, sans dépasser 4 suppositoires par jour.' } },
      { poidsPlus: 16, poidsMax: 24, autres: RECTAL, texte: '1 suppositoire à 300 mg, à renouveler après 6 heures si besoin, 4 fois par jour au plus.', ref: { cis: '67210479', phrase: 'La posologie est de 1 suppositoire à 300 mg, à renouveler si besoin au bout de 6 heures, sans dépasser 4 suppositoires par jour.' } }],
    formes: [{ motif: /^(doliprane|efferalgan|paracetamol).*(100|150|200|300) mg.*suppositoire/ }] },
  { id: 'ibuprofene', nom: 'Ibuprofène', besoins: ['douleur-fievre'], synonymes: ['ibuprofene', 'advil', 'antarene', 'nurofen', 'ains'], unite: 'mg',
    attention: 'Varicelle : contre-indiqué pour le Collège de pédiatrie, à éviter pour le RCP. L\'ANSM demande de privilégier le paracétamol, et de limiter l\'AINS à 3 jours pour la fièvre et 5 jours pour la douleur.',
    lien: [CNPU_ERUPTIONS, { nom: 'ANSM, AINS et infections graves', lien: 'https://ansm.sante.fr/actualites/anti-inflammatoires-non-steroidiens-ains-et-complications-infectieuses-graves' }],
    schemas: [{ age: [3, 12 * ANS + 1], poidsMax: 30, parJour: [20, 30, 30], prises: [3], intervalle: '8 heures entre deux prises', autres: [{ source: CNPU_DOULEUR, parPrise: [7.5, 7.5, 7.5], prises: [4], texte: 'Ou 10 mg/kg toutes les 8 heures, comme ici.' }],
      ref: { cis: '62574938', phrase: 'La posologie usuelle est de 20 à 30 mg/kg/jour en 3 prises par jour (sans dépasser 30 mg/kg/jour).' } }],
    formes: [{ nom: 'Suspension 20 mg/mL', motif: /(ibuprofene|antarene|advil|nureflex|nurofen).* 20 mg\/ ?(1 )?ml/, parMl: 20, seringue: 'Seringue graduée en kg : une graduation égale au poids donne 10 mg/kg.' }] },
  { id: 'tramadol', nom: 'Tramadol en gouttes', besoins: ['douleur-fievre'], synonymes: ['tramadol', 'contramal', 'topalgic'], unite: 'mg', seulement: 'Douleur modérée à intense, pas pour la fièvre',
    attention: 'Opioïde : risque de dépression respiratoire, surtout chez les métaboliseurs rapides. Prescrire en gouttes par prise. Contre-indiqué si insuffisance respiratoire sévère ou épilepsie non contrôlée.',
    schemas: [{ age: [3 * ANS, TOUJOURS], parPrise: [1, 2, 1], prises: [3, 4], maxPrise: 100, intervalle: '6 à 8 heures entre deux prises',
      ref: { cis: '60477650', phrase: 'La posologie habituelle par prise est de 1 mg/kg de tramadol' } }],
    formes: [{ nom: 'Solution 100 mg/mL', motif: /(contramal|topalgic|tramadol) .*100 mg\/ml, solution buvable/, unite: 'goutte', contient: 2.5, pas: 1 }] },

  // Nausées, vomissements
  { id: 'metopimazine', nom: 'Métopimazine, solution buvable', besoins: ['vomissements'], synonymes: ['metopimazine', 'vogalene'], unite: 'mg',
    attention: 'Dose maximale, 5 jours au plus. Contient de l\'alcool (49 mg/mL). Effet sédatif possible.',
    schemas: [
      { age: [1, 12 * ANS], poidsMax: 15, parJour: [1, 1, 1], prises: [3], auPlus: true, intervalle: '4 à 6 heures entre deux prises, de préférence 15 minutes avant le repas', duree: '5 jours au plus.', limite: 'Avant 1 mois, pas de calcul ici : le RCP ne parle que du nourrisson et de l\'enfant.',
        ref: { cis: '66745607', phrase: 'La dose maximale est de 1 mg par kg de poids et par jour à répartir en 3 prises.' } },
      { age: [1, 12 * ANS], poidsPlus: 15, texte: '1 cuillère à café (5 mg, 5 mL) par prise au plus, jusqu\'à 3 fois par jour (15 mg/jour au plus). Ne pas utiliser la seringue.', duree: '5 jours au plus.',
        ref: { cis: '66745607', phrase: 'La dose maximale est de 15 mg /jour, soit maximum 3 cuillères à café à répartir en 3 prises.' } },
      { age: [12 * ANS, TOUJOURS], texte: '1 à 2 cuillères à café (5 à 10 mg) par prise, jusqu\'à 3 fois par jour.', duree: '5 jours au plus.',
        ref: { cis: '66745607', phrase: 'La dose recommandée est de 15 à 30 mg/jour, soit 3 à 6 cuillères à café à répartir en 3 prises.' } }],
    formes: [{ nom: 'Solution 0,1 % (1 mg/mL)', motif: /^vogalene 0\.1 %/, parMl: 1, seringue: 'Seringue graduée en kg : tirer jusqu\'au poids de l\'enfant.' }] },
  { id: 'metopimazine-suppo', nom: 'Métopimazine, suppositoire à 5 mg', besoins: ['vomissements'], synonymes: ['metopimazine', 'vogalene', 'suppositoire'], unite: 'mg',
    attention: 'Dose maximale, 5 jours au plus.',
    schemas: [
      { age: [1, 12 * ANS], poidsMin: 7.5, poidsMax: 15, parJour: [1, 1, 1], prises: [3], auPlus: true, duree: '5 jours au plus.', ref: { cis: '63610522', phrase: 'La dose maximale est de 1 mg/kg/jour à répartir en 3 prises.' } },
      { age: [1, 12 * ANS], poidsPlus: 15, texte: '1 suppositoire par prise au plus, jusqu\'à 3 fois par jour.', duree: '5 jours au plus.', ref: { cis: '63610522', phrase: 'Ceci correspond donc à maximum 1 suppositoire par prise et jusqu’à 3 fois par jour.' } },
      { age: [12 * ANS, TOUJOURS], texte: '1 à 2 suppositoires par prise, jusqu\'à 3 fois par jour.', duree: '5 jours au plus.', ref: { cis: '63610522', phrase: 'La dose recommandée est de 15 à 30 mg par jour, soit 3 à 6 suppositoires à répartir en 3 prises.' } }],
    formes: [{ nom: 'Suppositoire sécable 5 mg', motif: /^vogalene 5 mg, suppositoire/, unite: 'suppositoire', contient: 5, pas: 0.5 }] },
  { id: 'metopimazine-lyoc', nom: 'Métopimazine, lyophilisat à 7,5 mg', besoins: ['vomissements'], synonymes: ['metopimazine', 'vogalene', 'vogalib', 'lyoc'], unite: 'mg',
    attention: '5 jours au plus. Avant 6 ans : dissoudre dans un demi-verre d\'eau.',
    schemas: [
      { age: [1, 12 * ANS], poidsMin: 15, texte: '1 lyophilisat par prise, 2 fois par jour au plus.', duree: '5 jours au plus.', ref: { cis: '68318931', phrase: 'Ceci correspond donc à 1 lyophilisat oral par prise et jusqu’à maximum 2 fois par jour.' } },
      { age: [12 * ANS, TOUJOURS], texte: '1 lyophilisat par prise, jusqu\'à 4 fois par jour.', duree: '5 jours au plus.', ref: { cis: '68318931', phrase: 'Ceci correspond donc à 1 lyophilisat oral par prise et jusqu’à 4 fois par jour.' } }],
    formes: [{ motif: /^vogalene lyoc/ }] },
  { id: 'dimenhydrinate', nom: 'Dimenhydrinate, sirop', besoins: ['vomissements', 'transports'], synonymes: ['dimenhydrinate', 'nausicalm'], unite: 'mg',
    attention: 'Antihistaminique sédatif. Pas si les vomissements s\'accompagnent de fièvre.',
    schemas: [
      { titre: 'Vomissements sans fièvre', pour: ['vomissements'], age: [6 * ANS, 15 * ANS], texte: '1 à 2 doses de 5 mL toutes les 6 à 8 heures, 10 doses par jour au plus.', duree: '2 jours au plus sans avis médical.', ref: { cis: '63137902', phrase: 'Enfant de 6 à 15 ans: 1 à 2 doses de 5 ml toutes les 6 à 8 heures.' } },
      { titre: 'Mal des transports', pour: ['transports'], age: [2 * ANS, 6 * ANS], texte: '2,5 à 5 mL une demi-heure avant le départ, 5 doses de 5 mL par jour au plus.', ref: { cis: '63137902', phrase: 'Enfant de 2 à 6 ans: 1 dose de 2,5 ml à 1 dose de 5 ml.' } },
      { titre: 'Mal des transports', pour: ['transports'], age: [6 * ANS, 15 * ANS], texte: '5 à 10 mL une demi-heure avant le départ, 10 doses de 5 mL par jour au plus.', ref: { cis: '63137902', phrase: 'Enfant de plus de 6 ans jusqu\'à 15 ans: 1 à 2 doses de 5 ml.' } }],
    formes: [{ motif: /^nausicalm, sirop/ }] },
  { id: 'domperidone', nom: 'Dompéridone', besoins: ['vomissements'], synonymes: ['domperidone', 'motilium'], unite: 'mg',
    attention: 'La HAS recommande de ne pas l\'utiliser chez l\'enfant. Risque d\'allongement du QT.',
    lien: { nom: 'Position de la HAS, résumée par Vidal', lien: 'https://www.vidal.fr/actualites/29971-antiemetiques-actualisation-de-la-strategie-therapeutique-par-la-has.html' },
    schemas: [{ age: [12 * ANS, TOUJOURS], poidsMin: 35, texte: '1 comprimé à 10 mg, 3 fois par jour au plus.', duree: 'Une semaine au plus.', ref: { cis: '62128302', phrase: 'Un comprimé à 10 mg, jusqu’à 3 fois par jour, la dose maximale étant de 30 mg par jour.' } }],
    formes: [{ motif: /^(domperidone|motilium).*10 mg/ }] },
  { id: 'metoclopramide', nom: 'Métoclopramide', besoins: ['vomissements'], synonymes: ['metoclopramide', 'primperan'],
    exclu: 'Chez l\'enfant, réservé en seconde intention aux vomissements retardés des chimiothérapies. Contre-indiqué avant 1 an.', schemas: [], formes: [{ motif: /^metoclopramide.*comprime/ }] },
  { id: 'ondansetron', nom: 'Ondansétron', besoins: ['vomissements'], synonymes: ['ondansetron', 'zophren', 'setofilm'],
    exclu: 'Par la bouche chez l\'enfant, indiqué seulement pour les vomissements des chimiothérapies.', schemas: [], formes: [{ motif: /^zophren.*(sirop|lyophilisat)/ }] },

  // Digestif
  { id: 'racecadotril', nom: 'Racécadotril, suspension buvable', besoins: ['diarrhee'], synonymes: ['racecadotril', 'tiorfan'], unite: 'mg', attention: 'En complément de la réhydratation orale.',
    schemas: [{ age: [3, TOUJOURS], poidsMin: 7, poidsMax: 52, parPrise: [1.5, 1.5, 1.5], prises: [3], duree: 'Jusqu\'à deux selles moulées, 7 jours au plus.', ref: { cis: '60111471', phrase: 'Elle est de 1,5 mg/kg/prise (qui correspond à une dose-kg).' } }],
    formes: [{ nom: 'Suspension 4 mg/mL', motif: /^tiorfan 4 mg\/ml/, parMl: 4, seringue: 'Seringue graduée en kg : tirer jusqu\'au poids de l\'enfant.' }] },
  { id: 'racecadotril-sachet', nom: 'Racécadotril, sachets', besoins: ['diarrhee'], synonymes: ['racecadotril', 'tiorfan'], unite: 'mg', attention: 'En complément de la réhydratation orale.',
    schemas: [
      { age: [3, TOUJOURS], poidsMax: 8.9, texte: '1 sachet à 10 mg, 3 fois par jour.', limite: 'Le RCP cite l\'âge de 1 mois, mais aucune étude avant 3 mois.', duree: '7 jours au plus.', ref: { cis: '62804360', phrase: 'Pour un nourrisson de moins de 9 Kg: 1 sachet, 3 fois par jour' } },
      { age: [3, TOUJOURS], poidsMin: 9, poidsMax: 12.9, texte: '2 sachets à 10 mg, 3 fois par jour.', duree: '7 jours au plus.', ref: { cis: '62804360', phrase: 'Pour un nourrisson de 9 à 13 kg: 2 sachets, 3 fois par jour.' } },
      { age: [3, TOUJOURS], poidsMin: 13, poidsMax: 27, texte: '1 sachet à 30 mg, 3 fois par jour.', duree: '7 jours au plus.', ref: { cis: '69778288', phrase: 'Pour un enfant de 13 à 27 Kg : 1 sachet de 30 mg 3 fois par jour' } },
      { age: [3, 15 * ANS], poidsPlus: 27, texte: '2 sachets à 30 mg, 3 fois par jour.', duree: '7 jours au plus.', ref: { cis: '69778288', phrase: 'Pour un enfant de plus de 27 Kg : 2 sachets de 30mg, 3 fois par jour' } }],
    formes: [{ motif: /^tiorfan (10|30) mg/ }] },
  { id: 'diosmectite', nom: 'Diosmectite', besoins: ['diarrhee'], synonymes: ['diosmectite', 'smecta'], attention: 'En complément de la réhydratation orale. Non indiquée avant 2 ans.',
    schemas: [{ age: [2 * ANS, 15 * ANS], texte: '4 sachets par jour pendant 3 jours, puis 2 sachets par jour pendant 4 jours.', ref: { cis: '66221405', phrase: 'Chez l\'enfant à partir de 2 ans : 4 sachets par jour pendant 3 jours puis 2 sachets par jour pendant 4 jours.' } }],
    formes: [{ motif: /^(diosmectite|smecta) .*sachet/ }] },
  { id: 'loperamide', nom: 'Lopéramide', besoins: ['diarrhee'], synonymes: ['loperamide', 'imodium'], attention: 'Contre-indiqué si diarrhée avec sang ou fièvre importante.',
    schemas: [{ age: [15 * ANS, TOUJOURS], texte: '2 gélules à 2 mg, puis 1 après chaque selle non moulée, 6 par jour au plus.', duree: '2 jours au plus.', ref: { cis: '61203061', phrase: 'Imodiumcaps ne doit pas être utilisé chez l\'enfant de moins de 15 ans.' } }],
    formes: [{ motif: /^(imodiumcaps|loperamide.*gelule)/ }] },
  { id: 'macrogol-4', nom: 'Macrogol 4000, sachets à 4 g', besoins: ['constipation'], synonymes: ['macrogol', 'forlax'], attention: 'Écarter une cause organique, surtout avant 2 ans. 3 mois au plus.',
    schemas: [
      { age: [6, ANS], texte: '1 sachet à 4 g par jour.', ref: { cis: '69198794', phrase: 'De 6 mois à 1 an : 1 sachet (4 g) par jour.' } },
      { age: [ANS, 4 * ANS], texte: '1 à 2 sachets à 4 g par jour.', ref: { cis: '69198794', phrase: 'Entre 1 an et 4 ans : 1 à 2 sachets (4 à 8 g) par jour.' } },
      { age: [4 * ANS, 8 * ANS], texte: '2 à 4 sachets à 4 g par jour.', ref: { cis: '69198794', phrase: 'De 4 ans à 8 ans : 2 à 4 sachets (8 à 16 g) par jour.' } }],
    formes: [{ motif: /^(forlax|macrogol).* 4 g/ }] },
  { id: 'macrogol-10', nom: 'Macrogol 4000, sachets à 10 g', besoins: ['constipation'], synonymes: ['macrogol', 'forlax'], attention: '3 mois au plus chez l\'enfant.',
    schemas: [{ age: [8 * ANS, TOUJOURS], texte: '1 à 2 sachets à 10 g par jour, de préférence le matin en une prise.', ref: { cis: '69298346', phrase: 'La posologie est de 1 à 2 sachets par jour (10 à 20 g) à prendre de préférence en une seule prise, le matin.' } }],
    formes: [{ motif: /^(forlax|macrogol 4000).* 10 g/ }] },
  { id: 'lactulose', nom: 'Lactulose', besoins: ['constipation'], synonymes: ['lactulose', 'duphalac'],
    schemas: [
      { age: [0, ANS], texte: 'Jusqu\'à 5 mL par jour.', ref: { cis: '62729121', phrase: 'Nourrissons de 0 à 12 mois : jusqu’à 5 ml par jour.' } },
      { age: [ANS, 7 * ANS], texte: '5 à 10 mL par jour.', ref: { cis: '62729121', phrase: 'Enfants de 1 à 6 ans : 1 graduation de 5 ml à 1 graduation de 10 ml par jour.' } },
      { age: [7 * ANS, 15 * ANS], texte: 'Attaque : 15 mL par jour. Entretien : 10 mL par jour.', ref: { cis: '62729121', phrase: 'traitement d\'attaque : 1 graduation de 15 ml par jour.' } }],
    formes: [{ motif: /^(duphalac 66|lactulose.*66\.5)/ }] },
  { id: 'gaviscon', nom: 'Alginate, suspension nourrissons', besoins: ['reflux'], synonymes: ['gaviscon', 'alginate'], attention: 'Contre-indiqué si atteinte rénale. Après le repas, sans mélanger au lait.',
    schemas: [[0, 1, '1 mL après chacun des 6 repas', 'de 0 à 1 mois : 1 ml après chacun des 6 repas'], [1, 2, '1,5 mL après chacun des 5 repas', 'de 1 à 2 mois : 1,5 ml après chacun des 5 repas'],
      [2, 4, '2 mL après chacun des 5 repas', 'de 2 à 4 mois : 2 ml après chacun des 5 repas'], [4, 18, '2,5 mL après chacun des 4 repas', 'de 4 à 18 mois : 2,5 ml après chacun des 4 repas'],
      [18, 6 * ANS, '5 mL après chacun des 4 repas', 'au-delà de 18 mois : 5 ml après chacun des 4 repas.']].map(([a, b, texte, phrase]) => ({ age: [a, b], texte: `${texte}.`, ref: { cis: '66711455', phrase } })),
    formes: [{ motif: /^gaviscon nourrissons/ }] },
  { id: 'esomeprazole', nom: 'Ésoméprazole, sachets à 10 mg', besoins: ['reflux'], synonymes: ['esomeprazole', 'inexium', 'ipp'], attention: 'Pas pour les régurgitations simples du nourrisson : non recommandé avant 1 an.',
    schemas: [{ age: [ANS, 12 * ANS], poidsMin: 10, texte: '1 sachet à 10 mg, une fois par jour (reflux symptomatique).', duree: '8 semaines au plus.', ref: { cis: '63451237', phrase: '10 mg une fois par jour, pendant au maximum 8 semaines.' } }],
    formes: [{ motif: /^inexium 10 mg/ }] },
  { id: 'phloroglucinol', nom: 'Phloroglucinol 80 mg', besoins: ['spasmes'], synonymes: ['phloroglucinol', 'spasfon'], attention: 'Chez l\'enfant, à dissoudre dans un verre d\'eau.',
    schemas: [{ age: [2 * ANS, 15 * ANS], texte: '1 lyophilisat à 80 mg au moment de la crise, à renouveler après 2 heures au moins, 2 par jour au plus.', ref: { cis: '62944693', phrase: 'Chez l\'enfant de plus de 2 ans, la posologie usuelle est d’1 lyophilisat oral' } }],
    formes: [{ motif: /^(spasfon lyoc 80|phloroglucinol.* 80 mg, comprime orodispersible)/ }] },

  // Antibiotiques
  { id: 'amoxicilline', nom: 'Amoxicilline', besoins: ['otite', 'angine', 'antibiotique'], synonymes: ['amoxicilline', 'clamoxyl', 'amox'], unite: 'mg',
    attention: 'Contre-indiquée si allergie aux pénicillines.',
    schemas: [
      { ...OMA, parJour: [80, 80, 80], maxJour: 3000, autres: [{ source: GPIP, parJour: [80, 100, 80], prises: [2], maxJour: 3000 }, DUREE_PILLY] },
      { ...ANGINE, parJour: [50, 50, 50], maxJour: 2000, duree: '6 jours.' },
      { titre: 'Pneumonie sans signe de gravité', age: [3, TOUJOURS], poidsMax: 39.9, parJour: [80, 100, 90], prises: [3], maxJour: 3000, duree: '5 jours.', source: CNPU_PNEUMONIE, autres: [{ source: GPIP, parJour: [80, 100, 80], prises: [2], maxJour: 3000 }], limite: `${LIMITE_3M} ${LIMITE_40}` },
      { titre: 'Sinusite maxillaire aiguë', age: [3 * ANS, TOUJOURS], poidsMax: 39.9, parJour: [80, 80, 80], prises: [3, 2], maxJour: 3000, duree: '10 jours.', source: CNPU_SINUSITE, autres: [{ source: CRATB, parJour: [80, 100, 80], prises: [2], maxJour: 3000 }], limite: `${LIMITE_40} Plafond de 3 g par jour repris de la HAS.` },
      { titre: 'Autres infections, fourchette du RCP', age: [3, TOUJOURS], poidsMax: 39.9, parJour: [20, 90, 90], prises: [3, 2], maxJour: 3000, limite: `${LIMITE_3M} ${LIMITE_40} Plafond de 3 g par jour repris de la HAS.`,
        note: 'Le RCP réserve le schéma en 2 prises aux posologies les plus élevées. Cas particuliers (Lyme, typhoïde, endocardite) : voir le RCP.',
        ref: { cis: '66773446', phrase: '20 à 90 mg/kg/jour en plusieurs prises*.' } }],
    formes: [125, 250, 500].map((n) => ({ nom: `Suspension ${n} mg/5 mL`, motif: new RegExp(`^amoxicilline(?!.*clavulanique).* ${n} mg ?/ ?5 ml`), parMl: n / 5 })) },
  { id: 'amox-clav', nom: 'Amoxicilline et acide clavulanique', besoins: ['otite', 'antibiotique'], synonymes: ['augmentin', 'clavulanique', 'amoxicilline acide clavulanique', 'amoxicilline clavulanique'], unite: 'mg d\'amoxicilline', court: 'mg',
    attention: 'Contre-indiquée si allergie aux pénicillines ou antécédent d\'atteinte hépatique due à ce médicament. À prendre au cours du repas.',
    schemas: [
      { ...OMA, titre: 'Otite avec conjonctivite purulente', parJour: [80, 80, 80], maxJour: 3000 },
      { titre: 'Autres infections, fourchette du RCP', age: [3, TOUJOURS], poidsMax: 39.9, parJour: [40, 80, 80], prises: [3], maxJour: 3000, limite: `${LIMITE_3M} ${LIMITE_40}`,
        ref: { cis: '64550843', phrase: 'de 40 mg/5 mg/kg/jour à 80 mg/10 mg/kg/jour (sans dépasser 3000 mg/375 mg par jour) en trois prises' } }],
    formes: [{ nom: 'Suspension 100 mg/12,5 mg par mL', motif: /^(augmentin|amoxicilline.*clavulanique).*100 mg\/12\.50? mg par ml/, parMl: 100 }] },
  { id: 'azithromycine', nom: 'Azithromycine', besoins: ['antibiotique'], synonymes: ['azithromycine', 'zithromax'], unite: 'mg', attention: 'Macrolide : vérifier les interactions et le risque de QT long.',
    schemas: [{ age: [3, TOUJOURS], parJour: [20, 20, 20], prises: [1], maxJour: 500, duree: '3 jours.', limite: LIMITE_3M, ref: { cis: '67287098', phrase: '20 mg/kg/jour, en une prise unique journalière, sans dépasser la posologie adulte (500 mg/jour), pendant 3 jours.' } }],
    formes: [{ nom: 'Suspension 40 mg/mL', motif: /^(zithromax|azithromycine).*40 mg\/ml/, parMl: 40 }] },
  { id: 'cefaclor', nom: 'Céfaclor', besoins: ['antibiotique'], synonymes: ['cefaclor', 'alfatil'], unite: 'mg', attention: 'Contre-indiqué si allergie aux céphalosporines.',
    schemas: [{ age: [3, TOUJOURS], poidsMax: 39.9, parJour: [20, 40, 20], prises: [3], maxJour: 1000, limite: `${LIMITE_3M} ${LIMITE_40}`, note: 'Usuelle : 20 mg/kg/j. Infections plus sévères : 40 mg/kg/j.',
      ref: { cis: '61926913', phrase: 'des doses de 40 mg/kg/jour, divisées en trois prises, sont recommandées avec une dose maximale de 1 g/jour.' } }],
    formes: [125, 250].map((n) => ({ nom: `Suspension ${n} mg/5 mL`, motif: new RegExp(`^(alfatil|cefaclor).* ${n} mg/5 ml`), parMl: n / 5 })) },
  { id: 'cefixime', nom: 'Céfixime', besoins: ['antibiotique'], synonymes: ['cefixime', 'oroken'], unite: 'mg', attention: 'Contre-indiqué si allergie aux céphalosporines.',
    schemas: [
      { titre: 'Pyélonéphrite sans signe de gravité, avant 6 mois', age: [3, 6], parJour: [8, 8, 8], prises: [2], maxJour: 400, source: CRATB,
        autres: [{ source: CNPU_URINES, texte: 'possible dès 3 mois sans signe de gravité, sans dose indiquée.' }, { cis: '66907450', texte: 'réservé à l\'enfant de plus de 6 mois, et dans la pyélonéphrite en relais d\'au moins 4 jours de traitement injectable.' }] },
      { age: [6, 12 * ANS], parJour: [8, 8, 8], prises: [2], maxJour: 400, limite: 'Plafond de 400 mg par jour : dose de l\'adulte.', ref: { cis: '66907450', phrase: 'est de 8 mg/kg/jour en deux administrations, à 12 heures d\'intervalle, soit 4 mg/kg et par prise.' } },
      { age: [12 * ANS, TOUJOURS], texte: '1 comprimé à 200 mg, 2 fois par jour.', ref: { cis: '67393849', phrase: 'est de 400 mg/j, en deux administrations, à 12 heures d\'intervalle.' } }],
    formes: [{ nom: 'Nourrissons, 40 mg/5 mL', motif: /^(oroken|cefixime).* 40 mg\/5 ml/, parMl: 8, age: [3, 30] }, { nom: 'Enfants, 100 mg/5 mL', motif: /^(oroken|cefixime).* 100 mg\/5 ml/, parMl: 20, age: [30, 12 * ANS] }] },
  { id: 'cefpodoxime', nom: 'Cefpodoxime', besoins: ['otite', 'angine', 'antibiotique'], synonymes: ['cefpodoxime', 'orelox'], unite: 'mg', attention: 'Contre-indiqué si allergie aux céphalosporines. À prendre au cours du repas.', role: { otite: 'Si allergie aux pénicillines', angine: 'Si allergie aux pénicillines' },
    schemas: [
      { ...OMA, parJour: [8, 8, 8], maxJour: 400 },
      { ...ANGINE, parJour: [8, 8, 8], maxJour: 200, duree: '5 jours.', autres: [{ source: GPIP, poidsPlus: 25, parJour: [8, 8, 8], prises: [2], maxJour: 400 }] },
      { titre: 'Autres infections, dose du RCP', age: [3, TOUJOURS], poidsMax: 39.9, parJour: [8, 8, 8], prises: [2], maxJour: 400, limite: `${LIMITE_3M} ${LIMITE_40}`, ref: { cis: '67932983', phrase: 'La posologie moyenne est de 8 mg/kg/jour, sans dépasser la dose adulte (200 mg/jour dans l’angine et 400 mg/jour dans les autres indications), répartis en 2 prises à 12 heures d’intervalle.' } }],
    formes: [{ nom: 'Suspension 40 mg/5 mL', motif: /^(orelox|cefpodoxime).* 40 mg\/5 ml/, parMl: 8, seringue: 'Seringue graduée en kg (5 à 25 kg) : tirer jusqu\'au poids de l\'enfant.' }] },
  { id: 'cefuroxime', nom: 'Céfuroxime', besoins: ['antibiotique'], synonymes: ['cefuroxime', 'zinnat'], unite: 'mg', attention: 'Contre-indiqué si allergie aux céphalosporines ou réaction sévère à une bêta-lactamine.',
    schemas: [{ age: [3, TOUJOURS], poidsMax: 39.9, parPrise: [10, 15, 10], prises: [2], maxPrise: 250, note: 'Angine et sinusite : 10 mg/kg par prise. Otite, infections urinaires, peau : 15 mg/kg par prise.', limite: LIMITE_40,
      ref: { cis: '61068069', phrase: '15 mg/kg deux fois par jour, jusqu’à un maximum de 250 mg deux fois par jour' } }],
    formes: [{ nom: 'Suspension 125 mg/5 mL', motif: /^(zinnat|cefuroxime).* 125 mg\/5 ml/, parMl: 25 }] },
  { id: 'clarithromycine', nom: 'Clarithromycine', besoins: ['angine', 'antibiotique'], synonymes: ['clarithromycine', 'zeclar'], unite: 'mg', attention: 'Macrolide : nombreuses interactions, risque de QT long.', role: { angine: 'Si contre-indication aux bêta-lactamines' },
    schemas: [
      { ...ANGINE, age: [3 * ANS, 12 * ANS], parJour: [15, 15, 15], maxJour: 1000, duree: '5 jours.',
        autres: [{ source: GPIP, parJour: [30, 30, 30], prises: [2], maxJour: 500, texte: 'Valeur isolée : les autres sources donnent 15 mg/kg/jour.' }, { source: CRATB, poidsPlus: 33.3, parJour: [15, 15, 15], prises: [2], maxJour: 500 }] },
      { titre: 'Autres infections, dose du RCP', age: [6, 12 * ANS], parJour: [15, 15, 15], prises: [2], maxJour: 1000, duree: '5 à 10 jours.', limite: 'Âges limités à ceux des essais cités par le RCP (6 mois à 12 ans).', ref: { cis: '69875082', phrase: 'La posologie recommandée est de 15 mg/kg par jour, à répartir en 2 prises, jusqu\'à un maximum de 500 mg 2 fois par jour' } }],
    formes: [25, 50].map((n) => ({ nom: `Suspension ${n} mg/mL`, motif: new RegExp(`^(zeclar|clarithromycine).* ${n} mg/ml`), parMl: n })) },
  { id: 'cotrimoxazole', nom: 'Sulfaméthoxazole et triméthoprime', besoins: ['otite', 'antibiotique'], synonymes: ['bactrim', 'cotrimoxazole', 'sulfamethoxazole', 'trimethoprime'], unite: 'mg de sulfaméthoxazole', court: 'mg', attention: 'Contre-indiqué avant 6 semaines et si déficit en G6PD ou allergie aux sulfamides. Dose exprimée en sulfaméthoxazole.', role: { otite: 'Si contre-indication aux bêta-lactamines' },
    schemas: [
      { ...OMA, parJour: [30, 30, 30], maxJour: 800 },
      { titre: 'Autres infections, dose du RCP', age: [2, 12 * ANS], parJour: [30, 30, 30], prises: [2], maxJour: 800, limite: 'Le RCP commence à 6 semaines, le calcul ici à 2 mois. Plafond de 800 mg par jour : HAS (otite) et dose du RCP de 6 à 12 ans.', autres: [{ source: GPIP, poidsPlus: 26.6, parJour: [30, 30, 30], prises: [2], maxJour: 1600 }], ref: { cis: '69464049', phrase: 'est équivalente à une dose d’environ 6 mg de triméthoprime et 30 mg de sulfaméthoxazole par kg de poids corporel par jour.' } }],
    formes: [{ nom: 'Suspension 40 mg + 8 mg par mL', motif: /^bactrim 40 mg\/ml/, parMl: 40 }] },
  { id: 'penicilline-v', nom: 'Pénicilline V', besoins: ['antibiotique'], synonymes: ['penicilline v', 'phenoxymethylpenicilline', 'oracilline', 'penicilline'], unite: 'UI', attention: 'Contre-indiquée si allergie aux pénicillines ou aux céphalosporines.',
    schemas: [{ age: [1, TOUJOURS], poidsMax: 40, parJour: [50000, 100000, 50000], prises: [3, 2, 4], maxJour: 4000000, duree: '10 jours pour une angine.', note: 'Traitement curatif : 2 à 3 prises pour une angine, 3 ou 4 sinon. Prophylaxie : voir le RCP.', ref: { cis: '60270114', phrase: 'Chez le nourrisson et l\'enfant jusqu\'à 40 kg : 50 000 à 100 000 UI/kg/jour.' } }],
    formes: [{ nom: 'Suspension 250 000 UI/5 mL', motif: /^oracilline 250 000 ui\/5 ml/, parMl: 50000 }, { nom: 'Suspension 500 000 UI/5 mL', motif: /^oracilline 500 000 ui\/5 ml/, parMl: 100000 }, { nom: 'Suspension 1 000 000 UI/10 mL', motif: /^oracilline 1 000 000 ui\/10 ml/, parMl: 100000 }] },

  // Allergie
  { id: 'desloratadine', nom: 'Desloratadine, solution 0,5 mg/mL', besoins: ['allergie'], synonymes: ['desloratadine', 'aerius'],
    schemas: [
      { age: [ANS, 6 * ANS], texte: '2,5 mL (1,25 mg), une fois par jour.', ref: { cis: '69643760', phrase: 'Enfants de 1 à 5 ans : 2,5 ml (1,25 mg) d’Aerius solution buvable une fois par jour.' } },
      { age: [6 * ANS, 12 * ANS], texte: '5 mL (2,5 mg), une fois par jour.', ref: { cis: '69643760', phrase: 'Enfants de 6 à 11 ans : 5 ml (2,5 mg) d’Aerius solution buvable une fois par jour.' } },
      { age: [12 * ANS, TOUJOURS], texte: '10 mL (5 mg), une fois par jour.', ref: { cis: '69643760', phrase: 'La dose recommandée d’Aerius est de 10 ml (5 mg) de solution buvable une fois par jour.' } }],
    formes: [{ motif: /^(aerius|desloratadine).* 0\.5 mg\/ml/ }] },
  { id: 'cetirizine', nom: 'Cétirizine, gouttes à 10 mg/mL', besoins: ['allergie'], synonymes: ['cetirizine', 'zyrtec', 'virlix'], attention: 'À adapter si insuffisance rénale.',
    schemas: [
      { age: [2 * ANS, 6 * ANS], texte: '5 gouttes (2,5 mg), 2 fois par jour.', ref: { cis: '65016707', phrase: 'Enfants de 2 à 6 ans : 2,5 mg deux fois par jour (5 gouttes deux fois par jour).' } },
      { age: [6 * ANS, 12 * ANS], texte: '10 gouttes (5 mg), 2 fois par jour.', ref: { cis: '65016707', phrase: 'Enfants de 6 à 12 ans : 5 mg deux fois par jour (10 gouttes deux fois par jour).' } },
      { age: [12 * ANS, TOUJOURS], texte: '20 gouttes (10 mg), une fois par jour.', ref: { cis: '65016707', phrase: 'Adolescents de plus de 12 ans : 10 mg une fois par jour (20 gouttes).' } }],
    formes: [{ motif: /^(zyrtec|cetirizine|virlix).* 10 mg\/ml/ }] },
  { id: 'ketotifene', nom: 'Kétotifène', besoins: ['allergie'], synonymes: ['ketotifene', 'zaditen'], attention: 'Sédatif. Contre-indiqué si antécédent de convulsions. Rhinoconjonctivite allergique seulement.',
    schemas: [{ age: [4 * ANS, TOUJOURS], poidsPlus: 12, texte: '5 mL (1 mg) matin et soir. Commencer quelques jours par une demi-dose le soir.', ref: { cis: '60067562', phrase: '1 mesurette de solution (5 ml = 1 mg de kétotifène) matin et soir.' } }],
    formes: [{ motif: /^zaditen 1 mg\/5 ml/ }] },
  { id: 'hydroxyzine', nom: 'Hydroxyzine, sirop', besoins: ['allergie'], synonymes: ['hydroxyzine', 'atarax'], unite: 'mg', seulement: 'Prurit', attention: 'Sédatif. Contre-indiqué si QT long ou facteur de risque de QT long.',
    schemas: [{ titre: 'Prurit', age: [30, 15 * ANS], poidsMin: 10, poidsMax: 40, parJour: [1, 2, 1], prises: [3, 2], note: 'Le RCP dit « en doses fractionnées », sans donner le nombre de prises.', limite: 'Calcul limité à 10-40 kg.', ref: { cis: '61162294', phrase: 'Chez l\'enfant à partir de 30 mois : 1 mg/kg/jour (soit 0,5 mL/kg/jour) jusqu\'à 2 mg/kg/jour (soit 1 mL/kg/jour) en doses fractionnées.' } }],
    formes: [{ nom: 'Sirop 2 mg/mL', motif: /^atarax 2 mg\/ml/, parMl: 2 }] },

  // Corticoïdes
  { id: 'prednisolone', nom: 'Prednisolone', besoins: ['corticoide', 'asthme'], synonymes: ['prednisolone', 'solupred'], unite: 'mg', attention: 'Contre-indiquée en cas de varicelle ou d\'herpès en évolution. Le RCP ne donne pas de plafond en mg chez l\'enfant.',
    schemas: [
      { titre: 'Crise d\'asthme', pour: ['asthme'], age: [6, TOUJOURS], parJour: [1, 2, 1], prises: [1], maxJour: 40, duree: '3 à 5 jours, selon le Collège de pédiatrie.', source: SP2A_CRISE,
        autres: [{ source: SFP_CRISE, age: [6 * ANS, 13 * ANS], poidsMax: 20, texte: '20 mg par jour, 3 jours.' }, { source: SFP_CRISE, age: [6 * ANS, 13 * ANS], poidsPlus: 20, texte: '40 mg par jour, 3 jours.' },
          { cis: '62002809', parJour: [0.5, 2, 1], prises: [1], texte: 'Sans plafond indiqué chez l\'enfant.' }],
        note: 'Repère simple de la même source : 20 mg par jour jusqu\'à 20 kg, 40 mg au-delà. Chez le nourrisson, le Collège préfère la bétaméthasone.', limite: 'Avant 6 mois, pas de calcul ici : avis spécialisé.' },
      { titre: 'Traitement d\'attaque, fourchette du RCP', age: [1, TOUJOURS], poidsMax: 40, parJour: [0.5, 2, 1], prises: [1, 2], limite: 'Calcul arrêté à 40 kg, faute de plafond dans le RCP.', ref: { cis: '62002809', phrase: 'Traitement d\'attaque : de 0,5 à 2 mg/kg/jour.' } }],
    formes: [{ nom: 'Comprimé orodispersible 5 mg', motif: /^(solupred|prednisolone).* 5 mg, comprime orodispersible/, unite: 'comprimé', contient: 5, pas: 1 }, { nom: 'Comprimé orodispersible 20 mg', motif: /^(solupred|prednisolone).* 20 mg, comprime orodispersible/, unite: 'comprimé', contient: 20, pas: 0.5, poidsPlus: 10 }] },
  { id: 'betamethasone', nom: 'Bétaméthasone, gouttes', besoins: ['corticoide'], synonymes: ['betamethasone', 'celestene'], unite: 'mg', attention: 'Contre-indiquée en cas de varicelle ou d\'herpès en évolution. Le RCP ne donne pas de plafond en mg.',
    schemas: [{ titre: 'Traitement d\'attaque', age: [1, TOUJOURS], poidsMax: 40, parJour: [0.075, 0.3, 0.075], prises: [1, 2], limite: 'Calcul arrêté à 40 kg, faute de plafond dans le RCP.', ref: { cis: '63094301', phrase: 'Traitement d’attaque : 0,075 mg/kg/jour, soit 6 gouttes/kg/jour à 0,3 mg/kg/jour de bétaméthasone, soit 24 gouttes/kg/jour' } }],
    formes: [{ nom: 'Solution 0,05 %, 40 gouttes par mL', motif: /^(celestene|betamethasone).* 0\.05 (%|pour cent), solution buvable/, unite: 'goutte', contient: 0.0125, pas: 1 }] },

  // Asthme
  { id: 'salbutamol', nom: 'Salbutamol, aérosol-doseur 100 µg', besoins: ['asthme'], synonymes: ['salbutamol', 'ventoline', 'airomir'], attention: 'Chambre d\'inhalation : avec masque de 0 à 3 ans, avec embout buccal à 4 et 5 ans. Crise grave : protocole d\'urgence.',
    schemas: [
      { titre: 'Crise d\'asthme', age: [6, 6 * ANS], texte: '2 à 6 bouffées, à répéter toutes les 20 minutes pendant 1 heure, puis réévaluer.', source: CNPU_ASTHME, autres: BOUFFEES, limite: 'Avant 6 mois, avis spécialisé.' },
      { titre: 'Crise d\'asthme', age: [6 * ANS, TOUJOURS], texte: '4 à 10 bouffées, à répéter toutes les 20 minutes pendant 1 heure, puis réévaluer.', source: CNPU_ASTHME, autres: BOUFFEES },
      { titre: 'Gêne légère, dose du RCP', age: [0, TOUJOURS], texte: '1 à 2 bouffées dès les premiers symptômes, à renouveler quelques minutes plus tard si besoin. Au-delà de 8 bouffées par jour : réévaluer.', ref: { cis: '63883282', phrase: 'Chez l’enfant, la posologie est la même que chez l’adulte.' } }],
    formes: [{ motif: /^(ventoline|salbutamol|airomir).* 100 microgrammes\/dose/ }] },
  { id: 'salbutamol-neb', nom: 'Salbutamol, nébulisation', besoins: ['asthme'], synonymes: ['salbutamol', 'ventoline', 'nebulisation'], unite: 'mg', seulement: 'Asthme aigu grave', attention: 'L\'asthme aigu grave relève de l\'hôpital, avec oxygène et corticoïde. Efficacité incertaine avant 18 mois.',
    schemas: [
      { titre: 'Dose fixe du Collège de pédiatrie', age: [6, TOUJOURS], poidsMax: 16, texte: '1 unidose à 2,5 mg, à répéter toutes les 20 minutes pendant 1 heure, puis réévaluer.', source: CNPU_ASTHME,
        autres: [{ source: SP2A_CRISE, poidsPlus: 15, texte: '5 mg dès que le poids dépasse 15 kg.' }] },
      { titre: 'Dose fixe du Collège de pédiatrie', age: [6, TOUJOURS], poidsPlus: 16, texte: '1 unidose à 5 mg, à répéter toutes les 20 minutes pendant 1 heure, puis réévaluer.', source: CNPU_ASTHME },
      ...[[1, 18, 2.5], [18, TOUJOURS, 5]].map(([a, b, maxPrise]) => ({ titre: 'Fourchette du RCP', age: [a, b], parPrise: [0.05, 0.15, 0.15], prises: [4], maxPrise, intervalle: '4 nébulisations par jour au plus en général ; renouvelable après 20 à 30 minutes sous surveillance', ref: { cis: '65376705', phrase: 'Enfants et nourrissons : 50 à 150 µg de salbutamol/kg par nébulisation' } }))],
    formes: [{ nom: 'Unidose 2,5 mg/2,5 mL', motif: /^(ventoline|salbutamol).* 2\.5 mg\/2\.5 ml/, parMl: 1 }, { nom: 'Unidose 5 mg/2,5 mL', motif: /^(ventoline|salbutamol).* 5 mg\/2\.5 ml/, parMl: 2 }] },
  { id: 'fluticasone', nom: 'Fluticasone inhalée, traitement de fond', besoins: ['asthme'], synonymes: ['fluticasone', 'flixotide'], attention: 'Pas pour la crise. Chercher la dose minimale efficace.',
    schemas: [
      { age: [ANS, 4 * ANS], texte: '100 µg, 2 fois par jour.', ref: { cis: '68652265', phrase: 'était atteint avec 100 microgrammes deux fois par jour' } },
      { age: [4 * ANS, 16 * ANS], texte: 'Asthme léger à modéré : 50 à 100 µg, 2 fois par jour. Asthme sévère : 200 µg, 2 fois par jour.', ref: { cis: '68652265', phrase: 'Asthme léger à modéré: 50 à 100 microgrammes deux fois par jour.' } }],
    formes: [{ motif: /^flixotide 50 microgrammes/ }] },
  { id: 'montelukast', nom: 'Montélukast, granulés à 4 mg', besoins: ['asthme'], synonymes: ['montelukast', 'singulair'], attention: 'Traitement additif de fond, à réévaluer après 2 à 4 semaines. Risque de troubles neuropsychiatriques.',
    schemas: [{ age: [6, 6 * ANS], texte: '1 sachet à 4 mg le soir.', ref: { cis: '63708831', phrase: 'Chez l’enfant de 6 mois à 5 ans, la posologie préconisée est de 1 sachet de granulés à 4 mg par jour le soir.' } }],
    formes: [{ motif: /^(montelukast|singulair).* 4 mg, granules/ }] },

  // Parasites
  { id: 'flubendazole', nom: 'Flubendazole', besoins: ['vers'], synonymes: ['flubendazole', 'fluvermal'],
    schemas: [{ titre: 'Oxyurose', age: [ANS, TOUJOURS], texte: '1 cuillère-mesure (100 mg, 5 mL) en prise unique, à renouveler 15 à 20 jours après. Traiter aussi l\'entourage.', limite: 'Avant 1 an, pas de proposition ici : le RCP renvoie à ses mises en garde.', ref: { cis: '68636624', phrase: 'Oxyurose : une cuillère-mesure en prise unique.' } }],
    formes: [{ motif: /^fluvermal/ }] },
  { id: 'albendazole', nom: 'Albendazole', besoins: ['vers'], synonymes: ['albendazole', 'zentel'], attention: 'Contre-indiqué pendant la grossesse.',
    schemas: [
      { titre: 'Oxyurose', age: [ANS, 2 * ANS], texte: '5 mL (200 mg) en prise unique, à répéter 7 jours plus tard.', ref: { cis: '69731801', phrase: 'Enfant de 1 à 2 ans : 200 mg soit 5 ml (la moitié d’un flacon de 10 ml) de suspension buvable à 4%.' } },
      { titre: 'Oxyurose', age: [2 * ANS, TOUJOURS], texte: '10 mL (400 mg) en prise unique, à répéter 7 jours plus tard.', ref: { cis: '69731801', phrase: 'Adulte et enfant de plus de 2 ans : 400 mg soit 1 flacon de 10 ml de suspension buvable à 4%.' } }],
    formes: [{ motif: /^zentel.*suspension/ }] },
  { id: 'pyrantel', nom: 'Pyrantel', besoins: ['vers'], synonymes: ['pyrantel', 'combantrin', 'helmintox'], unite: 'mg',
    schemas: [{ titre: 'Oxyurose, ascaridiose', poidsPlus: 12, poidsMax: 40, parJour: [10, 12, 10], prises: [1], duree: 'Prise unique, à renouveler 2 à 3 semaines après pour l\'oxyurose.', limite: 'Calcul arrêté à 40 kg.', ref: { cis: '61429046', phrase: 'La posologie usuelle est de 10 mg/kg à 12 mg/kg en prise unique chez l\'adulte et chez l\'enfant' } }],
    formes: [{ nom: 'Suspension 125 mg/2,5 mL', motif: /^(combantrin|helmintox).* 125 mg\/2\.5 ml/, parMl: 50 }] },
  { id: 'permethrine', nom: 'Perméthrine, crème à 5 %', besoins: ['gale'], synonymes: ['permethrine', 'topiscab'], attention: 'Laisser agir au moins 8 heures. Traiter aussi l\'entourage.',
    schemas: [[2, ANS, '3,75 g (une noisette)', '3,75 g de crème (correspondant à une quantité de crème équivalente à la taille d’une noisette).'], [ANS, 6 * ANS, '7,5 g (deux noisettes)', '7,5 g de crème (correspondant à une quantité de crème équivalente à la taille de deux noisettes).'],
      [6 * ANS, 12 * ANS, '15 g (½ tube)', '15 g de crème (correspondant à ½ tube de 30 g).'], [12 * ANS, TOUJOURS, '30 g (1 tube)', '30 g de crème (correspondant à 1 tube de 30 g).']]
      .map(([a, b, q, phrase]) => ({ age: [a, b], texte: `${q} par application, à renouveler une semaine plus tard.`, ref: { cis: '61712553', phrase } })),
    formes: [{ motif: /^topiscab/ }] },
  { id: 'ivermectine', nom: 'Ivermectine, comprimés à 3 mg', besoins: ['gale'], synonymes: ['ivermectine', 'stromectol'], attention: 'Prise unique, à jeun (2 heures avant et après). Avant 6 ans : écraser les comprimés.',
    schemas: [[15, 24.9, 1], [25, 35.9, 2], [36, 50.9, 3], [51, 65.9, 4], [66, 79.9, 5], [80, undefined, 6]].map(([poidsMin, poidsMax, n]) => ({ poidsMin, poidsMax, texte: `${n} comprimé${n > 1 ? 's' : ''} à 3 mg en prise unique.`, note: 'Nombre de comprimés du tableau du RCP pour 200 µg/kg.', ref: { cis: '61350360', phrase: 'La posologie recommandée est de 200 µg d’ivermectine par kilogramme de poids corporel en prise unique par voie orale.' } })),
    formes: [{ motif: /^(ivermectine|stromectol).* 3 mg, comprime/ }] },

  // Infections de la bouche et virus
  { id: 'nystatine', nom: 'Nystatine, suspension', besoins: ['muguet'], synonymes: ['nystatine', 'mycostatine'], attention: 'Poursuivre au moins 48 heures après la guérison.',
    schemas: [
      { age: [1, 2 * ANS], texte: '1 à 2 mL, 4 fois par jour (possible en badigeonnage).', ref: { cis: '62250594', phrase: 'Nourrisson : 1 à 2 ml (soit 100 000 à 200 000 UI) 4 fois par jour.' } },
      { age: [2 * ANS, TOUJOURS], texte: '1 à 6 mL, 4 fois par jour (possible en badigeonnage).', ref: { cis: '62250594', phrase: 'Enfant et Adulte : 1 à 6 ml (soit 100 000 à 600 000 UI) 4 fois par jour.' } }],
    formes: [{ motif: /^mycostatine.*suspension/ }] },
  { id: 'miconazole', nom: 'Miconazole, gel buccal', besoins: ['muguet'], synonymes: ['miconazole', 'daktarin'], attention: 'Risque de suffocation : petites portions, jamais au fond de la gorge. Contre-indiqué avant 4 mois ou si la déglutition est immature.',
    schemas: [
      { age: [4, 2 * ANS], texte: '1,25 mL, 4 fois par jour après les repas.', duree: '7 à 15 jours.', ref: { cis: '69184289', phrase: 'Nourrissons âgés de 4 à 24 mois : 1,25 mL appliqués 4 fois par jour après les repas.' } },
      { age: [2 * ANS, TOUJOURS], texte: '2,5 mL, 4 fois par jour après les repas.', duree: '7 à 15 jours.', ref: { cis: '69184289', phrase: 'Adultes et enfants âgés de 2 ans et plus : 2,5 mL appliqués 4 fois par jour après les repas.' } }],
    formes: [{ motif: /^daktarin 2 %, gel buccal/ }] },
  { id: 'aciclovir', nom: 'Aciclovir, suspension', besoins: ['herpes'], synonymes: ['aciclovir', 'zovirax'], attention: 'Herpès du nouveau-né ou forme sévère : hôpital. Bien hydrater.',
    schemas: [
      { titre: 'Herpès de la peau ou des muqueuses', age: [1, 2 * ANS], texte: '100 mg (2,5 mL à 200 mg/5 mL), 5 fois par jour.', duree: '5 jours.', autres: GINGIVO, ref: { cis: '68750987', phrase: '100 mg 5 fois par jour pendant 5 jours' } },
      { titre: 'Herpès de la peau ou des muqueuses', age: [2 * ANS, TOUJOURS], texte: '200 mg (5 mL à 200 mg/5 mL), 5 fois par jour.', duree: '5 jours.', autres: GINGIVO, ref: { cis: '68750987', phrase: '200 mg 5 fois par jour pendant 5 jours' } },
      { titre: 'Varicelle, quand un traitement est indiqué', age: [2 * ANS, 6 * ANS], texte: '400 mg (10 mL à 200 mg/5 mL), 4 fois par jour.', duree: '5 jours.', autres: VARICELLE, ref: { cis: '68750987', phrase: '2 à 6 ans : 400 mg 4 fois par jour pendant 5 jours' } },
      { titre: 'Varicelle, quand un traitement est indiqué', age: [6 * ANS, TOUJOURS], texte: '800 mg (20 mL à 200 mg/5 mL, ou 10 mL à 800 mg/10 mL), 4 fois par jour.', duree: '5 jours.', autres: VARICELLE, ref: { cis: '68750987', phrase: '6 ans et plus : 800 mg 4 fois par jour pendant 5 jours' } }],
    formes: [{ motif: /^zovirax.*suspension/ }] },
  { id: 'oseltamivir', nom: 'Oseltamivir', besoins: ['grippe'], synonymes: ['oseltamivir', 'tamiflu', 'ebilfumin'], unite: 'mg', attention: 'À adapter si insuffisance rénale.',
    schemas: [
      { age: [1, ANS], poidsMin: 3, poidsMax: 10, parPrise: [3, 3, 3], prises: [2], maxPrise: 30, duree: '5 jours.', limite: 'Avant 1 mois, pas de calcul ici : avis spécialisé.', ref: { cis: '64086275', phrase: 'chez les nourrissons âgés de moins d’un an : 3 mg/kg deux fois par jour' } },
      ...[[10, undefined, 15, 30, '5'], [undefined, 15, 23, 45, '7,5'], [undefined, 23, 40, 60, '10'], [undefined, 40, undefined, 75, '12,5']].map(([poidsMin, poidsPlus, poidsMax, mg, ml]) => ({ age: [ANS, TOUJOURS], poidsMin, poidsPlus, poidsMax, texte: `${mg} mg (${ml} mL à 6 mg/mL), 2 fois par jour.`, duree: '5 jours.',
        ref: { cis: '64086275', phrase: `${mg} mg deux fois par jour` } }))],
    formes: [{ nom: 'Suspension 6 mg/mL', motif: /^(tamiflu 6 mg\/ml|(ebilfumin|tamiflu|oseltamivir) .*(30|45) mg)/, parMl: 6 }] },

  { id: 'fer', nom: 'Fer, sirop à 6,8 mg/mL', besoins: ['fer'], synonymes: ['ferrostrane', 'fer'], unite: 'mg de fer', court: 'mg', attention: 'Contre-indiqué en cas de surcharge en fer. À fractionner si mauvaise tolérance digestive.',
    schemas: [{ titre: 'Traitement curatif', age: [1, TOUJOURS], poidsMax: 29.9, parJour: [3, 3, 3], prises: [1, 2, 3], duree: '3 à 6 mois.', ref: { cis: '68994621', phrase: '3 mg de fer métal par kg et par jour' } },
      { titre: 'Traitement curatif', poidsMin: 30, texte: '80 à 120 mg de fer par jour, soit 12 à 18 mL.', duree: '3 à 6 mois.', ref: { cis: '68994621', phrase: '80 à 120 mg de fer métal par jour, soit 12 à 18 mL par jour.' } }],
    formes: [{ nom: 'Sirop 6,8 mg/mL', motif: /^ferrostrane/, parMl: 6.8 }] },
  { id: 'oxomemazine', nom: 'Oxomémazine, sirop à 0,33 mg/mL', besoins: ['toux'], synonymes: ['oxomemazine', 'toplexil'], attention: 'Sédatif. Contre-indiqué avant 2 ans. Toux sèche gênante seulement.',
    schemas: [
      { age: [2 * ANS, TOUJOURS], poidsMin: 13, poidsMax: 19.9, texte: '5 mL par prise, 2 à 3 fois par jour, à 4 heures d\'intervalle au moins.', ref: { cis: '66974004', phrase: 'Enfant de 13 à 20 kg (soit 2 à 6 ans) : 5 ml par prise, 2 à 3 fois par jour' } },
      { age: [2 * ANS, TOUJOURS], poidsMin: 20, poidsMax: 29.9, texte: '10 mL par prise, 2 à 3 fois par jour, à 4 heures d\'intervalle au moins.', ref: { cis: '66974004', phrase: 'Enfant de 20 à 30 kg (soit 6 à 10 ans) : 10 ml par prise, 2 à 3 fois par jour' } },
      { age: [2 * ANS, TOUJOURS], poidsMin: 30, poidsMax: 40, texte: '10 mL par prise, 3 à 4 fois par jour, à 4 heures d\'intervalle au moins.', ref: { cis: '66974004', phrase: 'Enfant de 30 à 40 kg (soit 10 à 12 ans) : 10 ml par prise, 3 à 4 fois par jour' } },
      { age: [2 * ANS, TOUJOURS], poidsPlus: 40, texte: '10 mL par prise, 4 fois par jour, à 4 heures d\'intervalle au moins.', ref: { cis: '66974004', phrase: 'Enfant de plus de 40 kg (soit 12 ans) : 10 ml par prise, 4 fois par jour.' } }],
    formes: [{ motif: /^(oxomemazine|toplexil|humex toux seche oxomemazine)/ }] },
];
