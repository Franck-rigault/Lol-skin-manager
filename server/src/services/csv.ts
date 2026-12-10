export interface CatalogRow {
  id: number;
  name: string;
  champion: string;
}

/** Découpe une ligne CSV simple (séparateurs , ; tab, guillemets doubles gérés). */
export function splitLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { cells.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Lit un texte listant des skins, un par ligne :
 *  - « 103001 » (id), ou une ligne CSV commençant par l'id (format de l'export) ;
 *  - « Ahri;Dynasty » (champion + nom du skin, insensible à la casse).
 */
export function parseCollectionText(text: string, catalog: CatalogRow[]): { ids: number[]; unmatched: string[] } {
  const byId = new Set(catalog.map((c) => c.id));
  const byName = new Map(catalog.map((c) => [`${c.champion}|${c.name}`.toLowerCase(), c.id]));
  const ids: number[] = [];
  const unmatched: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  lines.forEach((line, index) => {
    const cells = splitLine(line);
    if (/^\d+$/.test(cells[0])) {
      const id = Number(cells[0]);
      if (byId.has(id)) ids.push(id);
      else unmatched.push(line);
      return;
    }
    if (cells.length >= 2) {
      const id = byName.get(`${cells[0]}|${cells[1]}`.toLowerCase());
      if (id) { ids.push(id); return; }
    }
    if (index === 0 && /^id$/i.test(cells[0])) return; // ligne d'en-tête
    unmatched.push(line);
  });
  return { ids, unmatched };
}
