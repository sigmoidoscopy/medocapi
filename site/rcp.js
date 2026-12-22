// Affiche un RCP officiel. Le HTML reçu n'est jamais inséré tel quel : on recopie le texte
// et une liste fermée de balises, sans attributs.

const SOURCE = 'https://base-donnees-publique.medicaments.gouv.fr';
const GARDER = new Set(['P', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'SUP', 'SUB', 'BR', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'UL', 'OL', 'LI']);
const IGNORER = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'SVG', 'MATH', 'NOSCRIPT', 'TITLE']);

// Les RCP viennent de Word : dans la police « Symbol », le caractère ³ veut dire ≥, £ veut dire ≤
// et m veut dire µ. Sans cette conversion, le sens du texte change.
const SYMBOL = {};
const plage = (debut, glyphes) => [...glyphes].forEach((g, i) => { SYMBOL[debut + i] = g; });
plage(0x20, ' !∀#∃%&∋()∗+,−./0123456789:;<=>?');
plage(0x40, '≅ΑΒΧΔΕΦΓΗΙϑΚΛΜΝΟΠΘΡΣΤΥςΩΞΨΖ[∴]⊥_');
plage(0x60, '‾αβχδεφγηιϕκλμνοπθρστυϖωξψζ{|}∼');
plage(0xa0, '€ϒ′≤⁄∞ƒ♣♦♥♠↔←↑→↓°±″≥×∝∂•÷≠≡≈…⏐⎯↵');
plage(0xc0, 'ℵℑℜ℘⊗⊕∅∩∪⊃⊇⊄⊂⊆∈∉∠∇®©™∏√⋅¬∧∨⇔⇐⇑⇒⇓');
plage(0xe0, '◊〈®©™∑⎛⎜⎝⎡⎢⎣⎧⎨⎩⎪');
plage(0xf1, '〉∫⌠⎮⌡⎞⎟⎠⎤⎥⎦⎫⎬⎭');
const WINGDINGS = { 0x20: ' ', 0x6c: '●', 0x6e: '■', 0x6f: '□', 0x71: '❑', 0x76: '❖', 0xa7: '▪', 0xa8: '□', 0xd8: '➢', 0xdf: '←', 0xe0: '→', 0xe1: '↑', 0xe2: '↓', 0xe8: '→', 0xf0: '⇨', 0xfb: '✗', 0xfc: '✓', 0xfe: '☑' };

export function traduire(texte, police) {
  const table = /wingdings/i.test(police) ? WINGDINGS : /symbol/i.test(police) ? SYMBOL : null;
  return [...texte].map((c) => {
    const code = c.codePointAt(0);
    if (code === 0xa0 || /\s/.test(c)) return c;
    const prive = code >= 0xf020 && code <= 0xf0ff;
    if (prive) return (table ?? SYMBOL)[code - 0xf000] ?? '[symbole : voir le document officiel]';
    if (!table || code > 0xff) return c;
    return table[code] ?? '[symbole : voir le document officiel]';
  }).join('');
}

function image(node) {
  const src = node.getAttribute('src') ?? '';
  if (!/^\/images\/[\w./-]+$/.test(src)) return document.createTextNode('[image : voir le document officiel]');
  const img = document.createElement('img');
  img.src = SOURCE + src;
  img.alt = 'Image du RCP (voir le document officiel si elle ne s\'affiche pas)';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  return img;
}

function copier(source, cible, police, titres) {
  for (const node of source.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      cible.append(traduire(node.data, police));
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || IGNORER.has(node.tagName.toUpperCase())) continue;
    if (node.tagName === 'IMG') { cible.append(image(node)); continue; }
    const p = node.style?.fontFamily || node.getAttribute('face') || police;
    const classe = node.getAttribute('class') ?? '';
    const niveau = node.tagName === 'P' && /^AmmAnn?exeTitre(\d?)/i.exec(classe);
    if (niveau) {
      const h = document.createElement(`h${Math.min(6, 3 + Number(niveau[1] || 1))}`);
      copier(node, h, p, titres);
      if (h.textContent.trim()) {
        cible.append(h);
        if (Number(niveau[1] || 1) <= 2) titres.push(h);
      }
    } else if (GARDER.has(node.tagName)) {
      const copie = document.createElement(node.tagName);
      if (/^AmmListePuces/i.test(classe)) copie.className = 'puce';
      else if (/Gras\d*$|TableauTitre/i.test(classe)) copie.className = 'gras';
      for (const a of ['colspan', 'rowspan']) {
        if (/^\d{1,3}$/.test(node.getAttribute(a) ?? '')) copie.setAttribute(a, node.getAttribute(a));
      }
      copier(node, copie, p, titres);
      if (node.tagName === 'TABLE') {
        const cadre = document.createElement('div');
        cadre.className = 'tableau';
        cadre.append(copie);
        cible.append(cadre);
      } else cible.append(copie);
    } else copier(node, cible, p, titres);
  }
}

/** Convertit le HTML officiel en éléments sûrs. titres : rubriques de premier et second niveau. */
export function convertir(html) {
  const inerte = new DOMParser().parseFromString(html, 'text/html');
  const contenu = document.createElement('div');
  contenu.className = 'rcp-texte';
  const titres = [];
  copier(inerte.body, contenu, '', titres);
  return { contenu, titres };
}

/** Paragraphes d'un RCP converti, pour lireRcp. Une ligne de tableau est un seul bloc, jamais un titre. */
export function blocs(contenu) {
  return [...contenu.querySelectorAll('h4,h5,h6,p,li,tr')]
    .filter((n) => (n.tagName === 'TR' ? !n.querySelector('table') : !n.closest('tr') && !n.querySelector('p,li')))
    .map((n) => (n.tagName === 'TR'
      ? { texte: [...n.children].map((c) => c.textContent.trim()).filter(Boolean).join(' | '), titre: false }
      : { texte: n.textContent, titre: /^H/.test(n.tagName) || (n.className === 'gras' && n.textContent.length < 200) || undefined,
        rang: /^H/.test(n.tagName) ? Number(n.tagName[1]) : undefined }));
}

/** RCP européen : { recupere, blocs (4.3 et 4.5), parties (4.2 à 4.4 et 4.6, une par dosage) }, ou null si le PDF n'a pas été lu. */
export const chargerEma = (adresse) => lire(`rcp/ema/${adresse.split('/').at(-1).replace(/\.pdf$/i, '')}.gz`);

/** Renvoie { recupere, html } ou { recupere, ema } ou { recupere }, ou null si le RCP n'est pas dans le site. */
export const charger = (cis) => lire(`rcp/${cis}.gz`);

async function lire(chemin) {
  const res = await fetch(chemin);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const octets = new Uint8Array(await res.arrayBuffer());
  // Certains serveurs décompressent eux-mêmes les fichiers .gz.
  if (octets[0] !== 0x1f) return JSON.parse(new TextDecoder().decode(octets));
  const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(flux).json();
}
