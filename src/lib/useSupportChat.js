import { useCallback, useEffect, useRef, useState } from 'react';
import { getEmbeddingOrigin } from './embeddingOrigin.js';

// Real Support Chat requests are made by chat-bridge.js in the customer's page, because the API only
// accepts the registered website as the browser Origin. This hook only sends commands and shows the
// transcript. No token crosses this boundary.

export const isChatMessage = data =>
  Boolean(data) && typeof data === 'object' && typeof data.type === 'string' && data.type.startsWith('CHAT_');

const SENDERS = ['visitor', 'ai', 'agent', 'system'];
const text = value => (typeof value === 'string' ? value : '');

/** Keeps only the fields the screen uses, as plain strings, so nothing from the page can inject markup. */
export function readChatState(data) {
  const messages = Array.isArray(data?.messages) ? data.messages : [];
  return {
    started: data?.started === true,
    status: text(data?.status),
    ticketReference: text(data?.ticketReference),
    agentName: text(data?.agentName),
    busy: data?.busy === true,
    handingOff: data?.handingOff === true,
    error: text(data?.error),
    messages: messages
      .filter(message => message && typeof message === 'object' && text(message.text))
      .map(message => ({
        id: text(message.id) || text(message.clientId),
        sender: SENDERS.includes(message.sender) ? message.sender : 'ai',
        text: text(message.text),
        authorName: text(message.authorName),
        pending: message.pending === true,
      })),
  };
}

const EMPTY = { started: false, status: '', ticketReference: '', agentName: '', busy: false, handingOff: false, error: '', messages: [] };

/** Null when not embedded or Support Chat is off for this site: the caller shows the preview chat. */
export function useSupportChat(visible) {
  const embedded = window.parent !== window;
  const [parentOrigin, setParentOrigin] = useState(null);
  const [config, setConfig] = useState({ enabled: false, greeting: '' });
  const [state, setState] = useState(EMPTY);
  const origin = useRef(null);

  useEffect(() => {
    if (!embedded) return undefined;
    let live = true;
    getEmbeddingOrigin().then(value => {
      if (!live) return;
      origin.current = value;
      setParentOrigin(value);
    });
    return () => { live = false; };
  }, [embedded]);

  useEffect(() => {
    if (!parentOrigin) return undefined;
    const onMessage = event => {
      if (event.source !== window.parent || event.origin !== parentOrigin || !isChatMessage(event.data)) return;
      if (event.data.type === 'CHAT_CONFIG') setConfig({ enabled: event.data.enabled === true, greeting: text(event.data.greeting) });
      else if (event.data.type === 'CHAT_STATE') setState(readChatState(event.data));
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: 'CHAT_CONFIG_REQUEST' }, parentOrigin);
    return () => window.removeEventListener('message', onMessage);
  }, [parentOrigin]);

  // The page's chat bridge may load after this frame, or its first answer may be lost: ask again until it answers.
  useEffect(() => {
    if (!parentOrigin || config.enabled) return undefined;
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries > 10) clearInterval(timer);
      else window.parent.postMessage({ type: 'CHAT_CONFIG_REQUEST' }, parentOrigin);
    }, 2000);
    return () => clearInterval(timer);
  }, [parentOrigin, config.enabled]);

  const send = useCallback(payload => {
    if (origin.current) window.parent.postMessage(payload, origin.current);
  }, []);

  // The bridge polls fast only while the visitor is looking at the chat.
  useEffect(() => {
    if (!config.enabled) return undefined;
    send({ type: 'CHAT_ACTIVE', active: visible });
    return undefined;
  }, [config.enabled, visible, send]);

  if (!embedded || !config.enabled) return null;
  return {
    ...state,
    greeting: config.greeting,
    sendMessage: value => send({ type: 'CHAT_SEND', text: value }),
    requestPerson: () => send({ type: 'CHAT_HANDOFF' }),
    startNew: () => send({ type: 'CHAT_NEW' }),
  };
}
