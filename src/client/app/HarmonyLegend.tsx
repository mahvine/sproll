import { useState } from 'react';
import { FEATURE_NAMES } from '../../shared/engine/ruleset';
import type { Ruleset } from '../../shared/engine/ruleset';
import type { ScoreBreakdown } from '../../shared/engine/score';
import type { FeatureType } from '../../shared/engine/types';
import { FeatureArt, WaterTile } from './art';
import { Popup } from './Popup';

const Icon = ({ type }: { type: FeatureType }) => (
  <span className="legend-icon" aria-hidden="true">
    {type === 4 ? (
      <WaterTile n={false} s={false} e={false} w={false} seed={0.3} />
    ) : (
      <FeatureArt type={type} seed={0.3} />
    )}
  </span>
);

/** Wordless legend of bonus points: touching garden pairs and variety. Earned rows light up. */
const Legend = ({
  score,
  rules,
  onClose,
}: {
  score: ScoreBreakdown;
  rules: Ruleset;
  onClose: () => void;
}) => {
  const earned = (a: FeatureType, b: FeatureType) =>
    score.harmonyPairs.filter(
      (p) =>
        (p.types[0] === a && p.types[1] === b) ||
        (p.types[0] === b && p.types[1] === a)
    ).length;
  return (
    <Popup onClose={onClose} label="Bonus points" className="legend">
      <p className="legend-total" aria-hidden="true">
        ♥ {score.harmony + score.biodiversity}
      </p>
      <ul>
        {rules.harmony.map((h) => {
          const n = earned(h.a, h.b);
          return (
            <li
              key={`${h.a}-${h.b}`}
              className={n > 0 ? 'earned' : ''}
              aria-label={`${FEATURE_NAMES[h.a]} touching ${FEATURE_NAMES[h.b]}: plus ${h.points}${n > 0 ? `, earned ${n} times` : ''}`}
            >
              <Icon type={h.a} />
              <span className="legend-touch" aria-hidden="true">
                ⇆
              </span>
              <Icon type={h.b} />
              <span className="legend-pts" aria-hidden="true">
                +{h.points}
                {n > 1 && <small> ×{n}</small>}
              </span>
            </li>
          );
        })}
        <li
          className={score.biodiversity > 0 ? 'earned' : ''}
          aria-label={`${rules.biodiversity.minTypes} or more different gardens: plus ${rules.biodiversity.points}`}
        >
          <Icon type={2} />
          <Icon type={3} />
          <Icon type={4} />
          <span className="legend-pts" aria-hidden="true">
            +{rules.biodiversity.points}
          </span>
        </li>
      </ul>
    </Popup>
  );
};

/** The ♥ value as a button that opens the legend. */
export const HarmonyButton = ({
  score,
  rules,
  className = '',
}: {
  score: ScoreBreakdown;
  rules: Ruleset;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const value = score.harmony + score.biodiversity;
  return (
    <>
      <button
        className={`harmony-btn ${className}`}
        onClick={() => setOpen(true)}
        aria-label={`Bonus ${value}. Show bonus legend`}
      >
        <span aria-hidden="true">♥</span>
        {value}
      </button>
      {open && (
        <Legend score={score} rules={rules} onClose={() => setOpen(false)} />
      )}
    </>
  );
};
