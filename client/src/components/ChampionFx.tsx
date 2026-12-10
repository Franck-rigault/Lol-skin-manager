import type { CSSProperties } from 'react';

/**
 * Petite animation jouée une fois à l'ouverture de la fiche d'un champion, pour évoquer son style :
 * lame, magie, tir, onde de choc, flammes, givre, ombres, soins.
 * Les champions connus ont leur effet ; les autres en reçoivent un déterministe d'après leur clé.
 */
export type Fx = 'slash' | 'arcane' | 'shot' | 'shock' | 'embers' | 'frost' | 'shadow' | 'heal';

const BY_FX: Record<Fx, { color: string; champs: string }> = {
  slash: { color: '#ff5b6e', champs: 'Akali Talon Katarina Yasuo Yone Riven Fiora Irelia Kayn Qiyana Camille Jax Master Yi MasterYi Gwen Samira Zed Pyke Rengar Khazix Naafiri Viego Aatrox Zeri' },
  arcane: { color: '#b48cff', champs: 'Ahri Lux Syndra Veigar Karma Orianna Ryze Viktor Xerath Ziggs Zoe Neeko Seraphine Vex Lissandra Malzahar Cassiopeia Morgana Kassadin Aurora Hwei Sylas Azir Taliyah Velkoz Lillia' },
  shot: { color: '#5ec8ff', champs: 'Jinx Caitlyn Vayne Ezreal Jhin Draven MissFortune Lucian Tristana Kaisa Kalista Aphelios Sivir Twitch Varus Kogmaw Corki Graves Quinn Smolder Zeri Senna' },
  shock: { color: '#ffc542', champs: 'Garen Malphite Leona Nautilus Darius Sion Ornn Alistar Braum Galio Mordekaiser Sejuani Skarner Volibear Zac Rammus Poppy Shen Trundle Urgot Illaoi Gragas Amumu Chogath Tahmkench' },
  embers: { color: '#ff8a3d', champs: 'Annie Brand Leblanc Zyra Teemo Yorick Smolder Shyvana Sett Ashe Lux Rumble Fizz Nasus Renekton Olaf Tryndamere Swain Skarner Hecarim Kled Gangplank Nilah Udyr' },
  frost: { color: '#9fe8ff', champs: 'Anivia Ashe Lissandra Nunu Gragas Sejuani Trundle Braum Volibear Warwick Udyr Veigar' },
  shadow: { color: '#9a5cff', champs: 'Evelynn Shaco Fiddlesticks Thresh Nocturne Kalista Karthus Mordekaiser Yorick Zed Kayn Elise Hecarim Vladimir Draven Leblanc Vex Briar Bel Veigar Kindred Rhaast Nami' },
  heal: { color: '#6dffb0', champs: 'Soraka Janna Lulu Nami Sona Yuumi Taric Milio Seraphine Karma Renata Rakan Bard Ivern Zilean Lillia' },
};

const ORDER: Fx[] = ['slash', 'arcane', 'shot', 'shock', 'embers', 'frost', 'shadow', 'heal'];

// Premier effet listé gagne : l'ordre ci-dessus fait donc de 'slash' une priorité sur 'shadow' pour Zed, etc.
const LOOKUP = new Map<string, Fx>();
for (const fx of ORDER) for (const k of BY_FX[fx].champs.split(' ')) if (!LOOKUP.has(k)) LOOKUP.set(k, fx);

function pick(key: string): Fx {
  const known = LOOKUP.get(key);
  if (known) return known;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ORDER[h % ORDER.length];
}

export function fxFor(key: string): { fx: Fx; color: string } {
  const fx = pick(key);
  return { fx, color: BY_FX[fx].color };
}

const v = (o: Record<string, string | number>) => o as unknown as CSSProperties;

function Particles({ n, className }: { n: number; className: string }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          className={className}
          style={v({ '--x': `${((i * 37 + 11) % 97) + 1}%`, '--d': `${(i % 7) * 0.09}s`, '--s': 4 + ((i * 5) % 7), '--dx': `${((i * 13) % 41) - 20}px` })}
        />
      ))}
    </>
  );
}

export function ChampionFx({ champKey }: { champKey: string }) {
  const { fx, color } = fxFor(champKey);
  return (
    <div className="fx-stage" style={v({ '--fx': color })} aria-hidden data-fx={fx}>
      {fx === 'slash' && (
        <>
          <span className="fx-slash" />
          <span className="fx-slash fx-slash-b" />
        </>
      )}
      {fx === 'arcane' && (
        <>
          <span className="fx-ring" />
          <span className="fx-ring fx-ring-b" />
          <Particles n={16} className="fx-rise" />
        </>
      )}
      {fx === 'shot' && (
        <>
          <span className="fx-bullet" />
          <span className="fx-cross" />
        </>
      )}
      {fx === 'shock' && (
        <>
          <span className="fx-wave" />
          <span className="fx-wave fx-wave-b" />
          <span className="fx-wave fx-wave-c" />
        </>
      )}
      {fx === 'embers' && <Particles n={22} className="fx-rise fx-ember" />}
      {fx === 'frost' && <Particles n={22} className="fx-fall" />}
      {fx === 'shadow' && (
        <>
          <span className="fx-smoke" />
          <span className="fx-smoke fx-smoke-b" />
          <Particles n={10} className="fx-rise" />
        </>
      )}
      {fx === 'heal' && (
        <>
          <span className="fx-ring" />
          <span className="fx-ring fx-ring-b" />
          <Particles n={14} className="fx-rise fx-plus" />
        </>
      )}
    </div>
  );
}
