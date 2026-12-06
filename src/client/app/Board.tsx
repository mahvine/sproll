import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { FEATURE_NAMES } from '../../shared/engine/ruleset';
import { top } from '../../shared/engine/engine';
import {
  DIRECTIONS,
  faceAngle,
  previewTop,
  rotate,
} from '../../shared/engine/orientation';
import type { Direction } from '../../shared/engine/types';
import {
  CellDecor,
  DiePips,
  FeatureCell,
  BlastMark,
  GooTile,
  IceTile,
  MudTile,
  RockArt,
} from './art';
import { featureSeed, seedOf } from './seed';
import { rollDuration, type Game } from './useGame';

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
    // Size once, then only when the window itself changes (resize/rotate).
    // Watching the container made the board zoom whenever the top bar's
    // height changed (a counter gaining a digit, goal chips re-wrapping).
    measure();
    const fonts = (
      document as Document & { fonts?: { ready: Promise<unknown> } }
    ).fonts;
    void fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [cols, rows]);
  return { ref, cell };
};

export type Slot = { x: number; y: number; width: number; height: number };

/** Screen px of wooden frame + mat drawn around a framed board. */
const FRAME_PX = 20;

/** How to move and scale the board (centred in its wrapper) to sit inside `slot`. */
const useFrameFit = (
  wrap: RefObject<HTMLDivElement | null>,
  slot: Slot | null,
  boardW: number,
  boardH: number
) => {
  const [fit, setFit] = useState<{ dx: number; dy: number; s: number } | null>(
    null
  );
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!slot || !el) return;
    // measured on the next frame (also lets the zoom start from where it was)
    const id = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const s = Math.min(
        1,
        (slot.width - 2 * FRAME_PX) / boardW,
        (slot.height - 2 * FRAME_PX) / boardH
      );
      setFit({
        s: Math.max(0.2, s),
        dx: slot.x + slot.width / 2 - (r.left + r.width / 2),
        dy: slot.y + slot.height / 2 - (r.top + r.height / 2),
      });
    });
    return () => cancelAnimationFrame(id);
  }, [wrap, slot, boardW, boardH]);
  return slot ? fit : null;
};

/** A lone ground tile, joined to nothing. */
const ALONE = { n: false, s: false, e: false, w: false };

/** Which neighbours of `c` are in `cells` (so the patch joins them). */
const joined = (
  cells: readonly { x: number; y: number }[] | undefined,
  c: { x: number; y: number }
) => {
  const has = (dx: number, dy: number) =>
    cells?.some((o) => o.x === c.x + dx && o.y === c.y + dy) ?? false;
  return { n: has(0, -1), s: has(0, 1), e: has(1, 0), w: has(-1, 0) };
};

