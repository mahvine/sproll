/**
 * SPROLL art: original "living botanical cutout" set, drawn as inline SVG on a
 * 100×100 cell. Flat colour shapes, slightly irregular dark outlines, muted
 * earthy palette. Variants are picked from a stable per-feature seed, so the
 * same garden always looks the same (decoration never affects rules).
 */
import { memo, useId } from 'react';
import type { Face, FeatureType } from '../../shared/engine/types';

/* ---------------------------------------------------------------- dice */

/** Pip centres on a 100×100 face. */
const PIPS: Record<Face, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [29, 29],
    [71, 71],
  ],
  3: [
    [27, 27],
    [50, 50],
    [73, 73],
  ],
  4: [
    [29, 29],
    [71, 29],
    [29, 71],
    [71, 71],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [29, 25],
    [71, 25],
    [29, 50],
    [71, 50],
    [29, 75],
    [71, 75],
  ],
};

const DIE_BODY =
  'M15 9 Q50 5 86 9 Q93 11 92 19 Q95 50 91 83 Q89 92 80 92 Q50 95 19 91 Q9 90 9 81 Q6 50 8 17 Q9 10 15 9 Z';

/** Paper-cutout die: tinted face, top highlight, bottom shade and seed-shaped pips. */
/**
 * Paper-cutout die: tinted face, top highlight, bottom shade and seed-shaped
 * pips. With `angle`, the face is drawn turned the way the die actually sits,
 * and a small leaf in one corner marks the turn (1, 4 and 5 look the same at
 * every rotation without it). Two dice that look the same roll the same.
 */
export const DiePips = ({
  face,
  ghost = false,
  angle,
  marker = 'sprout',
  shadow = false,
}: {
  face: Face;
  ghost?: boolean;
  /** Face rotation from `faceAngle`; omit for icons (no leaf, upright). */
  angle?: number | undefined;
  /** Corner marker style; the sprout is the shipped one. */
  marker?: 'leaf' | 'sprout';
  /** Board dice: a drop shadow drawn in the art (a CSS filter per die is slow on phones). */
  shadow?: boolean;
}) => (
  <svg viewBox="0 0 100 100" className="die-svg" aria-hidden="true">
    {shadow && !ghost && (
      <path d={DIE_BODY} transform="translate(0 6)" className="die-drop" />
    )}
    <path
      d={DIE_BODY}
      className={ghost ? 'die-body ghost' : `die-body f${face}`}
    />
    {!ghost && (
      <>
        <path
          d="M18 16 Q50 12 82 16 Q84 26 82 30 Q50 26 18 30 Q16 24 18 16 Z"
          className="die-shine"
        />
        <path
          d="M14 78 Q50 84 86 78 Q86 86 80 88 Q50 91 20 88 Q14 86 14 78 Z"
          className="die-shade"
        />
      </>
    )}
    <g transform={angle ? `rotate(${angle} 50 50)` : undefined}>
      {PIPS[face].map(([x, y], i) => (
        <g
          key={i}
          transform={`rotate(${(x + y) % 2 === 0 ? -18 : 22} ${x} ${y})`}
        >
          <ellipse
            cx={x}
            cy={y}
            rx={face === 1 ? 10 : 7.2}
            ry={face === 1 ? 12.5 : 9}
            className="pip"
          />
          {!ghost && (
            <ellipse
              cx={x - 2}
              cy={y - 3.5}
              rx="1.8"
              ry="2.6"
              className="pip-shine"
            />
          )}
        </g>
      ))}
      {angle !== undefined &&
        (marker === 'sprout' ? (
          <g className={ghost ? 'die-sprout ghost' : 'die-sprout'}>
            {/* tucked into the corner, clear of the corner pip */}
            <path d="M84 21 Q85 16 88 12" className="sprout-stem" />
            <path d="M88 12 q-8 -6 -13 -2 q6 5 13 2 z" className="die-leaf" />
            <path d="M88 12 q0 -8 7 -9 q0 7 -7 9 z" className="die-leaf" />
          </g>
        ) : (
          <path
            d="M84 15 q-9 1 -11 10 q9 -1 11 -10 z M73 25 l4 -4"
            className={ghost ? 'die-leaf ghost' : 'die-leaf'}
          />
        ))}
    </g>
  </svg>
);
/* ---------------------------------------------------------------- plants */

