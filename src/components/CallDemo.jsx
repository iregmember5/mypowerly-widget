import { useEffect, useState } from 'react';
import { clock } from '../lib/useCallDemo';
import { CallTimer } from './CallTimer';

const connectSteps = [
  { label: 'Requesting microphone access', icon: '🎤' },
  { label: 'Connecting to server', icon: '🔗' },
  { label: 'Preparing AI assistant', icon: '🤖' },
  { label: 'Almost ready', icon: '✨' },
];

function ConnectingSteps({ status, onCancel }) {
  const [visibleCount, setVisibleCount] = useState(1);

  useEffect(() => {
    if (visibleCount >= connectSteps.length) return;
    const timer = setTimeout(() => setVisibleCount(count => Math.min(count + 1, connectSteps.length)), 1200);
    return () => clearTimeout(timer);
  }, [visibleCount]);

  const currentLabel = status || connectSteps[Math.min(visibleCount - 1, connectSteps.length - 1)].label + '…';

  return (
    <div className="my-3 space-y-3">
      <div className="space-y-2 text-left">
        {connectSteps.map((step, index) => {
          const done = index < visibleCount - 1;
          const active = index === visibleCount - 1;
          const hidden = index >= visibleCount;
          return (
            <div
              key={step.label}
              className={'flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-all duration-500' + (hidden ? ' max-h-0 overflow-hidden opacity-0 py-0 px-3' : ' max-h-12 opacity-100') + (active ? ' bg-[#dbeafe] font-semibold text-[#0b1d51]' : done ? ' text-[#334155]' : '')}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center text-sm">
                {done ? (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#16a34a" /><path d="M5 8.5l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                ) : active ? (
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#0b3c81] border-t-transparent" />
                ) : (
                  <span className="text-sm opacity-40">{step.icon}</span>
                )}
              </span>
              <span>{step.label}</span>
            </div>
          );
        })}
      </div>
      <p role="status" className="sr-only">{currentLabel}</p>
      <button type="button" className={'min-h-9 text-sm font-medium underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b3c81]'} onClick={onCancel}>Cancel</button>
    </div>
  );
}

// Front-end preview of the AI receptionist call. No microphone is used and no call is placed.
const card = 'rounded-[14px] border border-[#4f8aaa] bg-[#e8f2fb] p-4 text-center';
const focus = ' focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b3c81]';
const primary = 'min-h-11 w-full rounded-lg bg-[#0b3c81] px-3 py-2.5 text-sm font-bold text-white hover:bg-[#082f67]' + focus;
const secondary = 'min-h-11 flex-1 rounded-lg border border-[#0b3c81] px-2 text-sm font-bold ' + focus;
const toggled = on => secondary + (on ? ' bg-[#0b3c81] text-white' : ' bg-white text-[#0b3c81]');
const input = 'w-full min-h-10 rounded-lg border border-[#334155] bg-white px-3 py-2 text-[15px] font-normal text-[#111a3a]' + focus;
const fields = [
  ['name', 'Your name', 'text', 'name', { maxLength: 100, pattern: '.*\\S.*', title: 'Enter your name' }],
  ['phone', 'Phone number', 'tel', 'tel', { maxLength: 24, pattern: '(?=(?:\\D*\\d){7})[0-9+\\(\\). \\-]+', title: 'Enter a phone number with at least 7 digits' }],
  ['email', 'Email address', 'email', 'email', { maxLength: 254 }],
];
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

const HANDOFF_LABEL = {
  requested: 'Connecting to the office…',
  ringing: 'Ringing the office…',
  connected: 'Connected to the office',
  unavailable: 'No one was available. You\u2019re back with the assistant.',
};