export const Board = ({
  game,
  guide = null,
  celebrate = false,
  dieEmoji = null,
  sprout = null,
  frame = null,
}: {
  game: Game;
  guide?: { x: number; y: number } | null;
  celebrate?: boolean;
  /** Finished garden: leftover dice show this emoji instead of pips. */
  dieEmoji?: string | null;
  /** No dice left over: the one cell where the emoji sprouts instead. */
  sprout?: { x: number; y: number } | null;
  /**
   * Results card open: scale and slide the live board into this screen
   * rectangle, hung in a wooden frame with a plaque, everything else dimmed.
   */
  frame?: { slot: Slot; plaque: string } | null;
}) => {
  const { puzzle, state, previews, selected, pending, hint, lastRoll } = game;
  const { ref, cell } = useCellSize(puzzle.width, puzzle.height);
  // the roll whose tumble has finished (its old face is gone)
  const [settledRoll, setSettledRoll] = useState(0);
  const boardW = cell * puzzle.width + 6;
  const boardH = cell * puzzle.height + 6;
  const fit = useFrameFit(ref, frame?.slot ?? null, boardW, boardH);
  const merging = new Set(pending.flatMap((g) => g.dieIds));
  const hintDir = hint?.kind === 'roll' ? hint.direction : null;
  // a ghost is drawn exactly as the die will look after that roll (face turn + leaf)
  const selectedDie = state.dice.find((d) => d.id === selected);
  const ghostAngle = (dir: Direction) =>
    selectedDie ? faceAngle(rotate(selectedDie.orientation, dir)) : undefined;
  const style = {
    '--cell': `${cell}px`,
    // + 6: the 3px border sits outside the cell grid (box-sizing: border-box)
    width: boardW,
    height: boardH,
    ...(fit
      ? {
          '--s': fit.s,
          transform: `translate(${fit.dx}px, ${fit.dy}px) scale(${fit.s})`,
        }
      : {}),
  } as CSSProperties;
  // ground of one kind joins up across neighbouring cells (like the gardens)
  const liveGoo = puzzle.fireCells?.filter(
    (c) => !state.burned?.some((b) => b.x === c.x && b.y === c.y)
  );
  const featureAt = new Map<string, string>();
  for (const f of state.features)
    for (const c of f.cells) featureAt.set(`${c.x},${c.y}`, f.id);

  return (
    <div className="board-wrap" ref={ref}>
      {fit && (
        <div
          className="frame-dim"
          style={
            {
              width: boardW,
              height: boardH,
              left: `calc(50% - ${boardW / 2}px)`,
              top: `calc(50% - ${boardH / 2}px)`,
              '--s': fit.s,
              transform: `translate(${fit.dx}px, ${fit.dy}px) scale(${fit.s})`,
            } as CSSProperties
          }
        />
      )}
      {fit && frame && (
        <span
          className="plaque"
          style={{
            left: `calc(50% + ${fit.dx}px)`,
            top: `calc(50% + ${fit.dy + (boardH * fit.s) / 2 + 8}px)`,
          }}
        >
          {frame.plaque}
        </span>
      )}
      <div
        className={`board ${fit ? 'framed' : ''} ${game.moving ? 'moving' : ''} ${game.bump % 2 ? 'bump-a' : game.bump > 0 ? 'bump-b' : ''} ${celebrate ? 'celebrate' : ''}`}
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
        {puzzle.iceCells?.map((c) => (
          <div
            key={`i${c.x},${c.y}`}
            className="ice"
            style={{ transform: `translate(${c.x * cell}px, ${c.y * cell}px)` }}
            role="img"
            aria-label={`Ice at column ${c.x + 1}, row ${c.y + 1}: dice slide across`}
          >
            <IceTile
              seed={seedOf(`ice:${c.x},${c.y}`)}
              sides={joined(puzzle.iceCells, c)}
              grass={(c.x + c.y) % 2 === 0 ? 'a' : 'b'}
            />
          </div>
        ))}
        {puzzle.mudCells?.map((c) => {
          return (
            <div
              key={`m${c.x},${c.y}`}
              className="ground mud"
              style={{
                transform: `translate(${c.x * cell}px, ${c.y * cell}px)`,
              }}
              role="img"
              aria-label={`Mud at column ${c.x + 1}, row ${c.y + 1}: sticky`}
            >
              <MudTile
                seed={seedOf(`mud:${c.x},${c.y}`)}
                sides={joined(puzzle.mudCells, c)}
                grass={(c.x + c.y) % 2 === 0 ? 'a' : 'b'}
              />
            </div>
          );
        })}
        {puzzle.fireCells?.map((c) => {
          const out = state.burned?.some((b) => b.x === c.x && b.y === c.y);
          return (
            <div
              key={`f${c.x},${c.y}`}
              className={`ground ${out ? 'blast' : 'goo'}`}
              style={{
                transform: `translate(${c.x * cell}px, ${c.y * cell}px)`,
              }}
              role="img"
              aria-label={
                out
                  ? `Blast mark at column ${c.x + 1}, row ${c.y + 1}`
                  : `Goo at column ${c.x + 1}, row ${c.y + 1}: burns dice`
              }
            >
              {out ? (
                <BlastMark />
              ) : (
                <GooTile
                  seed={seedOf(`goo:${c.x},${c.y}`)}
                  sides={joined(liveGoo, c)}
                  grass={(c.x + c.y) % 2 === 0 ? 'a' : 'b'}
                />
              )}
            </div>
          );
        })}
        {lastRoll?.burnedAt && (
          // the goo burns the die: it fizzes and chars, shudders, then pops
          // in a flash with debris; the blast mark is left behind
          <div
            key={`blast${lastRoll.seq}`}
            className="blast-fx"
            style={{
              transform: `translate(${lastRoll.burnedAt.x * cell}px, ${lastRoll.burnedAt.y * cell}px)`,
            }}
            aria-hidden="true"
          >
            <span className="blast-pool">
              <GooTile
                seed={seedOf(
                  `goo:${lastRoll.burnedAt.x},${lastRoll.burnedAt.y}`
                )}
                sides={ALONE}
                grass={
                  (lastRoll.burnedAt.x + lastRoll.burnedAt.y) % 2 === 0
                    ? 'a'
                    : 'b'
                }
              />
            </span>
            <span className="blast-die">
              <DiePips
                face={rotate(lastRoll.from, lastRoll.direction)[0]}
                angle={faceAngle(rotate(lastRoll.from, lastRoll.direction))}
              />
            </span>
            <span className="blast-flash" />
            {[0, 1, 2, 3, 4, 5].map((k) => (
              <span key={k} className={`blast-bit-fx b${k}`} />
            ))}
            <span className="blast-smoke" />
          </div>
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
            key={`g${p.direction}-${lastRoll?.dieId === selected ? lastRoll?.seq : 0}`}
            className={`ghost ${hintDir === p.direction ? 'hinted' : ''} ${lastRoll?.dieId === selected ? 'after-roll' : ''} ${p.burns ? 'burns' : ''} ${p.sticks ? 'sticks' : ''}`}
            // the ghost sits next to the die even on ice; the roll shows the slide
            style={{
              transform: `translate(${p.step.x * cell}px, ${p.step.y * cell}px)`,
            }}
            onClick={() => selected && game.roll(selected, p.direction)}
            aria-label={`Roll ${DIR_NAME[p.direction]}; ${p.burns ? 'the die burns up in the goo' : `top face becomes ${p.top}${p.sticks ? ', stuck in mud' : ''}`}`}
          >
            <DiePips face={p.top} ghost angle={ghostAngle(p.direction)} />
            <span className="ghost-num">{p.burns ? '☠' : p.top}</span>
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
        {sprout && dieEmoji && (
          <div
            className="sprout-spot"
            style={{
              transform: `translate(${sprout.x * cell}px, ${sprout.y * cell}px)`,
              zIndex: 20 + sprout.y,
            }}
            role="img"
            aria-label={`${dieEmoji} growing at column ${sprout.x + 1}, row ${sprout.y + 1}`}
          >
            <span key={`grow-${dieEmoji}`} className="die-inner die-emoji">
              <span className="sprout-seed">🌱</span>
              <span className="sprout-bloom">{dieEmoji}</span>
            </span>
          </div>
        )}
        {state.dice.map((d, i) => {
          const t = top(d);
          const isSel = selected === d.id;
          const isMerging = merging.has(d.id);
          const tumble = lastRoll && lastRoll.dieId === d.id ? lastRoll : null;
          // stuck in mud: it sinks a little (drawn smaller), see .die.stuck
          const stuck =
            puzzle.mudCells?.some((c) => c.x === d.x && c.y === d.y) ?? false;
          return (
            <button
              key={d.id}
              className={`die ${isSel ? 'selected' : ''} ${isMerging ? `merging t${t}` : ''} ${stuck ? 'stuck' : ''}`}
              style={{
                transform: `translate(${d.x * cell}px, ${d.y * cell}px)`,
                zIndex: 20 + d.y,
                // a slide on ice: a longer glide that eases out
                ...(tumble && tumble.cells > 1
                  ? {
                      transitionDuration: `${rollDuration(tumble.cells)}ms`,
                      transitionTimingFunction:
                        'cubic-bezier(0.3, 0.55, 0.25, 1)',
                    }
                  : {}),
              }}
              onClick={() => game.tapDie(d.id)}
              aria-pressed={isSel}
              aria-label={`Die showing ${t} at column ${d.x + 1}, row ${d.y + 1}${isSel ? ', selected' : ''}${isMerging ? ', merging; tap to keep rolling' : ''}. Rolls up: ${DIRECTIONS.map((dir) => `${DIR_NAME[dir]} ${previewTop(d.orientation, dir)}`).join(', ')}`}
            >
              {/* stays mounted across rolls, so sinking into mud animates */}
              <span className="die-sink">
                {dieEmoji ? (
                  // sprouts: a seedling pops up, then the chosen emoji (one die after another)
                  <span
                    key={`grow-${dieEmoji}`}
                    className="die-inner die-emoji"
                    style={{ '--i': i } as CSSProperties}
                    aria-hidden="true"
                  >
                    <span className="sprout-seed">🌱</span>
                    <span className="sprout-bloom">{dieEmoji}</span>
                  </span>
                ) : tumble ? (
                  // cube roll: the old top face tips over the leading edge while the new one rolls up
                  <span
                    key={`roll${tumble.seq}`}
                    className={`die-inner tumble tumble-${tumble.direction}`}
                  >
                    {/* once the tumble ends the old face is removed, not just
                        faded: phones could still draw it as a flap (worst on
                        upward rolls, when the merge glow animates the die) */}
                    {settledRoll !== tumble.seq && (
                      <span className="face face-old">
                        <DiePips
                          face={tumble.from[0]}
                          angle={faceAngle(tumble.from)}
                          shadow
                        />
                      </span>
                    )}
                    <span
                      className="face face-new"
                      onAnimationEnd={() => setSettledRoll(tumble.seq)}
                    >
                      <DiePips
                        face={t}
                        angle={faceAngle(d.orientation)}
                        shadow
                      />
                    </span>
                  </span>
                ) : (
                  <span className="die-inner">
                    <DiePips face={t} angle={faceAngle(d.orientation)} shadow />
                  </span>
                )}
              </span>
              {tumble && tumble.cells > 1 && (
                // ice: speed lines and sparkles trail behind the sliding die
                <span
                  key={`trail${tumble.seq}`}
                  className={`slide-trail trail-${tumble.direction}`}
                  style={{
                    animationDuration: `${rollDuration(tumble.cells)}ms`,
                  }}
                  aria-hidden="true"
                />
              )}
              {stuck && tumble && (
                // it just landed in the mud: a splash of droplets
                <span
                  key={`splash${tumble.seq}`}
                  className="mud-splash-fx"
                  aria-hidden="true"
                >
                  {[0, 1, 2, 3, 4].map((k) => (
                    <span key={k} className={`drop d${k}`} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