/** Fractional part, for deriving extra stable numbers from one seed. */
const frac = (n: number): number => n - Math.floor(n);

const pick = <T,>(seed: number, options: readonly T[]): T =>
  options[Math.floor(seed * options.length) % options.length]!;

const Stem = ({ x, y, bend = 3 }: { x: number; y: number; bend?: number }) => (
  <path
    d={`M${x} ${y} Q${x + bend} ${(y + 92) / 2} ${x - 1} 92`}
    className="stem"
  />
);

const Leaf = ({
  x,
  y,
  flip = false,
}: {
  x: number;
  y: number;
  flip?: boolean;
}) => (
  <path
    d={
      flip
        ? `M${x} ${y} q-12 -2 -14 -10 q10 -1 14 10 z`
        : `M${x} ${y} q12 -2 14 -10 q-10 -1 -14 10 z`
    }
    fill="var(--leaf-b)"
    className="ink thin"
  />
);

const BloomHead = ({
  x,
  y,
  petal,
  center,
}: {
  x: number;
  y: number;
  petal: string;
  center: string;
}) => (
  <g>
    {[0, 72, 144, 216, 288].map((a) => (
      <ellipse
        key={a}
        cx={x}
        cy={y - 8}
        rx="5.5"
        ry="8.5"
        fill={petal}
        className="ink thin"
        transform={`rotate(${a} ${x} ${y})`}
      />
    ))}
    <circle cx={x} cy={y} r="4.5" fill={center} className="ink thin" />
  </g>
);

const DaisyHead = ({ x, y }: { x: number; y: number }) => (
  <g>
    {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((a) => (
      <ellipse
        key={a}
        cx={x}
        cy={y - 7}
        rx="2.8"
        ry="7"
        fill="#fffaf0"
        className="ink hair"
        transform={`rotate(${a} ${x} ${y})`}
      />
    ))}
    <circle cx={x} cy={y} r="4" fill="var(--sun)" className="ink thin" />
  </g>
);

const TulipHead = ({
  x,
  y,
  color,
}: {
  x: number;
  y: number;
  color: string;
}) => (
  <path
    d={`M${x - 8} ${y - 8} q2 12 8 12 q6 0 8 -12 l-4 4 l-4 -7 l-4 7 z`}
    fill={color}
    className="ink thin"
  />
);

const HEADS = [
  [30, 42],
  [62, 32],
  [48, 60],
] as const;

const Flower = ({ seed }: { seed: number }) => {
  const variant = pick(seed, ['bloom', 'daisy', 'tulip'] as const);
  const color = pick((seed * 7) % 1, [
    'var(--petal-a)',
    'var(--petal-b)',
    'var(--petal-c)',
  ]);
  return (
    <g className="sway flower" style={{ animationDelay: `${-seed * 4}s` }}>
      <Leaf x={36} y={80} />
      <Leaf x={58} y={78} flip />
      {HEADS.map(([x, y], i) => (
        <g
          key={i}
          className="nod"
          style={{
            animationDelay: `${-(seed * 3 + i * 0.7)}s`,
            transformOrigin: `${x}px ${y + 20}px`,
          }}
        >
          <Stem x={x} y={y + 5} bend={i === 1 ? -3 : 3} />
          {variant === 'daisy' ? (
            <DaisyHead x={x} y={y} />
          ) : variant === 'tulip' ? (
            <TulipHead x={x} y={y} color={color} />
          ) : (
            <BloomHead x={x} y={y} petal={color} center="var(--sun)" />
          )}
        </g>
      ))}
    </g>
  );
};

const Trunk = () => (
  <path
    d="M45 90 Q47 72 46 58 L54 58 Q53 72 56 90 Z"
    fill="var(--bark)"
    className="ink"
  />
);

