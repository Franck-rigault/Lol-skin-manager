import { useState } from 'react';
import type { SettingsDTO } from '../../../shared/types';
import { STATIC, api } from '../lib';
import { Transfer } from '../components/Transfer';
import { Btn, Card } from '../components/Ui';

export function SettingsPage({ settings, onSaved }: { settings: SettingsDTO; onSaved: (s: SettingsDTO) => void }) {
  const [draft, setDraft] = useState(settings);
  const [msg, setMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const num = (k: keyof SettingsDTO) => (e: React.ChangeEvent<HTMLInputElement>) => setDraft((d) => ({ ...d, [k]: Number(e.target.value) }));

  const save = async () => {
    setMsg(null);
    try {
      onSaved(await api<SettingsDTO>('/settings', { method: 'PUT', json: draft }));
      setMsg('Réglages enregistrés.');
    } catch (e) {
      setMsg(`Échec : ${(e as Error).message}`);
    }
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await api<{ skins: number; champions: number }>('/sync', { method: 'POST' });
      setMsg(`Catalogue mis à jour : ${r.skins} skins, ${r.champions} champions.`);
    } catch (e) {
      setMsg(`Échec : ${(e as Error).message}`);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-4">
      <Card title="Estimation de la valeur">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prix d'un RP (€)" hint="≈ 0,0095 € pour un gros pack de RP ; plus cher en petits packs.">
            <input type="number" step="0.0001" min="0" value={draft.eurPerRp} onChange={num('eurPerRp')} />
          </Field>
          <Field label="Part retenue en « revente » (0–1)" hint="Les skins ne sont pas revendables : valeur symbolique.">
            <input type="number" step="0.05" min="0" max="1" value={draft.resaleRatio} onChange={num('resaleRatio')} />
          </Field>
        </div>
        <label className="mt-4 flex items-center gap-2">
          <input type="checkbox" checked={draft.markupEnabled} onChange={(e) => setDraft({ ...draft, markupEnabled: e.target.checked })} />
          Majorer la valeur des skins rares
        </label>
        <div className={`mt-3 grid gap-4 sm:grid-cols-3 ${draft.markupEnabled ? '' : 'opacity-50'}`}>
          <Field label="Legacy (+)"><input type="number" step="0.05" min="0" disabled={!draft.markupEnabled} value={draft.coefLegacy} onChange={num('coefLegacy')} /></Field>
          <Field label="Rare / Limité (+)"><input type="number" step="0.05" min="0" disabled={!draft.markupEnabled} value={draft.coefLimited} onChange={num('coefLimited')} /></Field>
          <Field label="Prestige (+)"><input type="number" step="0.05" min="0" disabled={!draft.markupEnabled} value={draft.coefPrestige} onChange={num('coefPrestige')} /></Field>
        </div>
        <p className="mt-2 text-xs text-gold-500">Coefficient 0,5 = +50 %. Les coefficients ne se cumulent pas : le plus élevé s'applique.</p>
        <div className="mt-4"><Btn kind="primary" onClick={save}>Enregistrer</Btn></div>
      </Card>

      <Card title="Catalogue de skins">
        <p className="mb-3 text-sm">Prix, raretés et dates viennent des données publiques Meraki Analytics / Community Dragon, mises en cache 24 h.</p>
        <Btn onClick={sync} disabled={syncing}>{syncing ? 'Mise à jour…' : 'Rafraîchir le catalogue'}</Btn>
      </Card>
      {msg && <p className="text-sm text-hex-500" role="status">{msg}</p>}
      {STATIC && <Transfer />}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-gold-400">{label}</span>
      <span className="block [&>input]:w-full">{children}</span>
      {hint && <span className="mt-1 block text-xs text-gold-500">{hint}</span>}
    </label>
  );
}
