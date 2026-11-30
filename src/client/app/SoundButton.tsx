import { useEffect, useState } from 'react';
import { isSoundOn, onSoundChange, setSoundOn } from './sound';

/** Header toggle for music + sound effects (remembered per device). */
export const SoundButton = () => {
  const [on, setOn] = useState(isSoundOn);
  useEffect(() => {
    const off = onSoundChange(setOn);
    return () => {
      off();
    };
  }, []);
  return (
    <button
      className="icon-btn"
      onClick={() => setSoundOn(!on)}
      aria-label={on ? 'Mute sound' : 'Turn sound on'}
      aria-pressed={on}
    >
      {on ? '🔊' : '🔇'}
    </button>
  );
};
