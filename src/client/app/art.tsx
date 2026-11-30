import type { Face, FeatureType } from '../../shared/engine/types';

/** Pip layout on a 100×100 face. */
const PIPS: Record<Face, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [27, 27],
    [73, 27],
    [50, 50],
    [27, 73],
    [73, 73],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

export const DiePips = ({
  face,
  ghost = false,
}: {
  face: Face;
  ghost?: boolean;
}) => (
  <svg viewBox="0 0 100 100" className="die-svg" aria-hidden="true">
    <path
      d="M14 9 Q50 5 87 10 Q93 12 92 20 Q95 50 91 84 Q89 92 80 92 Q50 95 18 91 Q9 90 9 81 Q6 50 8 17 Q9 10 14 9 Z"
      className={ghost ? 'die-body ghost' : `die-body f${face}`}
    />
    {PIPS[face].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r={face === 1 ? 11 : 8.5} className="pip" />
    ))}
  </svg>
);

const Flower = ({ seed }: { seed: number }) => {
  const heads = [
    [30, 40],
    [62, 30],
    [50, 58],
  ];
  const petal = seed > 0.5 ? 'var(--petal-a)' : 'var(--petal-b)';
  return (
    <g className="sway flower" style={{ animationDelay: `${-seed * 4}s` }}>
      {heads.map(([x, y], i) => (
        <g
          key={i}
          className="nod"
          style={{
            animationDelay: `${-(seed * 3 + i * 0.7)}s`,
            transformOrigin: `${x}px ${y! + 20}px`,
          }}
        >
          <path
            d={`M${x} ${y! + 6} Q${x! + 3} ${y! + 25} ${x! - 2} 92`}
            className="stem"
          />
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cx={x}
              cy={y! - 9}
              rx="6"
              ry="9"
              fill={petal}
              className="ink"
              transform={`rotate(${a} ${x} ${y})`}
            />
          ))}
          <circle cx={x} cy={y} r="5" fill="var(--sun)" className="ink" />
        </g>
      ))}
    </g>
  );
};

const Tree = ({ seed }: { seed: number }) => (
  <g>
    <ellipse cx="50" cy="88" rx="26" ry="6" className="shadow" />
    <path
      d="M45 88 L47 58 L53 58 L56 88 Z"
      fill="var(--bark)"
      className="ink"
    />
    <g
      className="sway slow"
      style={{ animationDelay: `${-seed * 5}s`, transformOrigin: '50px 60px' }}
    >
      <path
        d={`M50 ${10 + seed * 6} Q78 14 80 42 Q84 64 58 66 Q50 70 40 66 Q16 64 20 42 Q22 16 50 ${10 + seed * 6} Z`}
        fill={seed > 0.5 ? 'var(--leaf-a)' : 'var(--leaf-b)'}
        className="ink"
      />
      <path d="M36 34 Q42 28 50 30" className="hl" />
      <g className="rustle" style={{ animationDelay: `${-seed * 2}s` }}>
        <ellipse cx="62" cy="30" rx="5" ry="3" className="leaf-glint" />
        <ellipse cx="34" cy="50" rx="4" ry="2.5" className="leaf-glint" />
      </g>
    </g>
  </g>
);

const Mushroom = ({ seed }: { seed: number }) => (
  <g className="breathe" style={{ animationDelay: `${-seed * 3}s` }}>
    <ellipse cx="50" cy="88" rx="22" ry="5" className="shadow" />
    <path
      d="M42 86 Q40 64 44 56 L58 56 Q61 66 58 86 Z"
      fill="var(--stalk)"
      className="ink"
    />
    <path
      d="M16 58 Q18 24 50 22 Q84 24 84 58 Q50 66 16 58 Z"
      fill="var(--cap)"
      className="ink"
    />
    <circle cx="36" cy="42" r="5" fill="var(--stalk)" />
    <circle cx="58" cy="34" r="4" fill="var(--stalk)" />
    <circle cx="66" cy="48" r="3.5" fill="var(--stalk)" />
  </g>
);

