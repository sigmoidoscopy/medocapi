// Situations courantes dont les médicaments sont regroupés par choix pratique (tympan ouvert ou fermé, crise ou fond…).
// Une liste tenue à la main ne dit que comment trier : les spécialités viennent des données du jour.
//
// mots : la rubrique 4.1 du RCP doit contenir tous les mots d'une de ces expressions ; sauf : et aucun de ceux-ci.
// Un groupe retient un médicament selon :
//   atc      débuts de code ATC (sansAtc : à écarter)
//   dci      substances exactes de la spécialité, par le début de leur nom
//   parmi    au moins une de ces substances
//   voies    voie d'administration (sansVoies : à écarter)
//   texte    motif à trouver dans la rubrique 4.1, sans accents ni ponctuation
//   hors41   vrai si le choix vient d'une recommandation : la rubrique 4.1 n'a pas à citer la situation

const SYNTHESE = 'https://www.has-sante.fr/jcms/p_3537539/fr/choix-et-durees-d-antibiotherapie-preconisees-dans-les-infections-bacteriennes-courantes-synthese';
const has = (fiche, nom, lien) => [
  { nom: `HAS, fiche « ${nom} » (posologies et allergies)`, lien: `https://www.has-sante.fr/jcms/${fiche}/fr/${lien}` },
  { nom: 'HAS, synthèse des antibiothérapies, août 2024', lien: SYNTHESE },
];
const RCP = [{ nom: 'Tri d\'après la rubrique 4.1 et la classe de chaque RCP' }];

const oral = (...dci) => ({ dci, voies: ['orale'], hors41: true });
const AMOX = oral('amoxicilline');
const AMOX_CLAV = oral('amoxicilline', 'acide clavulanique');
const CLINDA_PRISTINA = [oral('clindamycine'), oral('pristinamycine')];

