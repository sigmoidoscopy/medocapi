// Extraction du RCP depuis la page officielle d'un médicament (fonction pure, testée).

/**
 * Renvoie { html } si le RCP est sur la page, { ema } si elle renvoie vers le PDF de l'EMA
 * (autorisation européenne), ou {} si aucun RCP n'est publié. Lève une erreur si la page a changé de forme.
 */
export function extractRcp(page) {
  if (!page.includes('id="tab-fiche-info"') && !page.includes('id="tabpanel-fiche-info-panel"')) {
    throw new Error('page inattendue');
  }
  const start = page.indexOf('id="tabpanel-rcp-panel"');
  if (start < 0) {
    const ema = /href="(https:\/\/www\.ema\.europa\.eu\/[^"]+\.pdf)"/i.exec(page);
    return ema ? { ema: ema[1].replaceAll('&amp;', '&') } : {};
  }
  const notice = page.indexOf('id="tabpanel-notice-panel"', start);
  const panel = page.slice(start, notice < 0 ? undefined : notice);
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(panel);
  if (!body || !/AmmAnnexeTitre/i.test(body[1])) throw new Error('RCP illisible');
  return {
    html: body[1]
      .replace(/<a class="fr-link[^>]*><\/a>/g, '') // boutons « haut de page »
      .replace(/<span id='tooltip-[^>]*>[\s\S]*?<\/span>/g, '')
      .trim(),
  };
}
