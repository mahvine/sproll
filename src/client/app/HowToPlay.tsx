import type { ReactNode } from 'react';
import type { Face, FeatureType } from '../../shared/engine/types';
import {
  ALL_ORIENTATIONS,
  DIRECTIONS,
  previewTop,
} from '../../shared/engine/orientation';
import { DiePips, GardenIcon } from './art';
import { Popup } from './Popup';

const Die = ({ face, ghost = false }: { face: Face; ghost?: boolean }) => (
  <span className="htp-die" aria-hidden="true">
    <DiePips face={face} ghost={ghost} />
  </span>
);

/** A real orientation showing 3 on top whose east roll brings up 2 (matches the ghost beside it). */
const EXAMPLE = ALL_ORIENTATIONS.find(
  (o) => o[0] === 3 && previewTop(o, 'E') === 2
)!;

/** The step-1 die, drawn like a board die: pips plus the four edge numbers. */
const EdgeDie = () => (
  <span className="htp-die htp-edge-die" aria-hidden="true">
    <DiePips face={3} />
    {DIRECTIONS.map((dir) => (
      <span
        key={dir}
        className={`edge edge-${dir} ${dir === 'E' ? 'htp-hot' : ''}`}
      >
        {previewTop(EXAMPLE, dir)}
      </span>
    ))}
  </span>
);

const Garden = ({ type }: { type: FeatureType }) => (
  <span className="htp-garden" aria-hidden="true">
    <GardenIcon type={type} />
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

const MatchRow = ({
  face,
  type,
  label,
}: {
  face: 2 | 3 | 4;
  type: FeatureType;
  label: string;
}) => (
  <div className="htp-row" role="img" aria-label={label}>
    {Array.from({ length: face }, (_, i) => (
      <Die key={i} face={face} />
    ))}
    <span className="htp-arrow">→</span>
    <Garden type={type} />
  </div>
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
            <EdgeDie />
            <span className="htp-arrow">→</span>
            <Die face={2} ghost />
          </>
        }
      >
        <b>Tap a die</b>, then <b>tap a ghost</b> to roll it. The small number
        on each side shows what lands on top if it rolls that way.
      </Step>
      <li className="htp-step">
        <span className="htp-num" aria-hidden="true">
          2
        </span>
        <div className="htp-stack">
          <p>
            Touching dice with the <b>same number</b> grow a garden:
          </p>
          <div className="htp-rows">
            <MatchRow face={2} type={2} label="2 twos grow flowers" />
            <MatchRow face={3} type={3} label="3 threes grow trees" />
            <MatchRow face={4} type={4} label="4 fours grow a pond" />
          </div>
          <p className="htp-note">5 fives → mushrooms · 6 sixes → blossoms</p>
        </div>
      </li>
    </ol>
    <div className="htp-footer">
      <button className="btn primary wide" onClick={onClose}>
        Play
      </button>
    </div>
  </Popup>
);