export const SITUATIONS = [
  {
    id: 'otite-externe', nom: 'Otite externe', synonymes: ['otite du baigneur', 'gouttes auriculaires', 'gouttes oreille', 'otorrhée', 'tympan ouvert', 'tympan fermé', 'tympan perforé', 'aérateur transtympanique', 'yoyo'],
    mots: ['otite externe', 'otorrhee', 'otite tympan'],
    sources: [{ nom: 'Rubrique 4.1 et 4.3 des RCP' }, { nom: 'HAS, réévaluation des gouttes auriculaires, 2018', lien: 'https://www.has-sante.fr/upload/docs/application/pdf/2018-07/gouttes_auriculaires_synthese.pdf' }],
    groupes: [
      { titre: 'Tympan fermé, vérifié', note: 'Aminosides (néomycine, framycétine) : contre-indiqués si le tympan est perforé ou si on ne le voit pas, risque ototoxique.',
        filtres: [{ atc: ['S02'], texte: /otites? externes?.*tympan ferme/ }] },
      { titre: 'Tympan ouvert, ou doute sur le tympan', note: 'Quinolone, sans aminoside. La HAS la réserve au tympan ouvert ou à l\'antécédent de perforation : seconde intention si le tympan est fermé.',
        filtres: [{ dci: ['ciprofloxacine', 'dexamethasone'], voies: ['auriculaire'] }] },
      { titre: 'Otorrhée à tympan ouvert : aérateur, évidement, otite chronique', note: 'Leur RCP précise qu\'aucune étude n\'a été menée dans l\'otite externe.',
        filtres: [{ atc: ['S02'], parmi: ['ofloxacine', 'rifamycine'], texte: /tympan ouvert/ }] },
      { titre: 'Otite externe mycosique ou mixte', note: 'Contre-indiqué si perforation tympanique sèche.',
        filtres: [{ atc: ['S02'], texte: /mycosique/ }] },
    ],
  },
  {
    id: 'otite-moyenne', nom: 'Otite moyenne aiguë', synonymes: ['OMA', 'otite moyenne aiguë purulente', 'otite congestive', 'otalgie', 'otite de l\'enfant'],
    mots: ['otite moyenne'],
    sources: has('c_2722749', 'Otite moyenne aiguë purulente de l\'enfant', 'choix-et-durees-d-antibiotherapies-otite-moyenne-aigue-purulente-de-l-enfant'),
    note: 'Avant 3 mois : avis spécialisé. Otite congestive ou séromuqueuse : pas d\'antibiotique.',
    groupes: [
      { titre: 'Purulente, 1re intention', note: 'Adulte : 5 jours. De 3 mois à 2 ans : 10 jours. Après 2 ans : 5 jours si symptômes importants (10 si otorrhée ou récidive) ; sinon réévaluer à 48-72 h sans antibiotique.', filtres: [AMOX] },
      { titre: 'Douleur, otite congestive à tympan fermé', note: 'Gouttes contre-indiquées si le tympan est perforé.', filtres: [{ atc: ['S02'], texte: /otite moyenne aigue congestive/ }] },
    ],
  },
  {
    id: 'angine', nom: 'Angine', synonymes: ['angine à streptocoque', 'pharyngite', 'TROD angine', 'amygdalite'],
    mots: ['angine'], sauf: ['poitrine', 'angor', 'coronarien', 'instable', 'angineux', 'vincent'],
    sources: has('p_3529230', 'Angine aiguë de l\'adulte', 'choix-et-durees-d-antibiotherapies-angine-aigue-de-l-adulte'),
    note: 'Pas d\'antibiotique sans test rapide positif. Adulte : test si score de Mac Isaac ≥ 2. Enfant : pas d\'antibiotique avant 3 ans.',
    groupes: [{ titre: 'Test rapide positif, 1re intention', note: '6 jours.', filtres: [AMOX] }],
  },
  {
    id: 'sinusite', nom: 'Sinusite aiguë', synonymes: ['sinusite maxillaire', 'sinusite frontale', 'sinusite dentaire'],
    mots: ['sinusite'],
    sources: has('c_2722806', 'Sinusite de l\'adulte', 'choix-et-durees-d-antibiotherapies-sinusite-de-l-adulte'),
    note: 'Durées de l\'adulte. Enfant : 10 jours pour l\'amoxicilline dans la sinusite maxillaire.',
    groupes: [
      { titre: 'Maxillaire purulente, 1re intention', note: '7 jours.', filtres: [AMOX] },
      { titre: 'Origine dentaire, frontale, ethmoïdale, sphénoïdale, ou échec', note: '7 jours.', filtres: [AMOX_CLAV] },
      { titre: 'Allergie aux pénicillines, céphalosporines possibles', note: '5 jours.', filtres: [oral('cefpodoxime'), oral('cefuroxime')] },
      { titre: 'Contre-indication à toutes les bêta-lactamines', note: 'Maxillaire : pristinamycine, 4 jours. Frontale, ethmoïdale ou sphénoïdale : lévofloxacine ou moxifloxacine, 5 jours.',
        filtres: [oral('pristinamycine'), oral('levofloxacine'), oral('moxifloxacine')] },
    ],
  },
  {
    id: 'cystite', nom: 'Cystite de la femme', synonymes: ['infection urinaire', 'IU', 'brûlures mictionnelles', 'cystite simple', 'cystite grossesse'],
    mots: ['cystite', 'infection urinaire'], sauf: ['interstitielle', 'pyelonephrite'],
    sources: has('c_2722827', 'Cystite aiguë de la femme', 'choix-et-durees-d-antibiotherapies-cystite-aigue-simple-a-risque-de-complication-ou-recidivante-de-la-femme'),
    groupes: [
      { titre: 'Cystite simple, 1re intention', note: 'Prise unique.', filtres: [oral('fosfomycine')] },
      { titre: 'À risque de complication, avant l\'antibiogramme', note: '7 jours. Contre-indiquée si DFG < 45 mL/min ou en traitements répétés. Adapter ensuite à l\'antibiogramme.', filtres: [oral('nitrofurantoine')] },
      { titre: 'À risque de complication, germe sensible', note: '7 jours.', filtres: [AMOX] },
      { titre: 'Enceinte, cystite avant l\'antibiogramme', note: 'Prise unique. Colonisation urinaire : attendre l\'antibiogramme, amoxicilline 7 jours si germe sensible.', filtres: [oral('fosfomycine')] },
    ],
  },
  {
    id: 'pyelonephrite', nom: 'Pyélonéphrite de la femme', synonymes: ['PNA', 'pyélo', 'infection urinaire fébrile'],
    mots: ['pyelonephrite'],
    sources: has('c_2722914', 'Pyélonéphrite aiguë de la femme', 'choix-et-durees-d-antibiotherapies-pyelonephrite-aigue-de-la-femme'),
    note: 'Sans signe de gravité. 10 jours au total.',
    groupes: [
      { titre: 'Avant l\'antibiogramme', note: 'Seulement sans quinolone dans les 6 derniers mois.', filtres: [oral('ciprofloxacine'), oral('levofloxacine')] },
      { titre: 'Relais, germe sensible', note: 'À préférer dès que l\'antibiogramme le permet.', filtres: [AMOX] },
    ],
  },
  {
    id: 'pneumonie', nom: 'Pneumonie aiguë communautaire', synonymes: ['PAC', 'pneumopathie', 'infection pulmonaire'],
    mots: ['pneumonie', 'pneumopathie'], sauf: ['nosocomiale', 'jirovecii', 'carinii', 'interstitielle', 'vaccin', 'immunisation'],
    sources: has('p_3575597', 'Pneumonie de l\'adulte en ambulatoire', 'choix-et-durees-d-antibiotherapies-pneumonie-aigue-communautaire-de-l-adulte-en-ambulatoire'),
    note: 'Adulte sans signe de gravité : 7 jours au plus, arrêt possible à 3 ou 5 jours selon la stabilité clinique.',
    groupes: [
      { titre: 'Pneumocoque suspecté, sans comorbidité', note: 'Aussi chez l\'enfant : 5 jours.', filtres: [AMOX] },
      { titre: 'Comorbidités, antibiotique ou hospitalisation récents', filtres: [AMOX_CLAV] },
      { titre: 'Germe atypique suspecté, ou échec à 72 h', filtres: [oral('clarithromycine')] },
    ],
  },
  {
    id: 'bpco-exacerbation', nom: 'Exacerbation de BPCO', synonymes: ['EABPCO', 'surinfection de BPCO', 'exacerbation de bronchite chronique'],
    mots: ['exacerbation bronchite chronique', 'exacerbation bpco', 'exacerbation bronchopneumopathie'],
    sources: has('p_3528903', 'Exacerbations aiguës de BPCO', 'choix-et-durees-d-antibiotherapie-dans-les-exacerbations-aigues-de-bronchopneumopathie-chronique-obstructive-eabpco'),
    note: 'Quand un antibiotique est indiqué (critères dans la fiche HAS).',
    groupes: [
      { titre: 'Sans facteur de risque d\'échec', note: '5 jours.', filtres: [AMOX] },
      { titre: 'Avec facteur de risque d\'échec ou de complication', note: '5 jours.', filtres: [AMOX_CLAV] },
    ],
  },
  {
    id: 'coqueluche', nom: 'Coqueluche', synonymes: [], mots: ['coqueluche'],
    sources: has('p_3525542', 'Coqueluche', 'choix-et-durees-d-antibiotherapies-coqueluche-chez-le-nourrisson-l-enfant-et-l-adulte'),
    note: 'Nourrisson de moins de 3 mois : hospitalisation.',
    groupes: [
      { titre: 'Traitement, l\'un ou l\'autre', note: 'Clarithromycine : 7 jours. Azithromycine : 3 jours.', filtres: [oral('clarithromycine'), oral('azithromycine')] },
      { titre: 'Vaccins', filtres: [{ atc: ['J07'] }] },
    ],
  },
  {
    id: 'impetigo', nom: 'Impétigo', synonymes: [], mots: ['impetigo'],
    sources: has('p_3282449', 'Impétigo de l\'adulte et de l\'enfant', 'choix-et-durees-d-antibiotherapies-prise-en-charge-de-l-impetigo-de-l-adulte-et-de-l-enfant'),
    groupes: [
      { titre: 'Localisé ou peu étendu', note: 'Local seul, 5 jours, sans antibiotique général.', filtres: [{ dci: ['mupirocine'], voies: ['cutanee'], hors41: true }] },
      { titre: 'Forme grave, adulte', note: '7 jours, sans traitement local associé.', filtres: [oral('pristinamycine')] },
      { titre: 'Forme grave, enfant', note: '7 jours, sans traitement local associé.', filtres: [AMOX_CLAV] },
    ],
  },
  {
    id: 'erysipele', nom: 'Érysipèle, dermohypodermite', synonymes: ['DHBNN', 'cellulite infectieuse', 'morsure', 'infection cutanée', 'dermohypodermite bactérienne'],
    mots: ['erysipele', 'dermohypodermite'],
    sources: has('p_3282443', 'Dermohypodermites de l\'adulte', 'choix-et-durees-d-antibiotherapies-prise-en-charge-des-dermohypodermites-bacteriennes-non-necrosantes-dhbnn-chez-l-adulte'),
    note: 'Forme non nécrosante et non compliquée.',
    groupes: [
      { titre: 'Adulte, 1re intention', note: '7 jours.', filtres: [AMOX] },
      { titre: 'Morsure animale, ou enfant', note: '7 jours.', filtres: [AMOX_CLAV] },
      { titre: 'Adulte allergique à la pénicilline', note: '7 jours.', filtres: CLINDA_PRISTINA },
    ],
  },
  {
    id: 'furoncle', nom: 'Furoncle, abcès cutané', synonymes: ['furonculose', 'anthrax', 'abcès cutané'], mots: ['furoncle', 'furonculose', 'abces cutane'],
    sources: has('p_3278809', 'Furoncles', 'choix-et-durees-d-antibiotherapies-prise-en-charge-des-furoncles-chez-l-adulte-et-chez-l-enfant'),
    note: 'Furoncle isolé non compliqué : pas d\'antibiotique, ni local ni général. Abcès : incision et drainage.',
    groupes: [
      { titre: 'Furoncle compliqué ou abcès, adulte', note: '5 jours. Poussée de furonculose : 7 jours.', filtres: CLINDA_PRISTINA },
      { titre: 'Furoncle compliqué, enfant', note: '5 jours.', filtres: [AMOX_CLAV] },
      { titre: 'Furonculose, décolonisation nasale', note: '7 jours.', filtres: [{ dci: ['mupirocine'], voies: ['nasale'], hors41: true }] },
    ],
  },
  {
    id: 'helicobacter', nom: 'Helicobacter pylori', synonymes: ['HP', 'éradication Helicobacter', 'ulcère à Helicobacter'], mots: ['helicobacter pylori'],
    sources: has('p_3282793', 'Helicobacter pylori, traitement probabiliste', 'choix-et-durees-d-antibiotherapies-traitement-probabiliste-de-l-infection-par-helicobacter-pylori-chez-l-adulte'),
    note: 'Si la sensibilité est connue, suivre la fiche HAS du traitement guidé (10 jours).',
    groupes: [
      { titre: 'Sans antibiogramme : ces trois antibiotiques ensemble, plus un IPP', note: '14 jours.', filtres: [AMOX, oral('clarithromycine'), oral('metronidazole')] },
      { titre: 'Allergie à l\'amoxicilline ou macrolide déjà pris : avec de l\'oméprazole', note: '10 jours.', filtres: [{ parmi: ['bismuth'], voies: ['orale'] }] },
      { titre: 'IPP dont le RCP cite Helicobacter', filtres: [{ atc: ['A02BC'], voies: ['orale'] }] },
    ],
  },
  {
    id: 'uretrite', nom: 'Urétrite, cervicite', synonymes: ['IST', 'gonocoque', 'chlamydia', 'blennorragie', 'gonorrhée'], mots: ['uretrite', 'cervicite', 'gonococcie', 'gonococcique', 'chlamydia trachomatis'],
    sources: has('c_2038472', 'Urétrites et cervicites non compliquées', 'choix-et-durees-d-antibiotherapies-uretrites-et-cervicites-non-compliquees'),
    note: 'Formes non compliquées. Les deux traitements vont ensemble.',
    groupes: [
      { titre: 'Contre le gonocoque', note: 'Une seule injection.', filtres: [{ dci: ['ceftriaxone'], voies: ['intramusculaire'], hors41: true }] },
      { titre: 'Contre Chlamydia', note: '7 jours.', filtres: [oral('doxycycline')] },
    ],
  },
  {
    id: 'diverticulite', nom: 'Diverticulite sigmoïdienne', synonymes: ['sigmoïdite'], mots: ['diverticulite', 'sigmoidite'],
    sources: has('p_3282886', 'Diverticulite aiguë sigmoïdienne non compliquée', 'choix-et-durees-d-antibiotherapies-diverticulite-aigue-sigmoidienne-non-compliquee'),
    note: 'Forme non compliquée, sans signe de gravité : traitement symptomatique, sans antibiotique.',
    groupes: [{ titre: 'Échec du traitement symptomatique', note: '7 jours. Allergie : voir la fiche HAS.', filtres: [AMOX_CLAV] }],
  },
  {
    id: 'conjonctivite', nom: 'Conjonctivite', synonymes: ['œil rouge', 'collyre', 'conjonctivite allergique', 'conjonctivite bactérienne'],
    mots: ['conjonctivite', 'conjonctivale', 'rhinoconjonctivite'], sources: RCP,
    groupes: [
      { titre: 'Bactérienne : antiseptiques', filtres: [{ atc: ['S01A'], parmi: ['hexamidine', 'picloxydine', 'cetylpyridinium', 'borax', 'acide borique'] }] },
      { titre: 'Bactérienne : antibiotiques hors quinolones', filtres: [{ atc: ['S01A'], sansAtc: ['S01AE', 'S01AX', 'S01AD'] }, { parmi: ['rifamycine'], voies: ['ophtalmique'] }] },
      { titre: 'Bactérienne sévère : quinolones', filtres: [{ atc: ['S01A'], parmi: ['ciprofloxacine', 'ofloxacine', 'norfloxacine', 'levofloxacine', 'moxifloxacine'] }] },
      { titre: 'Allergique : collyres antihistaminiques', filtres: [{ atc: ['S01G'], parmi: ['azelastine', 'epinastine', 'ketotifene', 'levocabastine', 'olopatadine', 'emedastine'] }] },
      { titre: 'Allergique : autres collyres (cromones, NAAGA)', filtres: [{ voies: ['ophtalmique'], parmi: ['cromoglicate', 'cromoglicique', 'acide n acetyl', 'nedocromil', 'lodoxamide'] }] },
      { titre: 'Allergique : antihistaminiques par la bouche', filtres: [{ atc: ['R06'] }] },
    ],
  },
  {
    id: 'rhinite-allergique', nom: 'Rhinite allergique', synonymes: ['rhume des foins', 'allergie aux pollens', 'allergie saisonnière', 'rhinite saisonnière'],
    mots: ['rhinite allergique', 'rhinite saisonniere', 'rhume foins', 'rhinoconjonctivite', 'rhino conjonctivite'], sources: RCP,
    groupes: [
      { titre: 'Corticoïdes par le nez', filtres: [{ atc: ['R01AD'], voies: ['nasale'], sansParmi: ['azelastine', 'olopatadine'] }] },
      { titre: 'Corticoïde et antihistaminique associés, par le nez', filtres: [{ atc: ['R01AD'], voies: ['nasale'], parmi: ['azelastine', 'olopatadine'] }] },
      { titre: 'Antihistaminique ou cromone par le nez', filtres: [{ atc: ['R01AC', 'S01G'], voies: ['nasale'] }] },
      { titre: 'Antihistaminiques de 2e génération, moins sédatifs', filtres: [{ atc: ['R06'], voies: ['orale'], parmi: ['cetirizine', 'levocetirizine', 'loratadine', 'desloratadine', 'fexofenadine', 'bilastine', 'ebastine', 'rupatadine', 'mizolastine'] }] },
      { titre: 'Antihistaminiques sédatifs ou anticholinergiques', filtres: [{ atc: ['R06'], voies: ['orale'], sansParmi: ['cetirizine', 'levocetirizine', 'loratadine', 'desloratadine', 'fexofenadine', 'bilastine', 'ebastine', 'rupatadine', 'mizolastine'] }] },
      { titre: 'Désensibilisation', filtres: [{ atc: ['V01'] }] },
    ],
  },
  {
    id: 'mycose-vaginale', nom: 'Mycose vaginale', synonymes: ['candidose vulvovaginale', 'vaginite à Candida', 'ovule'],
    mots: ['candidose vaginale', 'candidose vulvo', 'mycose vulvo', 'mycose vaginale', 'vulvo vaginite candida', 'vulvovaginite candida', 'infection vaginale candida'], sources: RCP,
    groupes: [
      { titre: 'Voie vaginale', filtres: [{ voies: ['vaginale'] }] },
      { titre: 'Voie orale', filtres: [{ atc: ['J02'], voies: ['orale'] }] },
    ],
  },
  {
    id: 'migraine', nom: 'Migraine', synonymes: ['crise de migraine', 'céphalée migraineuse', 'triptan'], mots: ['migraine'], sources: RCP,
    groupes: [
      { titre: 'Crise : AINS et aspirine', filtres: [{ atc: ['M01A', 'N02BA'] }, { atc: ['N02B'], parmi: ['ibuprofene', 'ketoprofene'] }] },
      { titre: 'Crise : triptans', filtres: [{ atc: ['N02CC'] }] },
      { titre: 'Crise : dérivés de l\'ergot de seigle', filtres: [{ atc: ['N02CA'] }] },
      { titre: 'Traitement de fond', filtres: [{ atc: ['C07', 'N03', 'N06A', 'N07', 'N02C', 'C08', 'C09', 'M03AX'], texte: /traitement de fond|prophyla|prevent/ }] },
      { titre: 'Nausées de la crise', filtres: [{ atc: ['A03F', 'A04'] }] },
    ],
  },
  {
    id: 'constipation', nom: 'Constipation', synonymes: ['laxatif', 'laxatifs'], mots: ['constipation'], sources: RCP,
    groupes: [
      { titre: 'Osmotiques', filtres: [{ atc: ['A06AD'], voies: ['orale'] }] },
      { titre: 'De lest', filtres: [{ atc: ['A06AC'] }] },
      { titre: 'Lubrifiants', filtres: [{ atc: ['A06AA'], voies: ['orale'] }] },
      { titre: 'Stimulants, usage court', filtres: [{ atc: ['A06AB'], voies: ['orale'] }] },
      { titre: 'Par voie rectale', filtres: [{ atc: ['A06'], voies: ['rectale'], sansVoies: ['orale'] }] },
      { titre: 'Constipation due aux opioïdes', filtres: [{ atc: ['A06AH'] }] },
    ],
  },
  {
    id: 'reflux', nom: 'Reflux gastro-œsophagien', synonymes: ['RGO', 'pyrosis', 'brûlures d\'estomac', 'œsophagite'], mots: ['reflux gastro', 'oesophagite reflux'], sources: RCP,
    groupes: [
      { titre: 'Inhibiteurs de la pompe à protons', filtres: [{ atc: ['A02BC'], voies: ['orale'] }] },
      { titre: 'Antihistaminiques H2', filtres: [{ atc: ['A02BA'], voies: ['orale'] }] },
      { titre: 'Alginates, antiacides et pansements', filtres: [{ atc: ['A02A', 'A02BX', 'A02E', 'A02X'] }, { parmi: ['alginate', 'alginique'] }] },
    ],
  },
  {
    id: 'gale', nom: 'Gale', synonymes: ['scabiose', 'sarcoptes'], mots: ['gale', 'scabiose'], sources: RCP,
    groupes: [
      { titre: 'Local', filtres: [{ voies: ['cutanee'], atc: ['P03'] }] },
      { titre: 'Par voie orale', filtres: [{ voies: ['orale'], atc: ['P02'] }] },
    ],
  },
  {
    id: 'hta', nom: 'Hypertension artérielle', synonymes: ['HTA', 'antihypertenseur'], mots: ['hypertension arterielle', 'hypertension essentielle'], sauf: ['pulmonaire'], sources: RCP,
    groupes: [
      { titre: 'Inhibiteurs de l\'enzyme de conversion (IEC)', filtres: [{ atc: ['C09A'] }] },
      { titre: 'Sartans (ARA II)', filtres: [{ atc: ['C09C'] }] },
      { titre: 'Inhibiteurs calciques', filtres: [{ atc: ['C08'], voies: ['orale'] }] },
      { titre: 'Diurétiques thiazidiques et apparentés', filtres: [{ atc: ['C03A', 'C03B'] }] },
      { titre: 'Bêtabloquants', filtres: [{ atc: ['C07A'], voies: ['orale'] }] },
      { titre: 'Associations fixes', filtres: [{ atc: ['C09B', 'C09D', 'C07B', 'C07C', 'C07F', 'C10BX', 'C03E'] }] },
    ],
  },
];

/** Abréviations et mots courants, traduits dans les termes des RCP. */
export const TERMES = {
  ic: 'insuffisance cardiaque', dt2: 'diabete type 2', fa: 'fibrillation atriale', tvp: 'thrombose veineuse profonde', ep: 'embolie pulmonaire',
  bpco: 'bronchopneumopathie chronique', hbp: 'hypertrophie benigne prostate', 'adenome prostate': 'hypertrophie benigne prostate', tdah: 'deficit attention', toc: 'obsessionnels compulsifs', tag: 'anxiete generalisee',
  sep: 'sclerose plaques', pr: 'polyarthrite rhumatoide', rch: 'rectocolite', sii: 'intestin irritable', aomi: 'arteriopathie obliterante', cholesterol: 'hypercholesterolemie',
  'mal des transports': 'mal transports', pilule: 'contraception', contraceptif: 'contraception', 'arret du tabac': 'sevrage tabagique', tabac: 'sevrage tabagique', oxyure: 'oxyurose', oxyures: 'oxyurose',
};
