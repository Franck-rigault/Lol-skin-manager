import { useState, type ReactNode } from 'react';
import { RARITY_COLOR, RARITY_HEX, rarityLabel } from '../lib';
import { Icon, type IconName } from './Icons';

export function RarityBadge({ rarity }: { rarity: string }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${RARITY_COLOR[rarity] ?? RARITY_COLOR.Standard}`}
      style={{ boxShadow: `0 0 12px -3px ${RARITY_HEX[rarity] ?? RARITY_HEX.Standard}` }}
    >
      {rarityLabel(rarity)}
    </span>
  );
}

export function Btn({
  children, onClick, kind = 'default', disabled, type = 'button', href,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: 'default' | 'primary' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
  href?: string;
}) {
  const cls =
    'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-sm font-semibold transition duration-200 hover:-translate-y-px active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 ' +
    (kind === 'primary'
      ? 'btn-primary border-transparent'
      : kind === 'danger'
        ? 'border-red-700/70 bg-red-950/30 text-red-300 hover:bg-red-900/50'
        : 'border-white/10 bg-white/5 text-gold-300 hover:border-gold-500/70 hover:bg-white/10 hover:shadow-[0_0_18px_-6px_rgba(200,170,110,.6)]');
  if (href) {
    return (
      <a className={cls} href={href} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    );
  }
  return (
    <button type={type} className={cls} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function Spinner({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 p-8 text-gold-500" role="status">
      <svg viewBox="0 0 40 40" className="h-8 w-8" style={{ animation: 'spin 1.1s linear infinite' }}>
        <polygon points="20,3 35,11.5 35,28.5 20,37 5,28.5 5,11.5" fill="none" stroke="rgba(200,170,110,0.2)" strokeWidth="3" />
        <polygon points="20,3 35,11.5 35,28.5 20,37 5,28.5 5,11.5" fill="none" stroke="#c8aa6e" strokeWidth="3" strokeDasharray="30 200" strokeLinecap="round" />
      </svg>
      {label}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="m-4 flex items-center gap-3 rounded-xl border border-red-700/70 bg-red-950/50 p-3 text-red-200 backdrop-blur" role="alert">
      <span>⚠ {message}</span>
      {onRetry && <Btn onClick={onRetry}>Réessayer</Btn>}
    </div>
  );
}

export function Card({ title, children, className = '', icon }: { title?: string; children: ReactNode; className?: string; icon?: IconName }) {
  return (
    <section className={`glass rounded-2xl p-4 ${className}`}>
      {title && (
        <h2 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-[0.18em] text-gold-400">
          {icon && <Icon name={icon} className="h-4 w-4 text-gold-500" />}
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/** Carte de chiffre clé : icône, valeur en dégradé, sous-texte. */
export function StatCard({
  label, value, sub, accent, icon,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  accent?: boolean;
  icon?: IconName;
}) {
  return (
    <div className={`glass relative overflow-hidden rounded-2xl p-3.5 ${accent ? 'ring-1 ring-gold-500/60 shadow-[0_0_32px_-10px_rgba(200,170,110,.7)]' : ''}`}>
      {icon && <Icon name={icon} className="absolute -right-2 -top-2 h-16 w-16 text-gold-500/10" strokeWidth={1.2} />}
      <p className="relative text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-500">{label}</p>
      <p className="text-gold-grad relative mt-1 font-display text-2xl font-bold">{value}</p>
      {sub && <p className="relative text-xs text-gold-500">{sub}</p>}
    </div>
  );
}

export function Modal({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="glass animate-pop-in relative my-8 w-full max-w-3xl overflow-hidden rounded-2xl !border-gold-500/50"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="absolute right-3 top-3 z-10 rounded-full bg-night-950/80 px-2.5 py-1 text-gold-300 transition hover:rotate-90 hover:bg-night-800 hover:text-white"
          onClick={onClose}
          aria-label="Fermer"
        >
          ✕
        </button>
        {children}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="animate-fade-up p-10 text-center text-gold-500/80">{children}</p>;
}

/** Image avec repli : si le lien est cassé, affiche un bloc neutre (initiale) au lieu d'une icône brisée. */
export function SafeImg({ src, alt, className = '', fallbackLabel }: { src: string | null | undefined; alt: string; className?: string; fallbackLabel?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`flex items-center justify-center bg-night-800 font-display text-gold-600 ${className}`} role="img" aria-label={alt}>
        {(fallbackLabel ?? alt).charAt(0).toUpperCase()}
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" className={className} onError={() => setFailed(true)} />;
}