const Tree = ({ seed }: { seed: number }) => {
  const variant = pick(seed, ['oak', 'bush', 'pine'] as const);
  const leaf = seed > 0.5 ? 'var(--leaf-a)' : 'var(--leaf-b)';
  return (
    <g>
      <ellipse cx="50" cy="89" rx="26" ry="6" className="shadow" />
      <Trunk />
      <g
        className="sway slow"
        style={{
          animationDelay: `${-seed * 5}s`,
          transformOrigin: '50px 62px',
        }}
      >
        {variant === 'pine' ? (
          <>
            <path
              d="M50 8 L74 40 L60 40 L80 64 L20 64 L40 40 L26 40 Z"
              fill="var(--pine)"
              className="ink"
            />
            <path d="M50 16 L60 32" className="hl" />
          </>
        ) : variant === 'bush' ? (
          <>
            <circle cx="34" cy="46" r="18" fill={leaf} className="ink" />
            <circle cx="66" cy="46" r="18" fill={leaf} className="ink" />
            <circle
              cx="50"
              cy="30"
              r="20"
              fill="var(--leaf-a)"
              className="ink"
            />
            <path d="M40 24 Q46 18 54 20" className="hl" />
          </>
        ) : (
          <>
            <path
              d="M50 10 Q78 13 80 40 Q84 64 58 66 Q50 70 40 66 Q16 64 20 40 Q22 14 50 10 Z"
              fill={leaf}
              className="ink"
            />
            <path
              d="M28 46 Q40 58 58 54 Q72 52 76 42"
              className="canopy-fold"
            />
            <path d="M36 30 Q42 24 50 26" className="hl" />
          </>
        )}
        <g className="rustle" style={{ animationDelay: `${-seed * 2}s` }}>
          <ellipse cx="62" cy="30" rx="5" ry="3" className="leaf-glint" />
          <ellipse cx="34" cy="50" rx="4" ry="2.5" className="leaf-glint" />
        </g>
      </g>
    </g>
  );
};

const Shroom = ({
  x,
  s,
  cap,
  spots,
}: {
  x: number;
  s: number;
  cap: string;
  spots: boolean;
}) => (
  // scale once, about the mushroom's base, so it stays inside its cell
  <g transform={`translate(${x} 90) scale(${s}) translate(${-x} -90)`}>
    <path
      d={`M${x - 8} 88 Q${x - 10} 66 ${x - 6} 58 L${x + 7} 58 Q${x + 10} 68 ${x + 8} 88 Z`}
      fill="var(--stalk)"
      className="ink"
    />
    <path
      d={`M${x - 32} 60 Q${x - 30} 26 ${x} 24 Q${x + 32} 26 ${x + 32} 60 Q${x} 67 ${x - 32} 60 Z`}
      fill={cap}
      className="ink"
    />
    {spots && (
      <>
        <ellipse cx={x - 14} cy={44} rx="5" ry="4" fill="var(--stalk)" />
        <ellipse cx={x + 8} cy={36} rx="4" ry="3" fill="var(--stalk)" />
        <ellipse cx={x + 16} cy={50} rx="3.5" ry="3" fill="var(--stalk)" />
      </>
    )}
    <path d={`M${x - 20} 36 Q${x - 12} 29 ${x - 2} 29`} className="hl" />
  </g>
);

const Mushroom = ({ seed }: { seed: number }) => {
  const variant = pick(seed, ['red', 'brown', 'cluster'] as const);
  return (
    <g className="breathe" style={{ animationDelay: `${-seed * 3}s` }}>
      <ellipse cx="50" cy="89" rx="24" ry="5" className="shadow" />
      {variant === 'cluster' ? (
        <>
          <Shroom x={33} s={0.6} cap="var(--cap)" spots />
          <Shroom x={63} s={0.74} cap="var(--cap-brown)" spots={false} />
        </>
      ) : (
        <Shroom
          x={50}
          s={1}
          cap={variant === 'red' ? 'var(--cap)' : 'var(--cap-brown)'}
          spots={variant === 'red'}
        />
      )}
      <Spores seed={seed} />
    </g>
  );
};

/** Now and then a few spores puff off the cap and drift away; timing per mushroom. */
const Spores = ({ seed }: { seed: number }) => {
  const period = 7 + frac(seed * 7.31) * 6; // 7–13 s between puffs
  const start = -frac(seed * 3.77) * period; // out of step with its neighbours
  return (
    <g aria-hidden="true">
      {[
        [44, 46, 0],
        [52, 42, 0.25],
        [58, 47, 0.5],
      ].map(([x, y, lag]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="2.3"
          className="spore"
          style={{
            animationDuration: `${period}s`,
            animationDelay: `${start + lag!}s`,
          }}
        />
      ))}
    </g>
  );
};

