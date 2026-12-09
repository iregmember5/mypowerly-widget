import { useEffect, useState } from 'react';

// Held by the widget itself so a call survives closing the panel or changing screens.
const initial = { step: 'idle', startedAt: 0, duration: 0, muted: false, keypad: false, digits: '', rating: 0, name: '', phone: '', email: '', canCallBack: false };

export function useCallDemo() {
  const [state, setState] = useState(initial);
  const patch = changes => setState(current => ({ ...current, ...changes }));

  useEffect(() => {
    if (state.step !== 'connecting') return;
    const timer = setTimeout(() => setState(current => ({ ...current, step: 'active', startedAt: Date.now() })), 1500);
    return () => clearTimeout(timer);
  }, [state.step]);

  return {
    ...state,
    patch,
    live: state.step === 'connecting' || state.step === 'active',
    start: () => setState(({ name, phone, email, canCallBack }) => ({ ...initial, name, phone, email, canCallBack, step: 'connecting' })),
    end: () => setState(current => ({ ...current, step: 'rating', duration: secondsSince(current.startedAt) })),
    reset: () => setState(initial),
  };
}

export const secondsSince = startedAt => (startedAt ? Math.floor((Date.now() - startedAt) / 1000) : 0);

export const clock = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
