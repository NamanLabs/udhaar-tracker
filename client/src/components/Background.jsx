import { useEffect } from 'react';

// Rising rupee symbols and coin rings. Fixed values (no randomness), negative delays so the screen is populated at once.
const FLOATERS = [
  { left: 4, size: 38, duration: 42, delay: -6, ring: false },
  { left: 14, size: 22, duration: 54, delay: -30, ring: true },
  { left: 24, size: 30, duration: 46, delay: -18, ring: false },
  { left: 36, size: 54, duration: 62, delay: -40, ring: true },
  { left: 47, size: 26, duration: 50, delay: -9, ring: false },
  { left: 58, size: 40, duration: 58, delay: -26, ring: false },
  { left: 68, size: 20, duration: 44, delay: -35, ring: true },
  { left: 78, size: 34, duration: 52, delay: -14, ring: false },
  { left: 88, size: 48, duration: 66, delay: -48, ring: true },
  { left: 94, size: 24, duration: 48, delay: -22, ring: false },
];

export default function Background() {
  // A soft glow follows the cursor. Updates are batched into one per animation frame.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;

    const root = document.documentElement;
    let x = 0;
    let y = 0;
    let frame = 0;

    const onMove = (e) => {
      x = e.clientX;
      y = e.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.style.setProperty('--mx', `${x}px`);
        root.style.setProperty('--my', `${y}px`);
      });
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="bg-scene" aria-hidden="true">
      <span className="blob blob-1" />
      <span className="blob blob-2" />
      <span className="blob blob-3" />
      <span className="blob blob-4" />
      <span className="bg-grid" />
      <span className="bg-glow" />
      {FLOATERS.map((f, i) => (
        <span
          key={i}
          className={`float${f.ring ? ' ring' : ''}`}
          style={{ left: `${f.left}%`, fontSize: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s` }}
        >
          {f.ring ? null : '\u20b9'}
        </span>
      ))}
    </div>
  );
}