const Cherry = ({ seed }: { seed: number }) => (
  <g>
    <ellipse cx="50" cy="88" rx="26" ry="6" className="shadow" />
    <path
      d="M46 88 Q44 70 38 58 M50 88 L52 56 Q58 50 64 46"
      className="branch"
    />
    <g
      className="sway slow"
      style={{ animationDelay: `${-seed * 6}s`, transformOrigin: '50px 60px' }}
    >
      <path
        d="M22 48 Q18 22 44 18 Q60 8 76 24 Q90 40 78 56 Q60 66 44 60 Q26 64 22 48 Z"
        fill="var(--blossom)"
        className="ink"
      />
      <circle cx="40" cy="34" r="3" fill="var(--blossom-dark)" />
      <circle cx="62" cy="28" r="3" fill="var(--blossom-dark)" />
      <circle cx="56" cy="46" r="3" fill="var(--blossom-dark)" />
    </g>
    <ellipse
      cx={34 + seed * 30}
      cy="44"
      rx="3.5"
      ry="2.2"
      className="petal-fall"
      style={{ animationDelay: `${-seed * 7}s` }}
    />
    <ellipse
      cx={60 - seed * 20}
      cy="40"
      rx="3"
      ry="2"
      className="petal-fall slow"
      style={{ animationDelay: `${-(seed * 7 + 3)}s` }}
    />
  </g>
);

export const FeatureArt = ({
  type,
  seed,
}: {
  type: FeatureType;
  seed: number;
}) => {
  if (type === 4) return null; // water is drawn as connected tiles
  return (
    <svg
      viewBox="0 0 100 100"
      className="feature-svg sprout"
      aria-hidden="true"
    >
      {type === 2 && <Flower seed={seed} />}
      {type === 3 && <Tree seed={seed} />}
      {type === 5 && <Mushroom seed={seed} />}
      {type === 6 && <Cherry seed={seed} />}
    </svg>
  );
};

/** Water cell with corners rounded only where no same-feature neighbour exists. */
export const WaterTile = ({
  n,
  s,
  e,
  w,
  seed,
}: {
  n: boolean;
  s: boolean;
  e: boolean;
  w: boolean;
  seed: number;
}) => {
  const r = 22;
  const tl = !n && !w ? r : 0;
  const tr = !n && !e ? r : 0;
  const br = !s && !e ? r : 0;
  const bl = !s && !w ? r : 0;
  const pad = 6;
  const x0 = w ? 0 : pad;
  const y0 = n ? 0 : pad;
  const x1 = e ? 100 : 100 - pad;
  const y1 = s ? 100 : 100 - pad;
  const d = `M${x0 + tl} ${y0} H${x1 - tr} Q${x1} ${y0} ${x1} ${y0 + tr} V${y1 - br} Q${x1} ${y1} ${x1 - br} ${y1} H${x0 + bl} Q${x0} ${y1} ${x0} ${y1 - bl} V${y0 + tl} Q${x0} ${y0} ${x0 + tl} ${y0} Z`;
  return (
    <svg
      viewBox="0 0 100 100"
      className="feature-svg water sprout"
      aria-hidden="true"
    >
      <path d={d} fill="var(--water)" />
      <ellipse
        cx={30 + seed * 40}
        cy={40 + seed * 20}
        rx="14"
        ry="4"
        className="ripple"
        style={{ animationDelay: `${-seed * 4}s` }}
      />
      <path
        d="M24 66 Q34 62 44 66"
        className="wave drift"
        style={{ animationDelay: `${-seed * 3}s` }}
      />
      <path
        d="M54 34 Q62 31 70 34"
        className="wave drift slow"
        style={{ animationDelay: `${-seed * 5}s` }}
      />
      <circle
        cx={64 - seed * 30}
        cy={56 + seed * 10}
        r="2.5"
        className="glint"
        style={{ animationDelay: `${-seed * 4}s` }}
      />
    </svg>
  );
};
