import type { SkinDTO } from '../../../shared/types';
import { api, availabilityLabel, fmtDate, fmtEur, fmtRp, useAsync } from '../lib';
import { Btn, Modal, RarityBadge, Spinner } from './Ui';

type SkinDetail = SkinDTO & { opggUrl: string };

export function SkinModal({
  skinId, accountId, eurPerRp, onClose, onToggleOwned, onToggleWishlist,
}: {
  skinId: number;
  accountId: number | null;
  eurPerRp: number;
  onClose: () => void;
  onToggleOwned: (s: SkinDTO) => Promise<void>;
  onToggleWishlist: (s: SkinDTO) => Promise<void>;
}) {
  const { data: skin, loading, error, reload } = useAsync(
    () => api<SkinDetail>(`/skins/${skinId}?accountId=${accountId ?? 0}`),
    [skinId, accountId],
  );

  const act = (fn: (s: SkinDTO) => Promise<void>) => async () => {
    if (skin) {
      await fn(skin);
      reload();
    }
  };

  return (
    <Modal onClose={onClose}>
      {loading && !skin && <Spinner />}
      {error && <p className="p-6 text-red-300">⚠ {error}</p>}
      {skin && (
        <>
          {skin.splashUrl && <img src={skin.splashUrl} alt={skin.name} className="aspect-[16/7] w-full object-cover object-top" />}
          <div className="space-y-4 p-5">
            <div>
              <h2 className="font-display text-2xl text-gold-400">{skin.name}</h2>
              <p className="text-gold-500">{skin.championName}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <RarityBadge rarity={skin.rarity} />
              {skin.isPrestige && <span className="rounded bg-yellow-600 px-1.5 py-0.5 text-[11px] font-bold uppercase text-night-950">Prestige</span>}
              {skin.owned && <span className="rounded border border-gold-500 px-1.5 py-0.5 text-[11px] uppercase text-gold-400">Possédé</span>}
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
              <Info label="Prix catalogue" value={skin.priceKind === 'rp' ? fmtRp(skin.priceRp) : 'Hors boutique'} />
              <Info label="≈ en euros" value={skin.priceKind === 'rp' ? fmtEur(skin.priceRp * eurPerRp) : '—'} />
              <Info label="Disponibilité" value={availabilityLabel(skin.availability)} />
              <Info label="Date de sortie" value={fmtDate(skin.releaseDate)} />
              <Info label="Univers" value={skin.skinSet ?? '—'} />
              <Info label="Chromas" value={String(skin.chromaCount)} />
              <Info label="Acquis le" value={fmtDate(skin.acquiredAt)} />
            </dl>
            <div className="flex flex-wrap gap-2">
              {accountId && (
                <>
                  <Btn kind="primary" onClick={act(onToggleOwned)}>{skin.owned ? 'Retirer de ma collection' : 'Ajouter à ma collection'}</Btn>
                  {!skin.owned && <Btn onClick={act(onToggleWishlist)}>{skin.wishlistPriority ? '♥ Dans mes souhaits' : '♡ Ajouter aux souhaits'}</Btn>}
                </>
              )}
              <Btn href={skin.opggUrl}>Voir {skin.championName} sur op.gg ↗</Btn>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gold-500/80">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
