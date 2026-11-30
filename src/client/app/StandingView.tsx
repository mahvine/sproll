import type { Standing } from '../../shared/standing';

/**
 * Percentile view for busy puzzles: your standing in words plus a small score
 * distribution with your bar highlighted (a top list would be mostly ties).
 */
export const StandingView = ({ s }: { s: Standing }) => {
  const max = Math.max(...s.bins.map((b) => b.count), 1);
  return (
    <div
      className="standing"
      aria-label={`Top ${s.topPct}% of ${s.total} gardeners; you beat ${s.beatPct}%`}
    >
      <p className="standing-top">
        🏅 Top {s.topPct}%{' '}
        <span className="muted">of {s.total.toLocaleString()} gardeners</span>
      </p>
      <p className="muted standing-sub">
        You beat {s.beatPct}%
        {s.tiedWithYou > 0 &&
          ` · you + ${s.tiedWithYou.toLocaleString()} others share this score`}
      </p>
      <div className="hist" aria-hidden="true">
        {s.bins.map((b, i) => (
          <div
            key={i}
            className={`hist-bar ${b.mine ? 'mine' : ''}`}
            style={{ height: `${Math.max(6, (b.count / max) * 100)}%` }}
          >
            {b.mine && <span className="hist-you">you</span>}
          </div>
        ))}
      </div>
      <div className="hist-axis muted" aria-hidden="true">
        <span>★{s.bins[0]?.from}</span>
        <span>★{s.bins.at(-1)?.to}</span>
      </div>
    </div>
  );
};