const Cherry = ({ seed }: { seed: number }) => (
  <g>
    <ellipse cx="50" cy="89" rx="26" ry="6" className="shadow" />
    <path
      d={`M48 90 Q${44 - seed * 6} 72 38 58 M50 90 L52 58 Q58 50 ${64 + seed * 4} 46`}
      className="branch"
    />
    <g
      className="sway slow"
      style={{ animationDelay: `${-seed * 6}s`, transformOrigin: '50px 62px' }}
    >
      <circle cx="34" cy="42" r="17" fill="var(--blossom)" className="ink" />
      <circle cx="64" cy="40" r="18" fill="var(--blossom)" className="ink" />
      <circle
        cx="50"
        cy="26"
        r="18"
        fill="var(--blossom-light)"
        className="ink"
      />
      {[
        [38, 34],
        [60, 28],
        [56, 46],
        [30, 48],
        [70, 44],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill="var(--blossom-dark)" />
      ))}
      <path d="M40 18 Q46 13 54 15" className="hl" />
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

/** A plant alone (goal chips, legend, how-to-play). Water is drawn by WaterTile. */
export const FeatureArt = ({
  type,
  seed,
}: {
  type: FeatureType;
  seed: number;
}) => {
  if (type === 4) return null;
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

/* ------------------------------------------------- joined ground patches */

export type Sides = { n: boolean; s: boolean; e: boolean; w: boolean };

/** Rounded rectangle that runs flush into same-feature neighbours (4-neighbour mask). */
const patchPath = ({ n, s, e, w }: Sides, pad: number, r: number): string => {
  const tl = !n && !w ? r : 0;
  const tr = !n && !e ? r : 0;
  const br = !s && !e ? r : 0;
  const bl = !s && !w ? r : 0;
  const x0 = w ? 0 : pad;
  const y0 = n ? 0 : pad;
  const x1 = e ? 100 : 100 - pad;
  const y1 = s ? 100 : 100 - pad;
  return `M${x0 + tl} ${y0} H${x1 - tr} Q${x1} ${y0} ${x1} ${y0 + tr} V${y1 - br} Q${x1} ${y1} ${x1 - br} ${y1} H${x0 + bl} Q${x0} ${y1} ${x0} ${y1 - bl} V${y0 + tl} Q${x0} ${y0} ${x0 + tl} ${y0} Z`;
};

const PATCH: Record<Exclude<FeatureType, 4>, string> = {
  2: 'var(--soil)',
  3: 'var(--moss)',
  5: 'var(--loam)',
  6: 'var(--petal-carpet)',
};

/** Ground under a land garden: one joined patch across the group's cells. */
const GroundPatch = ({
  type,
  sides,
  seed,
}: {
  type: Exclude<FeatureType, 4>;
  sides: Sides;
  seed: number;
}) => (
  <g className="patch">
    <path d={patchPath(sides, 7, 18)} fill={PATCH[type]} />
    {type === 2 && (
      <g className="furrows">
        <path d="M18 34 H82 M18 54 H82 M18 74 H82" />
      </g>
    )}
    {type === 6 &&
      [0.15, 0.45, 0.75].map((t, i) => (
        <ellipse
          key={i}
          cx={18 + ((seed * 97 + t * 64) % 64)}
          cy={24 + i * 26}
          rx="3"
          ry="1.8"
          className="carpet-petal"
        />
      ))}
    {type === 5 && (
      <path d="M20 82 q6 -6 12 0 M64 26 q6 -6 12 0" className="moss-tuft" />
    )}
  </g>
);

/** Pond cell: joined water with lily pads and reeds along the banks. */
export const WaterTile = ({ n, s, e, w, seed }: Sides & { seed: number }) => {
  const lily = seed > 0.45;
  return (
    <svg
      viewBox="0 0 100 100"
      className="feature-svg water sprout"
      aria-hidden="true"
    >
      <path
        d={patchPath({ n, s, e, w }, 6, 22)}
        fill="var(--water)"
        className="pond"
      />
      <path
        d={patchPath({ n, s, e, w }, 12, 16)}
        fill="var(--water-deep)"
        opacity="0.35"
      />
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
      {lily && (
        <g className="lily" style={{ animationDelay: `${-seed * 5}s` }}>
          <path
            d={`M${60 - seed * 20} 64 a10 7 0 1 1 1 0 l-1 -7 z`}
            fill="var(--lily)"
            className="ink thin"
          />
          {seed > 0.7 && (
            <circle
              cx={58 - seed * 20}
              cy="58"
              r="3.2"
              fill="var(--petal-a)"
              className="ink hair"
            />
          )}
        </g>
      )}
      {!s && (
        <g className="reeds">
          <path
            d="M14 94 q1 -16 -2 -24 M20 94 q-1 -14 3 -22"
            className="reed"
          />
          <ellipse cx="12" cy="70" rx="2" ry="5" fill="var(--bark)" />
        </g>
      )}
    </svg>
  );
};

/** One planted cell: joined ground patch plus its plant (or pond). */
export const FeatureCell = ({
  type,
  sides,
  seed,
}: {
  type: FeatureType;
  sides: Sides;
  seed: number;
}) =>
  type === 4 ? (
    <WaterTile {...sides} seed={seed} />
  ) : (
    <svg viewBox="0 0 100 100" className="feature-svg" aria-hidden="true">
      <GroundPatch type={type} sides={sides} seed={seed} />
      <g className="sprout">
        {type === 2 && <Flower seed={seed} />}
        {type === 3 && <Tree seed={seed} />}
        {type === 5 && <Mushroom seed={seed} />}
        {type === 6 && <Cherry seed={seed} />}
      </g>
    </svg>
  );

/* ------------------------------------------------------- board scenery */

/**
 * Special ground is drawn like the garden patches: a soft, flat shape with no
 * outline that joins its neighbours of the same kind (a run of ice is one
 * sheet), in colours from the garden's palette, with only a little detail.
 */
const FlatPatch = ({
  sides,
  className,
  grass,
}: {
  sides: Sides;
  className: string;
  /** The cell's grass shade ('a' even, 'b' odd), for the blended edges. */
  grass: 'a' | 'b';
}) => {
  const id = useId();
  const color = grass === 'a' ? 'var(--soil-a)' : 'var(--soil-b)';
  // a soft band on each side that meets grass: the ground fades into the lawn
  const fade = (side: 'n' | 's' | 'e' | 'w') => {
    const [x1, y1, x2, y2] =
      side === 'n'
        ? [0, 0, 0, 1]
        : side === 's'
          ? [0, 1, 0, 0]
          : side === 'w'
            ? [0, 0, 1, 0]
            : [1, 0, 0, 0];
    return (
      <linearGradient id={`${id}${side}`} x1={x1} y1={y1} x2={x2} y2={y2}>
        <stop offset="0" stopColor={color} stopOpacity="1" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </linearGradient>
    );
  };
  const BAND = 20;
  return (
    <>
      <defs>
        {fade('n')}
        {fade('s')}
        {fade('e')}
        {fade('w')}
      </defs>
      <rect x="0" y="0" width="100" height="100" className={className} />
      {!sides.n && (
        <rect x="0" y="0" width="100" height={BAND} fill={`url(#${id}n)`} />
      )}
      {!sides.s && (
        <rect
          x="0"
          y={100 - BAND}
          width="100"
          height={BAND}
          fill={`url(#${id}s)`}
        />
      )}
      {!sides.w && (
        <rect x="0" y="0" width={BAND} height="100" fill={`url(#${id}w)`} />
      )}
      {!sides.e && (
        <rect
          x={100 - BAND}
          y="0"
          width={BAND}
          height="100"
          fill={`url(#${id}e)`}
        />
      )}
    </>
  );
};

/** Ice: a frosty sheet with a couple of faint cracks and an occasional glint. */
const IceTileSvg = ({
  seed,
  sides,
  grass,
}: {
  seed: number;
  sides: Sides;
  grass: 'a' | 'b';
}) => {
  const turn = Math.floor(frac(seed * 9.137) * 4) * 90;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <FlatPatch sides={sides} grass={grass} className="ice-body" />
      <g transform={`rotate(${turn} 50 50)`} className="ice-crack">
        <path d="M18 44 L36 36 L52 46 L70 32" />
        <path d="M52 46 L56 66 L74 74" />
      </g>
      <path
        d="M70 24 l2.5 -7 l2.5 7 l7 2.5 l-7 2.5 l-2.5 7 l-2.5 -7 l-7 -2.5 z"
        className="ice-glint"
        style={{
          animationDuration: `${5 + frac(seed * 7.7) * 4}s`,
          animationDelay: `${-frac(seed * 3.1) * 9}s`,
        }}
      />
    </svg>
  );
};

