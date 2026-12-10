import { useState } from 'react';
import { applyCode, makeCode } from '../transfer';
import { Btn, Card } from './Ui';

/** Transfert de la collection entre appareils (version en ligne : les données vivent dans le navigateur). */
export function Transfer() {
  const [code, setCode] = useState('');
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const make = async () => { setCode(await makeCode()); setMsg(null); };
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setMsg(`${what} copié.`); } catch { setMsg('Copie impossible : sélectionne le texte et copie-le à la main.'); }
  };
  const link = code ? `${location.origin}${import.meta.env.BASE_URL}#restore=${code}` : '';
  const restore = async () => {
    try {
      if (!confirm('Remplacer la collection de ce navigateur par celle du code ?')) return;
      await applyCode(input);
      location.reload();
    } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <Card title="Transférer ma collection (travail ↔ maison)">
      <p className="text-sm text-gold-500">
        Ta collection est enregistrée dans ce navigateur uniquement. Pour la retrouver ailleurs : génère un code ici, puis ouvre le lien ou colle le code sur l'autre appareil.
        Le code contient toute ta collection : ne le publie pas.
      </p>
      <div className="mt-3 space-y-2">
        <Btn kind="primary" onClick={make}>Générer mon code</Btn>
        {code && (
          <>
            <textarea readOnly rows={3} className="w-full font-mono text-xs" value={code} onFocus={(e) => e.currentTarget.select()} aria-label="Code de collection" />
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => copy(code, 'Code')}>Copier le code</Btn>
              <Btn onClick={() => copy(link, 'Lien')}>Copier le lien à ouvrir sur l'autre appareil</Btn>
            </div>
          </>
        )}
        <hr className="border-white/10" />
        <p className="text-sm text-gold-500">Sur l'autre appareil, colle le code ici :</p>
        <textarea rows={3} className="w-full font-mono text-xs" value={input} onChange={(e) => setInput(e.target.value)} placeholder="LSM1.…" aria-label="Code à importer" />
        <Btn onClick={restore} disabled={!input.trim()}>Remplacer ma collection par ce code</Btn>
        {msg && <p className="text-sm text-gold-300" role="status">{msg}</p>}
      </div>
    </Card>
  );
}
