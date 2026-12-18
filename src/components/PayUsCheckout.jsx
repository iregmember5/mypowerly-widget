import { useEffect, useRef, useState } from 'react';
import { buildPayUsUrl, readPayUsMessage } from '../lib/payUs';

const LOAD_TIMEOUT_MS = 15000;

/** The owner's hosted Pay What You Want checkout, shown inside the Pay Us panel. */
export default function PayUsCheckout({ widget }) {
  const frameRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [phase, setPhase] = useState('ready'); // ready | processing | paid
  const [height, setHeight] = useState(560);
  const [attempt, setAttempt] = useState(0);
  const url = buildPayUsUrl(widget);

  useEffect(() => {
    setStatus('loading');
    setPhase('ready');
    const timer = setTimeout(() => setStatus(current => (current === 'loading' ? 'error' : current)), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [url, attempt]);

  useEffect(() => {
    const onMessage = event => {
      const message = readPayUsMessage(event, frameRef.current?.contentWindow);
      if (!message) return;
      if (message.type === 'resize') setHeight(message.height);
      if (message.type === 'payment_processing') setPhase('processing');
      if (message.type === 'payment_ready') setPhase('ready');
      if (message.type === 'payment_succeeded') setPhase('paid');
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  if (!url) return null;

  return (
    <div className="relative w-full">
      {status === 'loading' && (
        <p role="status" className="absolute inset-0 grid place-content-center text-sm text-gray-600">Loading secure checkout…</p>
      )}
      {status === 'error' && (
        <div role="alert" className="space-y-3 px-2 py-8 text-center text-sm text-gray-700">
          <p>The payment page couldn’t be loaded.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" onClick={() => setAttempt(count => count + 1)} className="rounded-lg bg-[#0b3c81] px-3 py-2 font-bold text-white hover:bg-[#082f67]">Try again</button>
            <a href={url.replace('&embed=1', '')} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#0b3c81] px-3 py-2 font-bold text-[#0b3c81]">Open in a new tab</a>
          </div>
        </div>
      )}
      {phase === 'processing' && (
        <p role="status" className="mb-2 rounded-lg bg-[#e8f2fb] px-3 py-2 text-center text-[13px] text-[#0b1d51]">Processing your payment. Please keep this window open.</p>
      )}
      {phase === 'paid' && (
        <p role="status" className="mb-2 rounded-lg bg-[#e7f6ec] px-3 py-2 text-center text-[13px] font-semibold text-[#14532d]">Thank you. Your payment was received.</p>
      )}
      <iframe
        key={attempt}
        ref={frameRef}
        src={url}
        title="Pay Us secure checkout"
        onLoad={() => setStatus('ready')}
        allow="payment"
        referrerPolicy="strict-origin-when-cross-origin"
        style={{ width: '100%', height, border: 'none', display: status === 'error' ? 'none' : 'block', background: 'transparent' }}
      />
    </div>
  );
}
