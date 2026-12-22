// Transformations pures : export de l'API et fichier des ruptures -> données compactes du site.

const text = (v) => (v == null ? '' : String(v).trim());
const list = (v) => (Array.isArray(v) ? v : []);

/** Les fichiers de la BDPM sont tantôt en UTF-8, tantôt en Windows-1252. */
export function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** JJ/MM/AAAA -> AAAA-MM-JJ, ou '' si la date est absente ou illisible. */
export function isoDate(fr) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text(fr));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

export function compactMedicament(m) {
  return {
    cis: text(m.cis),
    nom: text(m.elementPharmaceutique),
    forme: text(m.formePharmaceutique),
    voies: list(m.voiesAdministration).map(text).filter(Boolean),
    amm: text(m.statusAutorisation),
    etat: text(m.etatComercialisation),
    titulaire: text(m.titulaire),
    surveillance: /^oui$/i.test(text(m.surveillanceRenforcee)) || m.surveillanceRenforcee === true,
    substances: [...new Set(list(m.composition)
      .map((c) => `${text(c.denominationSubstance)}|${text(c.dosage)}`))]
      .map((s) => s.split('|'))
      .filter(([nom]) => nom),
    conditions: list(m.conditions).map(text).filter(Boolean),
    groupes: list(m.generiques).map((g) => text(g.groupID ?? g.group)).filter(Boolean),
    presentations: list(m.presentation).map((p) => ({
      cip13: text(p.cip13),
      cip7: text(p.cip7),
      libelle: text(p.libelle),
      etat: text(p.etatComercialisation),
      taux: text(p.tauxRemboursement),
      prix: Number(p.prixPublic || p.prix) || 0,
    })),
  };
}

/** Lignes : CIS, CIP13, code statut, libellé, début, mise à jour, remise à disposition, lien ANSM. */
export function parseDisponibilites(content) {
  const rows = [];
  for (const line of content.split(/\r?\n/)) {
    const c = line.split('\t').map((v) => v.trim());
    if (!/^\d{8}$/.test(c[0]) || !/^[1-4]$/.test(c[2] ?? '')) continue;
    rows.push({
      cis: c[0],
      cip13: c[1],
      statut: Number(c[2]),
      debut: isoDate(c[4]),
      maj: isoDate(c[5]),
      remise: isoDate(c[6]),
      lien: /^https?:\/\//.test(c[7] ?? '') ? c[7] : '',
    });
  }
  return rows;
}
