// Logique pure de l'import depuis le client LoL local (LCU). Aucun accès réseau ni disque ici :
// le script scripts/lcu-import.ts s'en sert, ce qui permet de tout tester sans client lancé.

export interface LcuCredentials {
  port: number;
  password: string;
  protocol: 'https' | 'http';
}

/** Contenu du fichier `lockfile` : « LeagueClient:pid:port:mot_de_passe:protocole ». */
export function parseLockfile(content: string): LcuCredentials {
  const parts = content.trim().split(':');
  if (parts.length < 5) throw new Error('Format de lockfile inattendu.');
  const port = Number(parts[2]);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error('Port invalide dans le lockfile.');
  return { port, password: parts[3], protocol: parts[4] === 'http' ? 'http' : 'https' };
}

/** Repli : ligne de commande du processus LeagueClientUx (`--app-port=… --remoting-auth-token=…`). */
export function parseClientCommandLine(cmd: string): LcuCredentials | null {
  const port = /--app-port=(\d+)/.exec(cmd)?.[1];
  const token = /--remoting-auth-token=([\w-]+)/.exec(cmd)?.[1];
  if (!port || !token) return null;
  return { port: Number(port), password: token, protocol: 'https' };
}

/** Dates du client : « 20230415T181210.000Z » ; accepte aussi l'ISO standard. Renvoie null si illisible. */
export function parseLcuDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/.exec(raw);
  const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

interface LcuInventoryItem {
  itemId?: number;
  owned?: boolean;
  rental?: boolean;
  ownershipType?: string;
  purchaseDate?: string;
}

/** Skins réellement possédés (ni loués, ni simplement listés) avec leur date d'acquisition. */
export function parseLcuSkins(items: unknown): { skinId: number; acquiredAt: string | null }[] {
  if (!Array.isArray(items)) throw new Error('Réponse inattendue du client (liste de skins attendue).');
  const out = new Map<number, string | null>();
  for (const it of items as LcuInventoryItem[]) {
    if (typeof it?.itemId !== 'number') continue;
    if (it.owned === false || it.rental === true || it.ownershipType === 'RENTAL') continue;
    out.set(it.itemId, parseLcuDate(it.purchaseDate));
  }
  return [...out].map(([skinId, acquiredAt]) => ({ skinId, acquiredAt }));
}

export interface LcuSummoner {
  gameName: string;
  tagLine: string;
}

/** Identité du compte connecté au client, avec repli sur `displayName` (« Nom#TAG »). */
export function parseSummoner(raw: unknown): LcuSummoner {
  const s = (raw ?? {}) as { gameName?: string; tagLine?: string; displayName?: string };
  if (s.gameName && s.tagLine) return { gameName: s.gameName, tagLine: s.tagLine };
  const [name, tag] = (s.displayName ?? '').split('#');
  if (name && tag) return { gameName: name, tagLine: tag };
  throw new Error('Impossible de lire le Riot ID du compte connecté au client.');
}

export interface KnownAccount {
  id: number;
  gameName: string;
  tagLine: string;
}

/** Retrouve le compte de l'appli correspondant au Riot ID du client (insensible à la casse). */
export function matchAccount(accounts: KnownAccount[], who: LcuSummoner): KnownAccount | undefined {
  const norm = (s: string) => s.trim().toLowerCase();
  return accounts.find((a) => norm(a.gameName) === norm(who.gameName) && norm(a.tagLine) === norm(who.tagLine));
}
