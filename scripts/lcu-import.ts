/**
 * Importe tes skins possédés depuis le client League of Legends lancé sur ta machine (LCU),
 * puis les envoie au serveur de l'appli.
 *
 *   npm run lcu-import                       # ajoute les skins au compte qui correspond au Riot ID du client
 *   npm run lcu-import -- --replace          # reflète exactement l'inventaire (retire ce qui n'y est plus)
 *   npm run lcu-import -- --dry-run          # affiche sans rien envoyer
 *   npm run lcu-import -- --account 2        # force le compte de l'appli
 *   npm run lcu-import -- --lockfile "D:\Games\League of Legends\lockfile" --server http://127.0.0.1:3001
 *
 * Le client n'est contacté que sur 127.0.0.1 ; son certificat auto-signé n'est accepté que pour cette adresse.
 */
import fs from 'node:fs';
import https from 'node:https';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import {
  matchAccount, parseClientCommandLine, parseLcuSkins, parseLockfile, parseSummoner,
  type KnownAccount, type LcuCredentials,
} from '../server/src/services/lcu.js';

const { values: args } = parseArgs({
  options: {
    site: { type: 'string' },
    'no-open': { type: 'boolean', default: false },
    server: { type: 'string', default: process.env.APP_URL ?? 'http://127.0.0.1:3001' },
    lockfile: { type: 'string', default: process.env.LOL_LOCKFILE },
    account: { type: 'string' },
    replace: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (args.help) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace(/^\/\*\*\n?|^ \* ?/gm, ''));
  process.exit(0);
}

function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

/* ───── 1. Trouver le client ───── */
function lockfileCandidates(): string[] {
  const c: string[] = [];
  if (args.lockfile) c.push(args.lockfile);
  c.push(
    'C:\\Riot Games\\League of Legends\\lockfile',
    'D:\\Riot Games\\League of Legends\\lockfile',
    '/Applications/League of Legends.app/Contents/LoL/lockfile',
  );
  return c;
}

function findCredentials(): LcuCredentials {
  for (const file of lockfileCandidates()) {
    if (fs.existsSync(file)) return parseLockfile(fs.readFileSync(file, 'utf8'));
  }
  if (process.platform === 'win32') {
    try {
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', "(Get-CimInstance Win32_Process -Filter \"Name='LeagueClientUx.exe'\").CommandLine"],
        { encoding: 'utf8', timeout: 15_000 },
      );
      const creds = parseClientCommandLine(out);
      if (creds) return creds;
    } catch {
      /* PowerShell indisponible : message d'erreur ci-dessous */
    }
  }
  fail(
    "Client LoL introuvable. Lance le client League of Legends (connecté à ton compte), " +
      'ou indique son lockfile avec --lockfile "<chemin>".',
  );
}

/** GET sur le client local. Le certificat auto-signé n'est toléré que pour 127.0.0.1. */
function lcuGet(creds: LcuCredentials, path: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const mod = creds.protocol === 'https' ? https : http;
    const req = mod.request(
      {
        host: '127.0.0.1',
        port: creds.port,
        path,
        method: 'GET',
        auth: `riot:${creds.password}`,
        headers: { Accept: 'application/json' },
        ...(creds.protocol === 'https' ? { rejectUnauthorized: false } : {}),
        timeout: 15_000,
      },
      (res) => {
        let body = '';
        res.on('data', (d) => (body += d));
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 400) return reject(new Error(`Client LoL : HTTP ${res.statusCode} sur ${path}`));
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error(`Réponse illisible du client sur ${path}`));
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('Le client LoL ne répond pas.')));
    req.on('error', (e: NodeJS.ErrnoException) =>
      reject(e.code === 'ECONNREFUSED' ? new Error("Le client LoL ne répond pas : est-il lancé et connecté à ton compte ?") : e),
    );
    req.end();
  });
}

async function appJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${args.server}/api${path}`, init).catch(() => {
    fail(`Serveur de l'appli injoignable sur ${args.server}. Lance-le avec « npm run dev ».`);
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) fail(`Serveur : ${body.error ?? `HTTP ${res.status}`}`);
  return body;
}

/* ───── 2. Lire l'inventaire ───── */
const creds = findCredentials();
console.log(`• Client LoL trouvé (port ${creds.port}).`);

const who = parseSummoner(await lcuGet(creds, '/lol-summoner/v1/current-summoner').catch((e: Error) => fail(e.message)));
console.log(`• Compte connecté : ${who.gameName}#${who.tagLine}`);

const skins = parseLcuSkins(await lcuGet(creds, '/lol-inventory/v2/inventory/CHAMPION_SKIN').catch((e: Error) => fail(e.message)));
console.log(`• ${skins.length} skin(s) possédé(s) selon le client.`);

/* ───── 2b. Mode « site en ligne » : le lien porte l'inventaire dans son fragment (#…), jamais envoyé à un serveur ───── */
if (args.site) {
  const region = await lcuGet(creds, '/riotclient/region-locale')
    .then((r) => String((r as { region?: string }).region ?? '').toLowerCase())
    .catch(() => '');
  const payload = { n: who.gameName, t: who.tagLine, r: region, s: skins.map((k) => [k.skinId, (k.acquiredAt ?? '').slice(0, 10)]) };
  const link = `${args.site.replace(/#.*$/, '')}#import=${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  console.log(`\n✓ Lien prêt (${skins.length} skins, ${link.length} caractères).`);
  if (!args['no-open'] && process.platform === 'win32') {
    execFileSync('rundll32', ['url.dll,FileProtocolHandler', link]);
    console.log('• Ouverture dans ton navigateur…');
  } else {
    console.log(`\n${link}`);
  }
  process.exit(0);
}

/* ───── 3. Choisir le compte de l'appli ───── */
const accounts = await appJson<KnownAccount[]>('/accounts');
let target: KnownAccount | undefined;
if (args.account) {
  target = accounts.find((a) => a.id === Number(args.account));
  if (!target) fail(`Aucun compte n'a l'id ${args.account} dans l'appli.`);
} else {
  target = matchAccount(accounts, who);
  if (!target) {
    const list = accounts.map((a) => `    ${a.id} : ${a.gameName}#${a.tagLine}`).join('\n') || '    (aucun compte)';
    fail(
      `Aucun compte de l'appli ne correspond à ${who.gameName}#${who.tagLine}.\n` +
        `  Ajoute-le avec « + Compte » dans l'appli, ou choisis-en un avec --account <id> :\n${list}`,
    );
  }
}
console.log(`• Compte de l'appli : ${target.gameName}#${target.tagLine} (id ${target.id})`);

/* ───── 4. Envoyer ───── */
if (args['dry-run']) {
  console.log(`\nSimulation : ${skins.length} skin(s) seraient envoyés (${args.replace ? 'remplacement' : 'ajout'}). Rien n'a été modifié.`);
  process.exit(0);
}

const result = await appJson<{ applied: number; ignored: number }>(`/accounts/${target.id}/owned/bulk`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ items: skins, mode: args.replace ? 'replace' : 'add', source: 'lcu' }),
});
console.log(
  `\n✓ ${result.applied} skin(s) enregistré(s)` +
    (result.ignored ? `, ${result.ignored} ignoré(s) (skins de base ou absents du catalogue)` : '') +
    (args.replace ? ' — collection alignée sur le client.' : '.'),
);
