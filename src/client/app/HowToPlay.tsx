import type { ReactNode } from 'react';
import type { Face, FeatureType } from '../../shared/engine/types';
import {
  ALL_ORIENTATIONS,
  faceAngle,
  previewTop,
  rotate,
} from '../../shared/engine/orientation';
import { DiePips, GardenIcon, IceTile } from './art';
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

/** The step-1 die and its ghost, drawn like on the board (face turn + corner sprout). */
const ExampleRoll = () => (
  <>
    <span className="htp-die htp-big" aria-hidden="true">
      <DiePips face={3} angle={faceAngle(EXAMPLE)} />
    </span>
    <span className="htp-arrow">→</span>
    <span className="htp-die htp-big" aria-hidden="true">
      <DiePips face={2} ghost angle={faceAngle(rotate(EXAMPLE, 'E'))} />
    </span>
  </>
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
  face: 2 | 3 | 4 | 5 | 6;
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
/** Step 3 picture: a die rolls onto two ice tiles and slides to the end. */
const IceSlide = () => (
  <span className="htp-ice" aria-hidden="true">
    <Die face={4} />
    <span className="htp-arrow">→</span>
    <span className="htp-garden htp-ice-tile">
      <IceTile seed={0.3} />
    </span>
    <span className="htp-garden htp-ice-tile">
      <IceTile seed={0.7} />
    </span>
    <span className="htp-arrow">→</span>
    <Die face={4} />
  </span>
);

export const HowToPlay = ({
  onClose,
  ice = false,
}: {
  onClose: () => void;
  /** This garden has ice: explain sliding as step 3. */
  ice?: boolean;
}) => (
  <Popup onClose={onClose} label="How to play" className="htp">
    <h2 className="htp-title">How to play</h2>
    <ol className="htp-steps">
      <Step
        n={1}
        pic={
          <>
            <ExampleRoll />
          </>
        }
      >
        <b>Tap and roll</b> the dice
      </Step>
      <li className="htp-step">
        <span className="htp-num" aria-hidden="true">
          2
        </span>
        <div className="htp-stack">
          <p>
            <b>Merge by numbers</b> to grow a 🌱
          </p>
          <div className="htp-rows">
            <MatchRow face={2} type={2} label="2 twos grow flowers" />
            <MatchRow face={3} type={3} label="3 threes grow trees" />
            <MatchRow face={4} type={4} label="4 fours grow a pond" />
            <MatchRow face={5} type={5} label="5 fives grow mushrooms" />
            <MatchRow face={6} type={6} label="6 sixes grow cherry blossoms" />
          </div>
        </div>
      </li>
      {ice && (
        <Step n={3} pic={<IceSlide />}>
          <b>Ice is slippery:</b> dice slide until something stops them
        </Step>
      )}
    </ol>
    <div className="htp-footer">
      <button className="btn primary wide" onClick={onClose}>
        Play
      </button>
    </div>
  </Popup>
);
