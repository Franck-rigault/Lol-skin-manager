import type { SkinDTO } from '../../../shared/types';
import { HOLO_RARITIES, RARITY_HEX, availabilityLabel, fmtRp } from '../lib';
import { Icon } from './Icons';
import { RarityBadge, SafeImg } from './Ui';
import { Tilt } from './Tilt';

export function SkinCard({
  skin, onOpen, onToggleOwned, onToggleWishlist, canEdit, index = 0,
}: {
  skin: SkinDTO;
  onOpen: () => void;
  onToggleOwned: () => void;
  onToggleWishlist: () => void;
  canEdit: boolean;
  index?: number;
}) {
  const color = RARITY_HEX[skin.rarity] ?? RARITY_HEX.Standard;
  const holo = HOLO_RARITIES.has(skin.rarity);
  return (
    <Tilt
      style={{ '--glow': color, '--i': index } as React.CSSProperties}
      className={`glow-card group overflow-hidden rounded-xl bg-night-900/80 ${holo ? 'holo' : 'border border-white/10'} ${skin.owned ? 'owned-glow' : ''}`}
    >
      <button className="block w-full text-left" onClick={onOpen}>
        <div className="relative aspect-[3/2] w-full overflow-hidden bg-night-800">
          <SafeImg
            src={skin.tileUrl}
            alt={skin.name}
            className={`h-full w-full object-cover transition duration-500 group-hover:scale-110 ${skin.owned ? '' : 'opacity-65 saturate-50 group-hover:opacity-100 group-hover:saturate-100'}`}
          />
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-night-950/90 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-[3px]" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }} />
          {skin.owned && (
            <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold uppercase text-night-950 shadow-lg">
              <Icon name="check" className="h-3 w-3" strokeWidth={3} /> Possédé
            </span>
          )}
        </div>
        <div className="space-y-1 p-2.5">
          <h3 className="truncate text-sm font-semibold" title={skin.name}>{skin.name}</h3>
          <div className="flex items-center justify-between gap-2">
            <RarityBadge rarity={skin.rarity} />
            <span className="text-xs font-medium tabular-nums text-gold-400">{skin.priceKind === 'rp' ? fmtRp(skin.priceRp) : 'Hors boutique'}</span>
          </div>
          {skin.availability !== 'Available' && (
            <p className="text-[11px] text-hex-500">● {availabilityLabel(skin.availability)}</p>
          )}
        </div>
      </button>
      {canEdit && (
        <div className="absolute right-1.5 top-1.5 z-10 flex gap-1">
          <button
            onClick={onToggleWishlist}
            title={skin.wishlistPriority ? 'Retirer des souhaits' : 'Ajouter aux souhaits'}
            aria-pressed={!!skin.wishlistPriority}
            className={`grid h-7 w-7 place-items-center rounded-full backdrop-blur transition hover:scale-110 ${skin.wishlistPriority ? 'bg-pink-500/90 text-white' : 'bg-night-950/75 text-gold-300/80 hover:text-pink-300'}`}
          >
            <Icon name="heart" className={`h-3.5 w-3.5 ${skin.wishlistPriority ? 'fill-current' : ''}`} />
          </button>
          <button
            onClick={onToggleOwned}
            title={skin.owned ? 'Marquer comme non possédé' : 'Marquer comme possédé'}
            aria-pressed={skin.owned}
            className={`grid h-7 w-7 place-items-center rounded-full font-bold backdrop-blur transition hover:scale-110 ${skin.owned ? 'bg-gold-500 text-night-950' : 'bg-night-950/75 text-gold-300/80 hover:text-gold-300'}`}
          >
            {skin.owned ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} /> : '+'}
          </button>
        </div>
      )}
    </Tilt>
  );
}
