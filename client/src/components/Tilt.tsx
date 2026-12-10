import { useRef, type CSSProperties, type ReactNode } from 'react';

/**
 * Carte qui s'incline vers le pointeur (perspective 3D) avec un reflet qui suit la souris.
 * Souris uniquement (pas au doigt) et désactivé si l'utilisateur préfère moins d'animations.
 */
export function Tilt({
  children, className = '', style, max = 9,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  max?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.transform = `perspective(750px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max * 1.2}deg) translateY(-4px) scale(1.025)`;
    el.style.setProperty('--gx', `${px * 100}%`);
    el.style.setProperty('--gy', `${py * 100}%`);
  };
  const reset = () => {
    if (ref.current) ref.current.style.transform = '';
  };

  return (
    <div ref={ref} className={`tilt ${className}`} style={style} onPointerMove={onMove} onPointerLeave={reset}>
      {children}
      <div className="tilt-glare" aria-hidden />
    </div>
  );
}
