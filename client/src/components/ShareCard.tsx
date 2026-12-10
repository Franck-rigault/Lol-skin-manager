import { useEffect, useRef, useState } from 'react';
import type { SkinDTO } from '../../../shared/types';
import type { Stats } from '../badges';
import { RARITY_HEX } from '../lib';
import { Btn, Card } from './Ui';

const W = 1200, H = 630;

const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => {
  const i = new Image();
  i.crossOrigin = 'anonymous';
  i.onload = () => res(i);
  i.onerror = () => res(null);
  i.src = src;
});

async function draw(c: HTMLCanvasElement, skins: SkinDTO[], stats: Stats, badges: string, name: string | null) {
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0a1428'); bg.addColorStop(0.6, '#1a1245'); bg.addColorStop(1, '#0b3a46');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (const [x, y, r, col] of [[1000, 80, 320, 'rgba(196,91,214,.35)'], [150, 560, 360, 'rgba(46,201,214,.28)'], [650, 300, 260, 'rgba(224,168,46,.12)']] as const) {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col); rg.addColorStop(1, 'transparent');
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
  g.strokeStyle = 'rgba(200,170,110,.7)'; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);

  g.fillStyle = '#f0e6d2'; g.textBaseline = 'alphabetic';
  g.font = '700 54px Cinzel, Georgia, serif';
  g.fillText(name ? `Collection de ${name}` : 'Ma collection de skins', 56, 100);
  g.font = '600 22px Inter Variable, system-ui, sans-serif'; g.fillStyle = '#c8aa6e';
  g.fillText('LEAGUE OF LEGENDS', 58, 140);

  const items: [string, string][] = [
    [String(stats.owned), 'skins'],
    [`${Math.round(stats.valueEur).toLocaleString('fr-FR')} €`, 'valeur catalogue'],
    [String(stats.champions), 'champions'],
    [String(stats.mythic + stats.ultimate + stats.transcendent + stats.exalted), 'skins mythiques et +'],
  ];
  items.forEach(([v, l], i) => {
    const x = 56 + i * 280;
    g.fillStyle = '#e4cf9d'; g.font = '700 58px Cinzel, Georgia, serif'; g.fillText(v, x, 240);
    g.fillStyle = '#c8aa6e'; g.font = '500 20px Inter Variable, system-ui, sans-serif'; g.fillText(l, x, 272);
  });

  const top = skins.filter((s) => s.owned && s.tileUrl).sort((a, b) => b.priceRp - a.priceRp || a.name.localeCompare(b.name)).slice(0, 6);
  const imgs = await Promise.all(top.map((s) => loadImg(s.tileUrl!)));
  const cw = 170, ch = 170 * 0.66, gap = 16, y0 = 330;
  top.forEach((s, i) => {
    const x = 56 + i * (cw + gap);
    const col = RARITY_HEX[s.rarity] ?? '#c8aa6e';
    g.save();
    g.beginPath(); g.roundRect(x, y0, cw, ch + 52, 10); g.clip();
    g.fillStyle = '#0f1f3a'; g.fillRect(x, y0, cw, ch + 52);
    const im = imgs[i];
    if (im) g.drawImage(im, x, y0, cw, ch);
    g.fillStyle = 'rgba(4,10,24,.85)'; g.fillRect(x, y0 + ch, cw, 52);
    g.fillStyle = '#f0e6d2'; g.font = '600 14px Inter Variable, system-ui, sans-serif';
    const label = s.name.length > 20 ? s.name.slice(0, 19) + '…' : s.name;
    g.fillText(label, x + 8, y0 + ch + 22);
    g.fillStyle = col; g.fillRect(x, y0 + ch + 36, cw, 4);
    g.restore();
    g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y0, cw, ch + 52, 10); g.stroke();
  });

  g.fillStyle = '#c8aa6e'; g.font = '500 20px Inter Variable, system-ui, sans-serif';
  g.fillText(`${badges} succès débloqués`, 56, 582);
  g.textAlign = 'right'; g.fillStyle = 'rgba(200,170,110,.7)'; g.font = '500 16px Inter Variable, system-ui, sans-serif';
  g.fillText('LoL Skin Manager · non affilié à Riot Games', W - 56, 582);
  g.textAlign = 'left';
}

export function ShareCard({ skins, stats, badgesDone, badgesTotal, accountLabel }: { skins: SkinDTO[]; stats: Stats; badgesDone: number; badgesTotal: number; accountLabel: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [showName, setShowName] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let dead = false;
    document.fonts?.ready.then(() => { if (!dead) void draw(c, skins, stats, `${badgesDone} / ${badgesTotal}`, showName ? accountLabel : null); });
    return () => { dead = true; };
  }, [skins, stats, badgesDone, badgesTotal, showName, accountLabel]);

  const blob = () => new Promise<Blob>((res, rej) => ref.current!.toBlob((b) => (b ? res(b) : rej(new Error('Image impossible à générer (images bloquées par le navigateur ?)'))), 'image/png'));
  const save = async () => {
    try {
      const url = URL.createObjectURL(await blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: 'ma-collection-lol.png' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setMsg('Image enregistrée.');
    } catch (e) { setMsg((e as Error).message); }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': await blob() })]);
      setMsg('Image copiée : colle-la dans Discord, un message, etc.');
    } catch (e) { setMsg(`Copie impossible (${(e as Error).message}). Utilise « Télécharger ».`); }
  };

  return (
    <Card icon="sparkle" title="Partager ma collection">
      <canvas ref={ref} width={W} height={H} className="w-full rounded-xl border border-gold-500/40" aria-label="Aperçu de l'image à partager" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn kind="primary" onClick={save}>Télécharger l'image</Btn>
        <Btn onClick={copy}>Copier l'image</Btn>
        <label className="flex items-center gap-2 text-sm text-gold-500">
          <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} /> Afficher mon pseudo ({accountLabel})
        </label>
      </div>
      {msg && <p className="mt-2 text-sm text-gold-300" role="status">{msg}</p>}
    </Card>
  );
}
