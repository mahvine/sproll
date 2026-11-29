import './styles.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DiePips, FeatureArt } from './app/art';

const postDate = (): string | null => {
  const d = context.postData?.date;
  return typeof d === 'string' ? d : null;
};

export const Splash = () => {
  const date = postDate();
  return (
    <main className="splash">
      <div className="splash-art" aria-hidden="true">
        <span className="splash-die">
          <DiePips face={3} />
        </span>
        <span className="splash-plant">
          <FeatureArt type={3} seed={0.2} />
        </span>
        <span className="splash-die">
          <DiePips face={2} />
        </span>
        <span className="splash-plant">
          <FeatureArt type={2} seed={0.7} />
        </span>
      </div>
      <span className="wordmark big">SPROLL</span>
      <p className="tagline">Roll. Match. Grow.</p>
      <p className="muted">{date ? `Daily garden · ${date}` : 'A cozy daily dice garden'}</p>
      <button className="btn primary wide" onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}>
        Play
      </button>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