/** Mud: wet dark soil with one glossy puddle and a pebble; a bubble now and then. */
const MudTileSvg = ({
  seed,
  sides,
  grass,
}: {
  seed: number;
  sides: Sides;
  grass: 'a' | 'b';
}) => {
  const flip =
    frac(seed * 9.137) < 0.5 ? 'scale(-1 1) translate(-100 0)' : undefined;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <FlatPatch sides={sides} grass={grass} className="mud-body" />
      <g transform={flip}>
        <path
          d="M30 56 Q30 42 46 44 Q58 44 62 52 Q72 52 72 62 Q72 72 58 72 Q46 78 38 70 Q30 68 30 56 Z"
          className="mud-wet"
        />
        <path d="M38 52 Q46 47 54 50" className="mud-shine" />
        <ellipse cx="74" cy="34" rx="4" ry="3" className="mud-pebble" />
      </g>
      <circle
        cx="50"
        cy="60"
        r="3"
        className="mud-bubble"
        style={{
          animationDuration: `${4 + frac(seed * 5.9) * 3}s`,
          animationDelay: `${-frac(seed * 2.3) * 6}s`,
        }}
      />
    </svg>
  );
};

/**
 * Goo: soft chemical green with a lighter pool and gentle bubbles. A die that
 * rolls in burns up. (Stored as `fireCells` in puzzle data.)
 */
