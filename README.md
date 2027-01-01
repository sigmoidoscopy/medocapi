# Medocapi, recherche de médicaments

Site web pour chercher un médicament (nom, substance active, indication, code CIP ou CIS) et consulter
les spécialités en rupture, en tension, arrêtées ou remises à disposition.
Il s'ouvre dans un navigateur, sans installation ni compte.

## D'où viennent les données

- Médicaments : export de l'[API Médicaments FR](https://medicaments-api.giygas.dev/).
- Ruptures : fichier `CIS_CIP_Dispo_Spec.txt` de la
  [Base de données publique des médicaments](https://base-donnees-publique.medicaments.gouv.fr/telechargement),
  car l'API ne fournit pas les ruptures.

`npm run data` télécharge les deux sources et crée `site/data/medicaments.json`. Le site cherche
dans ce fichier : la recherche est immédiate et ne consomme pas le quota de l'API, qui est
compté par adresse IP et serait donc partagé par tous les postes de la maison de santé.
Si une source est indisponible, la publication échoue et la version en ligne reste en place.
Une alerte s'affiche sur le site quand les données ont plus de trois jours.
- RCP : pages de la Base de données publique des médicaments, pour les spécialités commercialisées
  ou signalées par l'ANSM. Les médicaments à autorisation européenne renvoient vers le PDF de l'EMA.

`npm run rcp` télécharge les RCP dans `site/rcp/`. La première exécution dure environ une demi-heure ;
les suivantes prennent les nouveautés et rafraîchissent les 1500 plus anciens, soit un tour
complet en cinq jours environ. Les symboles de la police Word « Symbol » (≥, ≤, µ…) sont
convertis à l'affichage, voir `site/rcp.js`.

## Fiche d'un médicament

La posologie (rubrique 4.2 du RCP) vient en premier, après une éventuelle rupture ; contre-indications, RCP complet, prix et génériques sont repliés dessous.
Pour un RCP européen, elle vient du texte du PDF de l'EMA. L'affichage est dans `site/vue-rcp.js`.

## Recherche par indication

La recherche principale accepte aussi une indication (« otite externe », « zona », « HTA »…). `npm run indications` rassemble la rubrique 4.1
et la classe (code ATC) de tous les RCP téléchargés dans `site/data/indications.json`. Les résultats par nom et par indication sont dans
deux vues séparées ; la vue ouverte d'abord est « Par nom » si la recherche commence un nom de médicament ou de substance, sinon « Par indication ». Il y a deux niveaux de réponse :

- **Situations préparées** (`site/situations.js`) : une vingtaine de situations courantes, où les médicaments sont rangés par choix pratique, par exemple
  tympan fermé ou ouvert pour l'otite externe. Le fichier ne contient que des règles de tri et des notes ; les spécialités viennent des données du jour. Pour les infections,
  l'ordre et les durées viennent des fiches HAS, dont le lien est affiché. **Ces notes sont tenues à la main : les relire quand la HAS met à jour une fiche.**
- **Toute autre indication** : les médicaments dont la rubrique 4.1 contient les mots cherchés, groupés par classe. Une phrase négative
  (« ne doit pas être utilisé », « aucune étude ») ou qui cite la maladie comme facteur de risque ne compte pas. La phrase retenue est citée.

L'homéopathie est écartée. Un groupe préparé devenu vide est signalé dans le journal de publication. La logique est dans `site/indications.js`, l'affichage dans `site/vue-indications.js`.

## Question clinique dans la recherche

La recherche principale comprend une question comme « tinzaparine 3500 UI insuffisant rénal » : un médicament, un dosage facultatif et la situation du patient
(rein, avec clairance, stade ou dialyse ; foie ; grossesse ; allaitement ; sujet âgé ; enfant). Elle affiche en premier ce que dit le RCP de cette spécialité, cité tel quel.
Une question d'enfant sur un médicament préparé reçoit la réponse de l'onglet Pédiatrie, dose calculée comprise.

L'écriture est libre : mots collés (« 3500ui »), ordre indifférent, abréviations (« IR », « amox »), fautes de frappe (`site/proche.js`).
Un nom n'est corrigé que si le plus proche désigne une seule substance, et la correction est affichée ; sinon le site propose les noms possibles.

La question est lue par des règles, dans le navigateur (`site/question.js`, affichage dans `site/vue-question.js`). Ce qui n'est pas compris est écrit sous la question,
un dosage introuvable aussi. Une question qui donne un âge, un poids ou une clairance n'est pas écrite dans l'adresse de la page.
« Insuffisant rénal » sans autre précision cite tout ce que le RCP dit sous 60 mL/min ; un stade écrit en toutes lettres suit les repères usuels.
Une valeur unique sert pour les seuils en clairance et en DFG. Quand plusieurs spécialités correspondent, une liste permet de changer de RCP.

## Analyse d'ordonnance et interactions

L'onglet « Analyse d'ordonnance » compare les médicaments deux à deux avec le
[thésaurus des interactions de l'ANSM](https://ansm.sante.fr/documents/reference/thesaurus-des-interactions-medicamenteuses-1).
La liste reste dans l'onglet du navigateur (`sessionStorage`) : rien n'est envoyé, et elle s'efface à sa fermeture.
Un médicament dont une substance n'est pas dans le thésaurus est signalé.
Chaque niveau du thésaurus a sa couleur : contre-indication absolue en rouge, association déconseillée en orange,
précaution d'emploi en bleu, à prendre en compte en jaune. Si le niveau dépend du cas, la carte prend le plus grave.

Le site cherche aussi, dans les rubriques 4.3 et 4.5 du RCP de chaque médicament, les passages qui citent les autres :
par le nom de la substance, sinon par la classe (code ATC, classes du thésaurus). Ces passages sont cités tels quels et
séparés du thésaurus, car un texte libre peut aussi dire qu'il n'y a pas d'interaction. Ils suivent la mise à jour des RCP.
Une paire prend une couleur « d'après le RCP » quand un passage nomme l'autre substance et dit en toutes lettres
« contre-indiqué », « déconseillé », « non recommandé » ou « à éviter ». La phrase est surlignée. Un passage qui ne cite que
la classe reste sans couleur : il vise souvent un seul de ses membres.

`site/associations.js` signale en plus le trio IEC ou sartan, diurétique et AINS, et les médicaments différents d'une même
classe (IPP, AINS, statines, benzodiazépines…). Les classes viennent du thésaurus, complétées par une liste tenue à la main.
Quand le RCP d'une spécialité n'est pas lisible, celui d'une spécialité de mêmes substances est utilisé, et nommé.

`npm run ema` (avec `pdftotext`) lit les PDF des RCP européens et garde les rubriques 4.1 à 4.6 dans `site/rcp/ema/`,
en rafraîchissant les 150 plus anciens à chaque exécution. La logique est dans `site/interactions-rcp.js`.

Le thésaurus n'existe qu'en PDF. Ses données sont extraites une fois dans `site/interactions.json`,
qui est versionné. Quand l'ANSM publie une nouvelle version, télécharger les trois PDF puis lancer
(avec `pdftotext`, du paquet poppler-utils) :

```sh
node scripts/extraire-thesaurus.mjs thesaurus.pdf index-substances.pdf index-classes.pdf "septembre 2023"
```

Chaque interaction figure deux fois dans le document, une fois sous chaque partenaire : le script
compare les deux et affiche « À vérifier » en cas d'écart. Les écritures de substances propres à la BDPM
(« acétylsalicylate », « valproate »…) sont dans `site/interactions.js`.

### Source étrangère : Danemark

Quand ni le thésaurus ni les RCP lus ne citent une paire, le site cherche dans la base danoise
[Interaktionsdatabasen](https://www.interaktionsdatabasen.dk/) de l'agence danoise des médicaments (Lægemiddelstyrelsen),
réutilisable en citant la source, sans son logo. L'avis s'affiche dans un bloc à part, sans les couleurs des niveaux français, avec la solidité
des preuves, la date de la fiche et le texte danois. Les associations que la base juge possibles sans précaution ne sont pas reprises.

`site/danemark.json` est versionné : ses textes ont été traduits par une IA (Claude) et sont corrigés à la main. Il ne contient que les
paires trouvées sans information française le 23 décembre 2026 parmi un millier de substances. L'affichage est dans `site/danemark.js`.

Pour voir ce qui a changé depuis, télécharger un extrait `XML_Dato_3` par le [service web de la base](https://www.pidb.dk/ws/pidbws.asmx)
(clé d'accès dans le guide de l'agence), puis lancer :

```sh
node scripts/verifier-danemark.mjs extrait.xml
```

Le script ne modifie rien : il liste les fiches disparues, et celles dont l'avis ou le texte a changé, à retraduire puis à relire.

## Fonction rénale

L'onglet « Fonction rénale » reprend les médicaments de l'ordonnance et cite, pour chacun, les passages de son RCP qui parlent
du rein : posologie (4.2), contre-indications (4.3) et mises en garde (4.4). Les textes et tableaux sont montrés tels quels ;
le site ne calcule pas de dose. Une rubrique lue sans passage trouvé et une
rubrique non lue ont chacune leur message : aucune ne se lit comme « pas d'adaptation nécessaire ».

Une fois la clairance calculée (Cockcroft et Gault, et DFG par CKD-EPI 2009 pour les seuils exprimés en DFG), un encadré cite en
premier les phrases et les lignes de tableau dont le seuil comprend cette valeur, et les surligne dans le texte. Les valeurs sont
arrondies vers le bas. Sans seuil chiffré, « modérée », « sévère » et « terminale » suivent les repères usuels, et l'encadré le dit.
Un seuil ou un tableau non compris est signalé « à lire ». Rien n'est enregistré ni envoyé.
La sélection des passages est dans `site/rein.js`, la lecture des seuils dans `site/clairance.js`, l'affichage dans `site/vue-passages.js`.

Les données de GPR (SiteGPR) ne sont pas utilisées : les [conditions de Vidal](https://www.vidal.fr/cgu) interdisent de les
extraire ou de les réutiliser sans autorisation. Les RCP français sont sous licence ouverte
([BDPM](https://base-donnees-publique.medicaments.gouv.fr/telechargement)), et les documents de
l'[EMA](https://www.ema.europa.eu/en/about-us/legal-notice) sont réutilisables en citant la source.

## Grossesse et allaitement

L'onglet « Grossesse et allaitement » commence par un résumé : une étiquette pour la grossesse et une pour l'allaitement, tirées par des règles
(`site/resume-grossesse.js`) des rubriques 4.3 et 4.6, avec les phrases qui les justifient. La phrase la plus stricte donne
l'étiquette ; sans phrase reconnue, le site écrit « Pas de conclusion repérée ». Il donne ensuite, pour chaque médicament, la rubrique 4.6 du RCP en entier et les passages des
rubriques 4.3 et 4.4 sur la grossesse, la contraception ou l'allaitement. Les fiches du CRAT ne sont ni copiées ni lues par le
site : son `robots.txt` refuse la lecture automatique de la page des conditions, et aucune autorisation de réutilisation n'a été trouvée. Un bouton
ouvre la recherche du CRAT (`https://www.lecrat.fr/?s=…`) sur le nom de chaque substance. Pour une trentaine de substances courantes,
un lien direct vers la fiche est tenu à la main dans `site/crat.js`.

Pour les biothérapies, les anti-JAK, le méthotrexate et l'hydroxychloroquine, l'onglet ajoute une synthèse des fiches grossesse du
[CRI](https://cri-net.com/fiches-du-cri/dernieres-mises-a-jour), tenue à la main dans `site/cri.js`. Le CRI n'autorise la reproduction de ses textes que pour
un usage personnel : rien n'est recopié, la synthèse est rédigée avec nos mots, datée et liée à la fiche. Les fiches antérieures à 2025 signalent
ce que disent les [recommandations EULAR 2024](https://doi.org/10.1016/j.ard.2025.02.023), parues depuis (lues dans le résumé de l'article).

## Pédiatrie

L'onglet « Pédiatrie » donne la dose par prise selon l'âge et le poids, et répond à la question inverse (« nourrisson de 9 mois, 8,5 kg, quel antiémétique ? »).
La question est lue par des règles, dans le navigateur ; elle n'est ni envoyée ni écrite dans l'adresse.

Les posologies sont **tenues à la main** dans `site/pediatrie-donnees.js`, d'après la rubrique 4.2 des RCP, et les fiches HAS pour l'otite et l'angine
(lues par des reprises de l'AFPA et de l'Ordre des pharmaciens, car le site de la HAS refuse la lecture automatique).
Chaque schéma cite la phrase de son RCP. Si elle n'y figure plus, le site masque la dose, et `npm run pediatrie` le signale dans le journal de publication.
Le référentiel en ligne du Collège national des pédiatres universitaires (pedia-univ.fr) fonde les doses de la pneumonie, de la sinusite et du salbutamol en crise ; les points clés de la SP2A, la prednisolone en crise.
Contrôle du 31/12/2026 : l'édition 2023 du Pilly étudiant n'est pas lisible automatiquement, et l'édition 2020 donne des durées, mais renvoie au Collège pour l'enfant.
Cette protection ne couvre ni les fiches HAS, ni le Collège, ni la SP2A : **les relire à chaque mise à jour**. Les bornes choisies par le site, faute de précision dans le RCP, sont affichées « Choix du site ».
Quand des sources se contredisent, le champ `autres` du schéma affiche l'autre dose avec son lien, sous la dose retenue.
Quantités arrondies vers le bas, dose refusée hors de la fourchette, aucun calcul si le poids est invraisemblable pour l'âge.
Le calcul est dans `site/pediatrie.js`, l'affichage dans `site/vue-pediatrie.js`.

## Publication et cache

GitHub Pages laisse le navigateur garder chaque fichier dix minutes. Avant la publication, `npm run versionner` ajoute donc une version à l'adresse des modules
(`search.js?v=…`) : une page ne mélange jamais deux versions. Le script modifie `site/` : ne pas le lancer dans le dépôt.

## Lancer en local

Avec Node.js 22 ou plus :

```sh
npm run data
RCP_MAX=50 npm run rcp   # quelques RCP suffisent pour un essai
npm run ema
npm run indications
npx serve site
```

Tests : `npm test`.

## Mise en ligne

Le workflow `publier.yml` publie sur GitHub Pages à chaque modification de la branche par défaut et deux fois
par jour. Dans les réglages du dépôt, choisir **Settings > Pages > Source : GitHub Actions**.
Avec un compte GitHub gratuit, GitHub Pages demande que le dépôt soit public.

GitHub suspend les tâches planifiées d'un dépôt public après 60 jours sans activité. Le job
`maintien` l'évite en créant un petit commit quand le dernier date de plus de 45 jours. Si les
mises à jour s'arrêtent malgré tout : **Actions > Publier le site > Enable workflow**.

## Avertissement

Outil d'aide à la recherche, non officiel, et non certifié comme logiciel d'aide à la prescription. Il ne remplace ni la fiche officielle ni le site de l'ANSM.
