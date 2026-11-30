import type { ReactNode } from 'react';
import type { Face, FeatureType } from '../../shared/engine/types';
import { DiePips, FeatureArt, WaterTile } from './art';
import { Popup } from './Popup';

const Die = ({ face, ghost = false }: { face: Face; ghost?: boolean }) => (
  <span className="htp-die" aria-hidden="true">
    <DiePips face={face} ghost={ghost} />
  </span>
);

const Garden = ({ type }: { type: FeatureType }) => (
  <span className="htp-garden" aria-hidden="true">
    {type === 4 ? (
      <WaterTile n={false} s={false} e={false} w={false} seed={0.3} />
    ) : (
      <FeatureArt type={type} seed={0.3} />
    )}
  </span>
);

const Step = ({
  n,
  pic,
  children,
}: {
  n: number;
  pic: ReactNode;
  children: ReactNode;
}) => (
  <li className="htp-step">
    <span className="htp-num" aria-hidden="true">
      {n}
    </span>
    <div className="htp-body">
      <div className="htp-pic">{pic}</div>
      <p>{children}</p>
    </div>
  </li>
);

/** One-page "how to play": pictures first, one short line per idea. */
export const HowToPlay = ({ onClose }: { onClose: () => void }) => (
  <Popup onClose={onClose} label="How to play" className="htp">
    <h2 className="htp-title">How to play</h2>
    <ol className="htp-steps">
      <Step
        n={1}
        pic={
          <>
            <Die face={3} />
            <span className="htp-arrow">→</span>
            <Die face={2} ghost />
          </>
        }
      >
        <b>Tap a die</b>, then <b>tap a ghost</b> to roll it. Ghosts show the
        new top number.
      </Step>
      <Step
        n={2}
        pic={
          <>
            <Die face={2} />
            <Die face={2} />
            <span className="htp-arrow">→</span>
            <Garden type={2} />
          </>
        }
      >
        <b>2 twos</b> touching grow flowers. 3 threes → trees, 4 fours → pond, 5
        → mushrooms, 6 → blossoms.
      </Step>
      <Step
        n={3}
        pic={
          <span className="htp-goal">
            <Garden type={3} />
            <Die face={3} />
            <span className="htp-check">✓</span>
          </span>
        }
      >
        Grow every <b>goal</b> before your <b>🎲 rolls</b> run out.
      </Step>
      <Step
        n={4}
        pic={
          <>
            <Garden type={2} />
            <span className="htp-arrow">⇆</span>
            <Garden type={4} />
            <span className="htp-bonus">♥</span>
          </>
        }
      >
        Touching gardens earn bonus <b>♥</b>. Tap ♥ to see pairs.
      </Step>
      <Step
        n={5}
        pic={
          <span className="htp-tools" aria-hidden="true">
            💡 ↶ ⟲
          </span>
        }
      >
        <b>💡</b> hint · <b>↶</b> undo · <b>⟲</b> restart. A new garden every
        day.
      </Step>
    </ol>
    <div className="htp-footer">
      <button className="btn primary wide" onClick={onClose}>
        Play
      </button>
    </div>
  </Popup>
);
