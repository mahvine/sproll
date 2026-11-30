import { useEffect, useMemo, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { Flight } from './effectsUtil';
import { seedOf } from './seed';

/* ---------- celebration burst ---------- */

const BITS = ['🌸', '🍃', '✨', '🌼', '🍃', '🌸', '✨', '💮'];

/** A short, skippable petal-and-leaf burst over the board (≤1.5 s). */
export const Celebration = ({ onDone }: { onDone: () => void }) => {
  const origin = useMemo(() => {
    const b = document.querySelector('.board')?.getBoundingClientRect();
    return b
      ? { x: b.left + b.width / 2, y: b.top + b.height / 2 }
      : { x: innerWidth / 2, y: innerHeight / 2 };
  }, []);
  useEffect(() => {
    const t = window.setTimeout(onDone, 1500);
    return () => window.clearTimeout(t);
  }, [onDone]);
  const parts = Array.from({ length: 26 }, (_, i) => {
    const r1 = seedOf(`a${i}`);
    const r2 = seedOf(`b${i}`);
    const angle = (i / 26) * Math.PI * 2 + r1 * 0.5;
    const dist = 90 + r2 * 120;
    return {
      ch: BITS[i % BITS.length]!,
      style: {
        left: origin.x,
        top: origin.y,
        '--dx': `${Math.cos(angle) * dist}px`,
        '--dy': `${Math.sin(angle) * dist - 40}px`,
        '--rot': `${(r1 - 0.5) * 540}deg`,
        animationDelay: `${r2 * 120}ms`,
        fontSize: `${16 + r1 * 14}px`,
      } as CSSProperties,
    };
  });
  return createPortal(
    <div className="celebration" onClick={onDone} aria-hidden="true">
      {parts.map((p, i) => (
        <span key={i} className="confetti" style={p.style}>
          {p.ch}
        </span>
      ))}
    </div>,
    document.body
  );
};

/* ---------- ✓ flying from a new garden to its goal chip ---------- */

export const FlyingChecks = ({
  flights,
  onLand,
}: {
  flights: Flight[];
  onLand: (f: Flight) => void;
}) =>
  createPortal(
    <>
      {flights.map((f) => (
        <span
          key={f.key}
          className="fly-check"
          style={
            {
              left: f.from.x,
              top: f.from.y,
              '--dx': `${f.to.x - f.from.x}px`,
              '--dy': `${f.to.y - f.from.y}px`,
            } as CSSProperties
          }
          onAnimationEnd={() => onLand(f)}
          aria-hidden="true"
        >
          ✓
        </span>
      ))}
    </>,
    document.body
  );
