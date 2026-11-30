import { useCallback, useEffect, useState } from 'react';

export type Settings = { reducedMotion: boolean };

const KEY = 'sproll:settings';

const systemReduced = (): boolean => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

const load = (): Settings => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v: unknown = JSON.parse(raw);
      if (
        typeof v === 'object' &&
        v !== null &&
        'reducedMotion' in v &&
        typeof v.reducedMotion === 'boolean'
      )
        return { reducedMotion: v.reducedMotion };
    }
  } catch {
    /* storage may be unavailable */
  }
  return { reducedMotion: systemReduced() };
};

export const useSettings = () => {
  const [settings, setSettings] = useState<Settings>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
    document.documentElement.dataset.motion = settings.reducedMotion
      ? 'reduced'
      : 'full';
  }, [settings]);
  const toggleMotion = useCallback(
    () => setSettings((s) => ({ ...s, reducedMotion: !s.reducedMotion })),
    []
  );
  return { settings, toggleMotion };
};
