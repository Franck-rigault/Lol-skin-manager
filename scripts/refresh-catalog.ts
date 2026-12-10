// Met à jour client/public/catalog.json depuis les sources publiques (Meraki Analytics + Community Dragon),
// sans toucher à ta base locale : tout se passe dans un dossier temporaire.
// Utilisé chaque semaine par .github/workflows/refresh-catalog.yml, et lançable à la main : npm run refresh-catalog
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const target = path.join(root, 'client/public/catalog.json');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lsm-catalog-'));

try {
  process.env.DATA_DIR = tmp; // doit être défini avant l'import du serveur (config lue au chargement)
  const { openDb } = await import('../server/src/db.js');
  const { syncCatalog } = await import('../server/src/services/meraki.js');
  const db = openDb(path.join(tmp, 'app.db'));
  const r = await syncCatalog(db, true);
  db.close();
  if (!r.french) throw new Error('Données françaises indisponibles : mise à jour annulée (le catalogue actuel est conservé).');
  // Garde-fou : une source tronquée ne doit jamais écraser un bon catalogue.
  if (r.champions < 150 || r.skins < 1500) throw new Error(`Données suspectes (${r.champions} champions, ${r.skins} skins) : mise à jour annulée.`);

  const fresh = path.join(tmp, 'catalog.json');
  execFileSync(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/export-catalog.ts')], {
    stdio: 'inherit',
    env: { ...process.env, CATALOG_DB: path.join(tmp, 'app.db'), CATALOG_OUT: fresh },
  });

  const strip = (file: string) => {
    try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); delete j.generatedAt; return JSON.stringify(j); } catch { return ''; }
  };
  if (strip(fresh) === strip(target)) {
    console.log('Catalogue déjà à jour : rien à changer.');
  } else {
    fs.copyFileSync(fresh, target);
    console.log('Catalogue mis à jour : client/public/catalog.json');
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
