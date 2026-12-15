import { useState } from 'react';
import { buildCsv, downloadText, type ExportScope } from '../exportCsv';
import { Btn, Card, ErrorBox, Spinner } from '../components/Ui';
import { fetchAllSkins, useAsync } from '../lib';
import { makeViewCode } from '../transfer';

const SCOPES: [ExportScope, string][] = [['owned', 'Mes skins possédés'], ['missing', 'Skins qui me manquent'], ['wishlist', 'Ma liste de souhaits'], ['all', 'Tout le catalogue (avec « possédé »)']];

export function SharePage({ accountId, eurPerRp, version, accountLabel }: { accountId: number; eurPerRp: number; version: number; accountLabel: string }) {
  const { data, error, reload } = useAsync(() => fetchAllSkins(accountId), [accountId, version]);
  const [scope, setScope] = useState<ExportScope>('owned');
  const [withName, setWithName] = useState(false);
  const [link, setLink] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Spinner />;

  const make = async () => {
    const ids = data.filter((s) => s.owned).map((s) => s.id);
    const code = await makeViewCode({ n: withName ? accountLabel : undefined, s: ids });
    setLink(`${location.origin}${location.pathname}#view=${code}`);
    setMsg(null);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setMsg('Lien copié.'); } catch { setMsg('Copie impossible : sélectionne le lien et copie-le à la main.'); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card icon="value" title="Exporter vers Excel / Sheets">
        <p className="text-sm text-gold-500">Fichier CSV (séparateur « ; », accents et virgules corrects pour Excel en français) avec rareté, prix, disponibilité, ligne et date de sortie.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={scope} onChange={(e) => setScope(e.target.value as ExportScope)} aria-label="Contenu de l'export">
            {SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <Btn kind="primary" onClick={() => downloadText(`skins-${scope}.csv`, buildCsv(data, scope, eurPerRp))}>Télécharger le CSV</Btn>
        </div>
      </Card>

      <Card icon="sparkle" title="Lien de consultation (lecture seule)">
        <p className="text-sm text-gold-500">Crée un lien à envoyer à un ami : il voit ta collection, mais ne peut rien modifier et rien n'est enregistré chez lui. C'est un instantané : refais un lien pour le mettre à jour.</p>
        <label className="mt-3 flex items-center gap-2 text-sm text-gold-500">
          <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} /> Afficher mon pseudo ({accountLabel})
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn kind="primary" onClick={() => void make()}>Créer le lien</Btn>
          {link && <><Btn onClick={() => void copy()}>Copier</Btn><Btn href={link}>Ouvrir ↗</Btn></>}
        </div>
        {link && <textarea readOnly className="mt-3 h-24 w-full text-xs" value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Lien de consultation" />}
        {msg && <p className="mt-2 text-sm text-hex-500" role="status">{msg}</p>}
        <p className="mt-2 text-xs text-gold-500/70">Le lien contient ta liste de skins (et ton pseudo si coché) : toute personne qui l'a peut la lire. Ne le publie que si tu es d'accord.</p>
      </Card>
    </div>
  );
}