export function CallDemo({ call }) {
  const { step, startedAt, duration, muted, keypad, digits, rating, patch, start, real } = call;
  const handoff = call.officeHandoffStatus || 'idle';
  const showHandoffButton = real && call.officeHandoffAvailable && step === 'active' && handoff !== 'requested' && handoff !== 'ringing' && handoff !== 'connected';

  return (
    <div className={card + ' text-[#0b1d51]'}>
      {step === 'idle' && (
        <>
          <p className="mb-3 text-[14px] text-[#334155]">Talk to our assistant from your browser.</p>
          <button type="button" className={primary} onClick={() => patch({ step: 'consent' })}>Call now</button>
        </>
      )}

      {step === 'consent' && (
        <form className="space-y-3 text-left" onSubmit={event => { event.preventDefault(); start(); }}>
          <p className="text-center text-[16px] font-bold">Before you call</p>
          <p className="text-center text-[13px] text-[#334155]">You will be talking to an AI assistant. Your browser will ask to use your microphone.</p>
          {real && <p className="text-center text-[13px] text-[#334155]">The call is processed by AI, and a transcript and summary may be saved for the business.{call.privacyUrl && <> <a href={call.privacyUrl} target="_blank" rel="noopener noreferrer" className="font-bold underline">Privacy policy</a></>}</p>}
          {fields.map(([key, label, type, autoComplete, extra]) => (
            <label key={key} className="block space-y-1 text-[14px] font-bold">
              <span>{label} *</span>
              <input type={type} autoComplete={autoComplete} required {...extra} value={call[key]} onChange={event => patch({ [key]: event.target.value })} className={input} />
            </label>
          ))}
          {real && (
            <label className="flex items-start gap-2 text-[13px] leading-5 text-[#334155]">
              <input type="checkbox" required checked={call.aiConsent} onChange={event => patch({ aiConsent: event.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2b5a7d]" />
              <span>I agree that this call is handled by an AI assistant and may be recorded as text. *</span>
            </label>
          )}
          <label className="flex items-start gap-2 text-[13px] leading-5 text-[#334155]">
            <input type="checkbox" checked={call.canCallBack} onChange={event => patch({ canCallBack: event.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-[#2b5a7d]" />
            <span>You may call or email me back about this request.</span>
          </label>
          <button type="submit" className={primary}>Start call</button>
          <button type="button" className={'block w-full min-h-9 text-sm font-medium underline' + focus} onClick={call.reset}>Cancel</button>
        </form>
      )}

      {step === 'connecting' && (
        <ConnectingSteps status={call.status} onCancel={call.reset} />
      )}

      {step === 'active' && (
        <>
          <p role="status" className="text-[14px] font-bold">{handoff === 'connected' ? 'Connected to the office' : muted ? 'You are muted' : 'In call'}</p>
          <p className="text-[28px] font-bold"><CallTimer startedAt={startedAt} /></p>
          <div aria-hidden="true" className="my-3 flex h-8 items-center justify-center gap-1">
            {[14, 24, 32, 20, 28, 16, 22].map((height, index) => (
              <span key={index} className={'w-1.5 rounded-full bg-[#0b3c81] ' + (muted ? 'opacity-30' : 'animate-pulse')} style={{ height: muted ? 6 : height, animationDelay: `${index * 120}ms` }} />
            ))}
          </div>
          {HANDOFF_LABEL[handoff] && (
            <p role="status" aria-live="polite" className={'mb-3 text-[13px] font-semibold ' + (handoff === 'connected' ? 'text-green-700' : handoff === 'unavailable' ? 'text-amber-700' : 'text-[#334155] animate-pulse')}>
              {HANDOFF_LABEL[handoff]}
            </p>
          )}
          {keypad && (
            <div className="mb-3">
              <p className="mb-2 min-h-5 break-all text-sm tabular-nums">{digits}</p>
              <div className="mx-auto grid max-w-[13rem] grid-cols-3 gap-2">
                {keys.map(key => (
                  <button key={key} type="button" className={toggled(false)} onClick={() => patch({ digits: digits + key })}>{key}</button>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <button type="button" aria-pressed={muted} className={toggled(muted)} onClick={() => patch({ muted: !muted })}>{muted ? 'Unmute' : 'Mute'}</button>
              {!real && <button type="button" aria-pressed={keypad} className={toggled(keypad)} onClick={() => patch({ keypad: !keypad })}>Keypad</button>}
              <button type="button" className={'min-h-11 flex-1 rounded-lg bg-red-700 px-2 text-sm font-bold text-white hover:bg-red-800' + focus} onClick={call.end}>End</button>
            </div>
            {showHandoffButton && (
              <button type="button" className={'min-h-11 w-full rounded-lg border-2 border-[#0b3c81] bg-white px-3 py-2.5 text-sm font-bold text-[#0b3c81] hover:bg-blue-50' + focus} onClick={call.requestHandoff}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5 inline-block align-[-3px]"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                Talk to a person
              </button>
            )}
          </div>
        </>
      )}

      {real && step === 'error' && (
        <>
          <p role="alert" className="my-2 text-[15px] font-bold text-red-800">{call.message || 'The call could not be connected.'}</p>
          <button type="button" className={primary} onClick={() => { call.reset(); patch({ step: 'consent' }); }}>Try again</button>
          <button type="button" className={'mt-2 min-h-9 text-sm font-medium underline' + focus} onClick={call.reset}>Close</button>
        </>
      )}

      {step === 'rating' && (
        <>
          <p className="text-[16px] font-bold">How was the call?</p>
          <p className="text-[13px] text-[#334155]">Call length {clock(duration)}</p>
          <div className="my-3 flex justify-center gap-1">
            {[1, 2, 3, 4, 5].map(star => (
              <button key={star} type="button" aria-label={`${star} out of 5`} aria-pressed={rating === star} className={'h-10 w-10 text-[28px] leading-none ' + (star <= rating ? 'text-[#f5a623]' : 'text-[#94a3b8]') + focus} onClick={() => patch({ rating: star })}>★</button>
            ))}
          </div>
          <button type="button" className={primary + ' disabled:opacity-50'} disabled={!rating} onClick={() => patch({ step: 'done' })}>Send rating</button>
          <button type="button" className={'mt-2 min-h-9 text-sm font-medium underline' + focus} onClick={call.reset}>Skip</button>
        </>
      )}

      {step === 'done' && (
        <>
          <p role="status" className="my-2 text-[16px] font-bold">{real ? 'The call has ended.' : 'Thank you!'}</p>
          {real && call.canCallBack && !call.notice && <button type="button" className={secondary + ' mb-2 w-full'} onClick={call.withdrawCallback}>Do not call or email me back</button>}
          {real && call.notice && <p role="status" className="mb-2 text-[13px] text-[#334155]">{call.notice}</p>}
          <button type="button" className={primary} onClick={call.reset}>Done</button>
        </>
      )}

      {!real && <p className="mt-3 text-[12px] text-[#334155]">Demo only. No call is placed and nothing is sent.</p>}
    </div>
  );
}
