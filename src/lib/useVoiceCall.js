import { useEffect, useMemo, useRef, useState } from 'react';
import { getEmbeddingOrigin } from './embeddingOrigin.js';
import { useCallDemo } from './useCallDemo.js';

// Real calls are placed by voice-bridge.js in the customer's page, because the backend only accepts
// the registered website as the browser Origin. This hook only sends commands and shows the status.
// Nothing sensitive (tokens, tickets, audio) ever crosses this boundary.
const CONNECTING = ['microphone', 'preparing', 'connecting'];
const STATUS = {
  microphone: 'Allow microphone access in your browser…',
  preparing: 'Getting ready…',
  connecting: 'Connecting…',
};

const isEmbedded = () => window.parent !== window;

export function isVoiceMessage(data) {
  return Boolean(data) && typeof data === 'object' && typeof data.type === 'string' && data.type.startsWith('VOICE_');
}

export function stepFor(phase, local) {
  if (CONNECTING.includes(phase)) return 'connecting';
  if (phase === 'live') return 'active';
  if (phase === 'ended') return 'done';
  if (phase === 'error') return 'error';
  return local;
}

/** On a real website: the bridge. Opened directly (local development): the demo. */
export function useCall() {
  const demo = useCallDemo();
  const real = useVoiceCall(isEmbedded());
  return real ?? demo;
}

function useVoiceCall(active) {
  const [parentOrigin, setParentOrigin] = useState(null);
  const [config, setConfig] = useState({ enabled: false, privacyUrl: '', officeHandoffAvailable: false });
  const [bridge, setBridge] = useState({ phase: 'idle', message: '', startedAt: 0, muted: false, officeHandoffStatus: 'idle' });
  const [local, setLocal] = useState('idle');
  const [form, setForm] = useState({ name: '', phone: '', email: '', canCallBack: false, aiConsent: false });
  const [notice, setNotice] = useState('');
  const origin = useRef(null);

  useEffect(() => {
    if (!active) return undefined;
    let live = true;
    getEmbeddingOrigin().then(value => {
      if (!live) return;
      origin.current = value;
      setParentOrigin(value);
    });
    return () => { live = false; };
  }, [active]);

  useEffect(() => {
    if (!active || !parentOrigin) return undefined;
    const onMessage = event => {
      if (event.source !== window.parent || event.origin !== parentOrigin || !isVoiceMessage(event.data)) return;
      const data = event.data;
      if (data.type === 'VOICE_CONFIG') {
        setConfig({ enabled: data.enabled === true, privacyUrl: typeof data.privacyUrl === 'string' ? data.privacyUrl : '', officeHandoffAvailable: data.officeHandoffAvailable === true });
      } else if (data.type === 'VOICE_STATE' && typeof data.phase === 'string') {
        setBridge({ phase: data.phase, message: typeof data.message === 'string' ? data.message : '', startedAt: Number(data.startedAt) || 0, muted: data.muted === true, officeHandoffStatus: typeof data.officeHandoffStatus === 'string' ? data.officeHandoffStatus : 'idle' });
      } else if (data.type === 'VOICE_NOTICE' && typeof data.text === 'string') {
        setNotice(data.text);
      }
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: 'VOICE_CONFIG_REQUEST' }, parentOrigin);
    return () => window.removeEventListener('message', onMessage);
  }, [active, parentOrigin]);

  const send = payload => {
    if (origin.current) window.parent.postMessage(payload, origin.current);
  };

  return useMemo(() => {
    if (!active) return null;
    const step = stepFor(bridge.phase, local);
    const reset = () => {
      send({ type: 'VOICE_END' });
      setLocal('idle');
      setNotice('');
      setForm(current => ({ ...current, aiConsent: false }));
    };
    return {
      real: true,
      enabled: config.enabled,
      privacyUrl: config.privacyUrl,
      step,
      status: STATUS[bridge.phase] || bridge.message,
      message: bridge.message,
      notice,
      startedAt: bridge.startedAt,
      duration: 0,
      muted: bridge.muted,
      keypad: false,
      digits: '',
      rating: 0,
      ...form,
      live: step === 'connecting' || step === 'active',
      patch: changes => {
        if ('muted' in changes) send({ type: 'VOICE_MUTE', muted: changes.muted === true });
        const { step: next, muted, keypad, digits, rating, ...fields } = changes;
        if (typeof next === 'string') setLocal(next);
        if (Object.keys(fields).length) setForm(current => ({ ...current, ...fields }));
      },
      start: () => {
        if (!form.aiConsent) return;
        setNotice('');
        send({
          type: 'VOICE_START',
          aiConsent: true,
          contact: { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), callbackPermission: form.canCallBack },
        });
      },
      end: () => send({ type: 'VOICE_END' }),
      reset,
      withdrawCallback: () => send({ type: 'VOICE_WITHDRAW_CALLBACK' }),
      officeHandoffAvailable: config.officeHandoffAvailable,
      officeHandoffStatus: bridge.officeHandoffStatus,
      requestHandoff: () => send({ type: 'VOICE_OFFICE_HANDOFF' }),
    };
  }, [active, bridge, config, form, local, notice]);
}
