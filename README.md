# Recherche médicaments

Site web pour chercher un médicament (nom, substance active, code CIP ou CIS) et consulter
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

## Lancer en local

Avec Node.js 22 ou plus :

```sh
npm run data
RCP_MAX=50 npm run rcp   # quelques RCP suffisent pour un essai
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

Outil d'aide à la recherche, non officiel. Il ne remplace ni la fiche officielle ni le site de l'ANSM.
