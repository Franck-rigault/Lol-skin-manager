import { useEffect, useRef } from 'react';

interface Dot {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  hue: number;
  phase: number;
}

/**
 * Fond vivant : halos colorés qui dérivent (CSS), grille, projecteur qui suit la souris,
 * et poussière lumineuse (canvas) qui monte lentement. Tout est coupé si l'utilisateur préfère moins d'animations,
 * et le canvas se met en pause quand l'onglet n'est pas visible.
 */
export function Background() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Projecteur qui suit le pointeur (variables CSS, une mise à jour par image)
  useEffect(() => {
    let raf = 0;
    let nx = 0, ny = 0;
    const onMove = (e: PointerEvent) => {
      nx = e.clientX;
      ny = e.clientY;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          raf = 0;
          document.documentElement.style.setProperty('--mx', `${nx}px`);
          document.documentElement.style.setProperty('--my', `${ny}px`);
        });
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Poussière lumineuse
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0, h = 0, raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const HUES = [42, 190, 265, 215]; // or, turquoise, violet, bleu
    const count = Math.round(Math.min(70, Math.max(24, (w * h) / 26000)));
    const dots: Dot[] = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.6 + Math.random() * 1.8,
      vx: (Math.random() - 0.5) * 0.15,
      vy: -(0.08 + Math.random() * 0.3),
      hue: HUES[Math.floor(Math.random() * HUES.length)],
      phase: Math.random() * Math.PI * 2,
    }));

    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 16.7, 3);
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (const d of dots) {
        d.x += d.vx * dt + Math.sin(now / 2400 + d.phase) * 0.12 * dt;
        d.y += d.vy * dt;
        if (d.y < -10) { d.y = h + 10; d.x = Math.random() * w; }
        if (d.x < -10) d.x = w + 10;
        if (d.x > w + 10) d.x = -10;
        const tw = 0.45 + 0.55 * Math.sin(now / 900 + d.phase);
        ctx.fillStyle = `hsla(${d.hue}, 90%, 70%, ${0.08 * tw})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `hsla(${d.hue}, 95%, 82%, ${0.65 * tw})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div aria-hidden>
      <div className="bg-stage">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
        <div className="orb orb-4" />
      </div>
      <div className="bg-stage pal-b">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
        <div className="orb orb-4" />
      </div>
      <div className="bg-grid" />
      <canvas ref={canvasRef} className="bg-particles" />
      <div className="bg-spotlight" />
    </div>
  );
}
