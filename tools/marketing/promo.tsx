/**
 * Marketing renders (app icon 1024² and share card 1200×630) drawn with the
 * game's real art components. Not part of the app build; rendered to PNG by
 * tools/marketing/render.cjs.
 */
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '../../src/client/styles.css';
import './promo.css';

import { createRoot } from 'react-dom/client';
import type { CSSProperties, ReactNode } from 'react';
import { DiePips, FeatureCell } from '../../src/client/app/art';
import type { Face, FeatureType } from '../../src/shared/engine/types';

type Sides = { n: boolean; s: boolean; e: boolean; w: boolean };
const none: Sides = { n: false, s: false, e: false, w: false };

const At = ({
  x,
  y,
  size,
  children,
  rot = 0,
}: {
  x: number;
  y: number;
  size: number;
  children: ReactNode;
  rot?: number;
}) => (
  <div
    className="at"
    style={
      {
        left: x,
        top: y,
        width: size,
        height: size,
        transform: `rotate(${rot}deg)`,
      } as CSSProperties
    }
  >
    {children}
  </div>
);

const Die = (p: {
  x: number;
  y: number;
  size: number;
  face: Face;
  rot?: number;
}) => (
  <At {...p}>
    <DiePips face={p.face} />
  </At>
);

const Plant = (p: {
  x: number;
  y: number;
  size: number;
  type: FeatureType;
  sides?: Sides;
  seed?: number;
}) => (
  <At {...p}>
    <FeatureCell type={p.type} sides={p.sides ?? none} seed={p.seed ?? 0.1} />
  </At>
);

/** 1024×1024 icon: a paper die on a garden plot, sprouting a tree and flowers. */
const Icon = () => (
  <div className="icon">
    <div className="plot">
      <Plant x={560} y={140} size={300} type={3} seed={0.1} />
      <Plant x={170} y={170} size={250} type={2} seed={0.2} />
      <Plant x={600} y={560} size={260} type={4} seed={0.8} />
      <Die x={250} y={430} size={420} face={3} rot={-8} />
    </div>
  </div>
);

/** 1200×630 share card: wordmark + tagline left, a little garden right. */
const Share = () => {
  const c = 150;
  const ox = 590;
  const oy = 60;
  const cell = (x: number, y: number) => ({
    x: ox + x * c,
    y: oy + y * c,
    size: c,
  });
  return (
    <div className="share">
      <div className="share-text">
        <div className="mark">SPROLL</div>
        <div className="tag">Roll. Match. Grow.</div>
        <div className="sub">A cozy daily dice-garden puzzle on Reddit</div>
        <div className="chips">
          <span>🌱 new garden every day</span>
          <span>🏆 daily leaderboard</span>
        </div>
      </div>
      <div className="share-board">
        <Plant
          {...cell(0, 0)}
          type={6}
          sides={{ n: false, s: true, e: true, w: false }}
          seed={0.2}
        />
        <Plant
          {...cell(1, 0)}
          type={6}
          sides={{ n: false, s: false, e: false, w: true }}
          seed={0.5}
        />
        <Plant
          {...cell(0, 1)}
          type={6}
          sides={{ n: true, s: false, e: false, w: false }}
          seed={0.8}
        />
        <Plant
          {...cell(2, 0)}
          type={4}
          sides={{ n: false, s: true, e: false, w: false }}
          seed={0.5}
        />
        <Plant
          {...cell(2, 1)}
          type={4}
          sides={{ n: true, s: false, e: true, w: false }}
          seed={0.9}
        />
        <Plant
          {...cell(3, 1)}
          type={4}
          sides={{ n: false, s: true, e: false, w: true }}
          seed={0.3}
        />
        <Plant
          {...cell(3, 2)}
          type={4}
          sides={{ n: true, s: false, e: false, w: false }}
          seed={0.6}
        />
        <Plant
          {...cell(1, 2)}
          type={2}
          sides={{ n: false, s: false, e: true, w: false }}
          seed={0.4}
        />
        <Plant
          {...cell(2, 2)}
          type={2}
          sides={{ n: false, s: false, e: false, w: true }}
          seed={0.45}
        />
        <Plant {...cell(3, 0)} type={3} seed={0.1} />
        <Die {...cell(1, 1)} face={3} rot={-6} />
        <Die {...cell(0, 2)} face={2} rot={5} />
        <div
          className="sparkle"
          style={{ left: ox + 2.55 * c, top: oy + 1.75 * c }}
        >
          ✨
        </div>
      </div>
    </div>
  );
};

/** Leaf vs sprout corner marker, at phone size and zoomed. */
const Markers = () => (
  <div className="markers">
    {(['leaf', 'sprout'] as const).map((m) => (
      <div key={m} className="mrow">
        <div className="mlabel">
          {m === 'leaf' ? 'Leaf (old)' : 'Sprout (current)'}
        </div>
        <div className="msmall">
          {([1, 2, 3, 4, 5, 6] as const).map((f, i) => (
            <span key={f} className="md">
              <DiePips face={f} angle={[0, 90, 180, 270][i % 4]} marker={m} />
            </span>
          ))}
        </div>
        <div className="mbig">
          {([4, 6] as const).map((f) => (
            <span key={f} className="mdb">
              <DiePips face={f} angle={0} marker={m} />
            </span>
          ))}
          <span className="mdb">
            <DiePips face={5} angle={90} marker={m} ghost />
          </span>
        </div>
      </div>
    ))}
  </div>
);

const which = new URLSearchParams(location.search).get('render');
createRoot(document.getElementById('root')!).render(
  which === 'icon' ? <Icon /> : which === 'markers' ? <Markers /> : <Share />
);
