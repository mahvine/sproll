import { useCallback, useEffect, useRef, useState } from 'react';
import {
  connectRealtime,
  context,
  disconnectRealtime,
} from '@devvit/web/client';
import { isLiveGrowth, liveChannel, type LiveGrowth } from '../../shared/api';

type Bubble = LiveGrowth & { key: number; left: number };

const SHOW_MS = 3600;
const MAX_BUBBLES = 4;

/**
 * Other players' gardens arriving live: when someone posts theirs, their
 * emoji floats up over the board with their name and score.
 */
export const LiveGrowths = () => {
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const counter = useRef(0);
  const add = useCallback((msg: LiveGrowth) => {
    const key = ++counter.current;
    const bubble: Bubble = { ...msg, key, left: key % 2 ? 34 : 66 };
    setBubbles((b) => [...b.slice(-(MAX_BUBBLES - 1)), bubble]);
    window.setTimeout(
      () => setBubbles((b) => b.filter((x) => x.key !== key)),
      SHOW_MS
    );
  }, []);
  // local dev only: window.dispatchEvent(new CustomEvent('sproll:live', { detail: {...} }))
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onLive = (e: Event) => {
      if (e instanceof CustomEvent && isLiveGrowth(e.detail)) add(e.detail);
    };
    window.addEventListener('sproll:live', onLive);
    return () => window.removeEventListener('sproll:live', onLive);
  }, [add]);
  useEffect(() => {
    let postId: string | undefined;
    try {
      postId = context.postId;
    } catch {
      postId = undefined; // local dev: no Reddit context
    }
    if (!postId) return;
    const channel = liveChannel(postId);
    let me: string | undefined;
    try {
      me = context.userId;
    } catch {
      me = undefined;
    }
    try {
      connectRealtime<LiveGrowth>({
        channel,
        onMessage: (msg) => {
          if (!isLiveGrowth(msg) || msg.t2 === me) return;
          add(msg);
        },
      });
    } catch (e) {
      console.warn('live updates unavailable', e);
      return;
    }
    return () => {
      try {
        disconnectRealtime(channel);
      } catch {
        /* already gone */
      }
    };
  }, [add]);
  if (bubbles.length === 0) return null;
  return (
    <div className="live-layer" aria-live="polite">
      {bubbles.map((b) => (
        <div key={b.key} className="live-bubble" style={{ left: `${b.left}%` }}>
          <span className="live-emoji" aria-hidden="true">
            {b.emoji}
          </span>
          <span className="live-who">
            u/{b.user} grew {b.emoji} · ★{b.score}
          </span>
        </div>
      ))}
    </div>
  );
};
