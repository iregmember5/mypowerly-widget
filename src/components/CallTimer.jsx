import { useEffect, useState } from 'react';
import { clock, secondsSince } from '../lib/useCallDemo';

// Ticks on its own so the rest of the widget does not re-render every second.
export function CallTimer({ startedAt }) {
  const [, tick] = useState(0);

  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => tick(value => value + 1), 500);
    return () => clearInterval(timer);
  }, [startedAt]);

  return <span className="tabular-nums">{clock(secondsSince(startedAt))}</span>;
}
