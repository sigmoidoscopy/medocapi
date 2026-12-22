// Adresses de fiches du CRAT, relevées une à une dans les résultats d'un moteur de recherche (titre de page = substance).
// Le site du CRAT n'est ni lu ni copié. Une substance absente d'ici garde le lien vers la recherche du CRAT.
// Deux adresses : le CRAT a une page grossesse et une page allaitement au même titre. { grossesse, allaitement } quand un lecteur
// a vérifié laquelle est laquelle ; une simple liste sinon : l'ordre des numéros ne suffit pas à le savoir.
export const FICHES_CRAT = {
  'acide valproique': { grossesse: 12594, allaitement: 12655 }, amlodipine: [7335], amoxicilline: [6655], azithromycine: [6362], cetirizine: [3084], citalopram: [3961],
  desloratadine: [3662], diltiazem: [9322], doxylamine: [3405], escitalopram: [4018], esomeprazole: { grossesse: 12852, allaitement: 12853 }, fluoxetine: [4025],
  flurbiprofene: [15293], fosfomycine: [6678], ibuprofene: [15292], ketoprofene: [15338], lamotrigine: { grossesse: 7035, allaitement: 17208 }, lansoprazole: [12851],
  lercanidipine: [7234], levetiracetam: [7045], loratadine: [3673], metformine: { grossesse: 8992, allaitement: 8991 }, metopimazine: [11549], nicardipine: [7162],
  nifedipine: { grossesse: 7173, allaitement: 7174 }, nitrofurantoine: [6683], omeprazole: { grossesse: 12876, allaitement: 12877 }, ondansetron: [3394], pantoprazole: [12889],
  paracetamol: [4165], ramipril: [7328], sertraline: [4048], tramadol: [4541],
};
FICHES_CRAT.valproate = FICHES_CRAT['acide valproique'];
