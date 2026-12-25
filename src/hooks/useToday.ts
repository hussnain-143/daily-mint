import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { todayIso } from '@/services/finance/dates';

export interface Clock {
  /** Today's local date, ISO. */
  today: string;
  /** Local hour, 0–23, for the greeting. */
  hour: number;
}

function now(): Clock {
  return { today: todayIso(), hour: new Date().getHours() };
}

/**
 * A date that moves.
 *
 * Screens used to capture `todayIso()` once at mount, so an app left open
 * across midnight kept reporting, scheduling and greeting against the old
 * day until it was killed. This re-reads the clock whenever the app returns
 * to the foreground and once a minute while it is in front, and only
 * publishes a change when the date or hour actually differs — so nothing
 * downstream re-renders on the ticks themselves.
 */
export function useToday(): Clock {
  const [clock, setClock] = useState<Clock>(now);

  useEffect(() => {
    const check = () => {
      const next = now();
      setClock((prev) => (prev.today === next.today && prev.hour === next.hour ? prev : next));
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    const timer = setInterval(check, 60_000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  return clock;
}