const GooTileSvg = ({
  seed,
  sides,
  grass,
}: {
  seed: number;
  sides: Sides;
  grass: 'a' | 'b';
}) => {
  const flip =
    frac(seed * 9.137) < 0.5 ? 'scale(-1 1) translate(-100 0)' : undefined;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <FlatPatch sides={sides} grass={grass} className="goo-body" />
      <g transform={flip}>
        <path
          d="M26 52 Q26 36 44 36 Q58 36 62 44 Q74 46 74 58 Q74 70 58 70 Q46 76 36 68 Q26 64 26 52 Z"
          className="goo-pool"
        />
        <path d="M34 46 Q42 40 54 42" className="goo-shine" />
      </g>
      {[
        [42, 56, 0],
        [60, 52, 0.45],
      ].map(([x, y, lag]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r="3.6"
          className="goo-bubble"
          style={{
            animationDuration: `${2.8 + frac(seed * 4.9) * 1.8}s`,
            animationDelay: `${-(frac(seed * 2.9) + lag!) * 3}s`,
          }}
        />
      ))}
    </svg>
  );
};

/**
 * Where goo burned a die and was used up: a crater, a dark jagged hole with
 * cracks and a singed rim. Safe ground now.
 */
const BlastMarkSvg = () => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <path
      d="M50 12 L58 32 L80 18 L70 40 L92 46 L72 56 L86 78 L62 68 L56 90 L48 70 L30 88 L32 66 L10 72 L26 54 L8 40 L32 40 L22 16 L42 32 Z"
      className="blast-rim"
    />
    <path
      d="M50 26 L56 40 L70 34 L64 48 L76 54 L62 58 L66 72 L52 64 L46 76 L42 62 L28 68 L36 54 L24 46 L38 44 L34 30 L46 38 Z"
      className="blast-hole"
    />
    <path
      d="M50 50 L50 8 M50 50 L90 26 M50 50 L94 62 M50 50 L64 94 M50 50 L20 94 M50 50 L6 56 M50 50 L14 14"
      className="blast-streak"
    />
    <circle cx="30" cy="28" r="2.5" className="blast-bit" />
    <circle cx="76" cy="36" r="2" className="blast-bit" />
    <circle cx="72" cy="76" r="2.6" className="blast-bit" />
    <circle cx="26" cy="70" r="2" className="blast-bit" />
  </svg>
);

