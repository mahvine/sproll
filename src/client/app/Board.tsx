import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FEATURE_NAMES } from '../../shared/engine/ruleset';
import { top } from '../../shared/engine/engine';
import { DIRECTIONS, previewTop } from '../../shared/engine/orientation';
import type { Direction } from '../../shared/engine/types';
import { CellDecor, DiePips, FeatureCell, RockArt } from './art';
import { featureSeed, seedOf } from './seed';
import type { Game } from './useGame';

const DIR_NAME: Record<Direction, string> = {
  N: 'north',
  S: 'south',
  E: 'east',
  W: 'west',
};

/** Square cell size that fits the board into its container. */
const useCellSize = (cols: number, rows: number) => {
  const ref = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState(56);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      // leave room for the board's 3px border and 5px drop shadow
      const w = el.clientWidth - 40; // border + hedge frame + margin
      const h = el.clientHeight - 44;
      setCell(Math.max(36, Math.floor(Math.min(w / cols, h / rows, 84))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cols, rows]);
  return { ref, cell };
};

export const Board = ({
  game,
  guide = null,
  celebrate = false,
}: {
  game: Game;
  guide?: { x: number; y: number } | null;
  celebrate?: boolean;
}) => {
  const { puzzle, state, previews, selected, pending, hint, lastRoll } = game;
  const { ref, cell } = useCellSize(puzzle.width, puzzle.height);
  const merging = new Set(pending.flatMap((g) => g.dieIds));
  const hintDir = hint?.kind === 'roll' ? hint.direction : null;
  const style = {
    '--cell': `${cell}px`,
    // + 6: the 3px border sits outside the cell grid (box-sizing: border-box)
    width: cell * puzzle.width + 6,
    height: cell * puzzle.height + 6,
  } as CSSProperties;
  const featureAt = new Map<string, string>();
  for (const f of state.features)
    for (const c of f.cells) featureAt.set(`${c.x},${c.y}`, f.id);

  return (
    <div className="board-wrap" ref={ref}>
      <div
        className={`board ${game.bump % 2 ? 'bump-a' : game.bump > 0 ? 'bump-b' : ''} ${celebrate ? 'celebrate' : ''}`}
        style={style}
        role="grid"
        aria-label={`Garden board, ${puzzle.width} by ${puzzle.height}`}
      >
        {Array.from({ length: puzzle.height }, (_, y) =>
          Array.from({ length: puzzle.width }, (_, x) => (
            <div
              key={`${x},${y}`}
              className={`cell ${(x + y) % 2 === 0 ? 'even' : 'odd'}`}
              style={{ transform: `translate(${x * cell}px, ${y * cell}px)` }}
              aria-hidden="true"
            >
              <CellDecor seed={seedOf(`decor:${puzzle.id}:${x},${y}`)} />
            </div>
          ))
        )}
        {puzzle.blockedCells.map((c) => (
          <div
            key={`b${c.x},${c.y}`}
            className="rock"
            style={{ transform: `translate(${c.x * cell}px, ${c.y * cell}px)` }}
            role="img"
            aria-label={`Rock at column ${c.x + 1}, row ${c.y + 1}`}
          >
            <RockArt seed={seedOf(`rock:${c.x},${c.y}`)} />
          </div>
        ))}
        {state.features.map((f) =>
          f.cells.map((c, i) => {
            const has = (dx: number, dy: number) =>
              featureAt.get(`${c.x + dx},${c.y + dy}`) === f.id;
            // one variant per garden (stable), phase varies per cell
            const seed = featureSeed(f.id, i);
            return (
              <div
                key={`${f.id}:${c.x},${c.y}`}
                className={`feature t${f.type}`}
                data-feature-id={f.id}
                style={{
                  transform: `translate(${c.x * cell}px, ${c.y * cell}px)`,
                  zIndex: 2 + c.y,
                }}
                role="img"
                aria-label={`${FEATURE_NAMES[f.type]} at column ${c.x + 1}, row ${c.y + 1}`}
              >
                <FeatureCell
                  type={f.type}
                  sides={{
                    n: has(0, -1),
                    s: has(0, 1),
                    e: has(1, 0),
                    w: has(-1, 0),
                  }}
                  seed={seed}
                />
              </div>
            );
          })
        )}
        {previews.map((p) => (
          <button
            key={`g${p.direction}`}
            className={`ghost ${hintDir === p.direction ? 'hinted' : ''}`}
            style={{ transform: `translate(${p.x * cell}px, ${p.y * cell}px)` }}
            onClick={() => selected && game.roll(selected, p.direction)}
            aria-label={`Roll ${DIR_NAME[p.direction]}; top face becomes ${p.top}`}
          >
            <DiePips face={p.top} ghost />
            <span className="ghost-num">{p.top}</span>
          </button>
        ))}
        {guide && (
          <div
            key={`hand-${guide.x},${guide.y}`}
            className="guide-hand"
            style={{
              transform: `translate(${guide.x * cell}px, ${guide.y * cell}px)`,
            }}
            aria-hidden="true"
          >
            <span>👆</span>
          </div>
        )}
        {state.dice.map((d) => {
          const t = top(d);
          const isSel = selected === d.id;
          const isMerging = merging.has(d.id);
          const rolling =
            lastRoll && lastRoll.dieId === d.id
              ? `roll-${lastRoll.direction} seq${lastRoll.seq % 2}`
              : '';
          return (
            <button
              key={d.id}
              className={`die ${isSel ? 'selected' : ''} ${isMerging ? `merging t${t}` : ''}`}
              style={{
                transform: `translate(${d.x * cell}px, ${d.y * cell}px)`,
                zIndex: 20 + d.y,
              }}
              onClick={() => game.tapDie(d.id)}
              aria-pressed={isSel}
              aria-label={`Die showing ${t} at column ${d.x + 1}, row ${d.y + 1}${isSel ? ', selected' : ''}${isMerging ? ', merging; tap to keep rolling' : ''}. Rolls up: ${DIRECTIONS.map((dir) => `${DIR_NAME[dir]} ${previewTop(d.orientation, dir)}`).join(', ')}`}
            >
              <span className={`die-inner ${rolling}`}>
                <DiePips face={t} />
                {/* what lands on top if this die rolls that way (its hidden sides, made visible) */}
                {DIRECTIONS.map((dir) => (
                  <span
                    key={dir}
                    className={`edge edge-${dir}`}
                    aria-hidden="true"
                  >
                    {previewTop(d.orientation, dir)}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
