// Génération de liens op.gg — aucun scraping, uniquement des liens profonds.

export function opggProfileUrl(region: string, gameName: string, tagLine: string): string {
  return `https://www.op.gg/summoners/${region}/${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine)}`;
}

export function opggChampionUrl(championKey: string): string {
  return `https://www.op.gg/champions/${championKey.toLowerCase()}/build`;
}