/** Rock obstacle with a moss cap; two shapes. */
const RockArtSvg = ({ seed }: { seed: number }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <ellipse cx="52" cy="82" rx="32" ry="7" className="shadow" />
    {seed > 0.5 ? (
      <path
        d="M18 76 Q14 52 30 40 Q42 22 62 30 Q84 34 84 58 Q88 78 66 82 Q40 88 18 76 Z"
        className="rock-shape"
      />
    ) : (
      <>
        <path
          d="M14 80 Q12 60 28 54 Q40 44 52 54 Q58 70 50 82 Q30 88 14 80 Z"
          className="rock-shape"
        />
        <path
          d="M50 80 Q48 50 64 40 Q80 34 86 56 Q90 76 74 82 Q60 86 50 80 Z"
          className="rock-shape"
        />
      </>
    )}
    <path
      d="M30 44 Q44 34 58 38 Q50 44 40 46 Q34 48 30 44 Z"
      fill="var(--moss)"
      className="ink thin"
    />
    <path d="M34 54 Q44 46 54 50" className="hl" />
    <Ladybug seed={seed} twin={seed <= 0.5} />
  </svg>
);

/**
 * A ladybug that now and then walks along the rock's top, stops for a look,
 * walks on and is gone until its next visit. Each rock has its own timing,
 * so rocks side by side never move together.
 */
const Ladybug = ({ seed, twin }: { seed: number; twin: boolean }) => {
  const period = 9 + frac(seed * 13.7) * 8; // 9–17 s per visit
  const start = -frac(seed * 5.3) * period;
  return (
    <g
      className={`bug ${twin ? 'bug-b' : 'bug-a'}`}
      style={{ animationDuration: `${period}s`, animationDelay: `${start}s` }}
      aria-hidden="true"
    >
      <ellipse cx="0" cy="0" rx="6.5" ry="5.2" className="bug-shell" />
      <path d="M0 -5.2 L0 5.2" className="bug-line" />
      <circle cx="7" cy="0" r="3" className="bug-head" />
      <circle cx="-2.8" cy="-2.2" r="1.25" className="bug-dot" />
      <circle cx="-2.5" cy="2.5" r="1.25" className="bug-dot" />
      <circle cx="2.8" cy="-2" r="1.1" className="bug-dot" />
    </g>
  );
};

/** Small decorations on empty cells (grass tufts, pebbles, a clover); ~40% of cells. */
const CellDecorSvg = ({ seed }: { seed: number }) => {
  if (seed > 0.42) return null;
  const x = 18 + ((seed * 1000) % 1) * 56;
  const y = 22 + ((seed * 7919) % 1) * 54;
  const kind = Math.floor(seed * 10) % 3;
  return (
    <svg viewBox="0 0 100 100" className="decor" aria-hidden="true">
      {kind === 0 && (
        <path
          d={`M${x} ${y + 10} q-3 -8 -6 -10 M${x + 2} ${y + 10} q0 -10 2 -13 M${x + 4} ${y + 10} q3 -7 7 -9`}
          className="tuft"
        />
      )}
      {kind === 1 && (
        <>
          <ellipse cx={x} cy={y} rx="4.5" ry="3" className="pebble" />
          <ellipse cx={x + 8} cy={y + 4} rx="3" ry="2.2" className="pebble" />
        </>
      )}
      {kind === 2 &&
        [0, 120, 240].map((a) => (
          <circle
            key={a}
            cx={x + 3.5 * Math.cos((a * Math.PI) / 180)}
            cy={y + 3.5 * Math.sin((a * Math.PI) / 180)}
            r="3"
            className="clover"
          />
        ))}
    </svg>
  );
};

/** Icon of a garden type exactly as it looks on the board: plant on its ground patch (or a pond). */
export const GardenIcon = ({
  type,
  seed = 0.1,
}: {
  type: FeatureType;
  seed?: number;
}) => (
  <FeatureCell
    type={type}
    sides={{ n: false, s: false, e: false, w: false }}
    seed={seed}
  />
);

// static scenery: redraw only if its seed changes, not on every roll
export const RockArt = memo(RockArtSvg);
/** Redraw a ground tile only when its seed or joined sides change. */
const sameTile = (
  a: { seed: number; sides: Sides; grass: 'a' | 'b' },
  b: { seed: number; sides: Sides; grass: 'a' | 'b' }
) =>
  a.seed === b.seed &&
  a.grass === b.grass &&
  a.sides.n === b.sides.n &&
  a.sides.s === b.sides.s &&
  a.sides.e === b.sides.e &&
  a.sides.w === b.sides.w;
export const IceTile = memo(IceTileSvg, sameTile);
export const MudTile = memo(MudTileSvg, sameTile);
export const GooTile = memo(GooTileSvg, sameTile);

export const BlastMark = memo(BlastMarkSvg);
export const CellDecor = memo(CellDecorSvg);
