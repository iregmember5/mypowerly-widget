import { useEffect, useRef, useState } from 'react';
import { WidgetBrandAvatar } from './PartnerLogos';

/** What the visitor sees above the input for each conversation state. */
function statusBanner(chat) {
  switch (chat.status) {
    case 'waiting_agent':
      return { tone: 'wait', text: 'Connecting you with a person. Please stay on this page, this usually takes under a minute.' };
    case 'human_active':
      return { tone: 'live', text: `You're chatting with ${chat.agentName || 'a member of our team'}.` };
    case 'ticketed':
      return {
        tone: 'ticket',
        text: `No one could join right now, so we've saved your request${chat.ticketReference ? ` as ticket ${chat.ticketReference}` : ''}. The team's reply will appear in this chat.`,
      };
    case 'closed':
      return { tone: 'closed', text: 'This chat is closed. Send a message to start a new one.' };
    default:
      return null;
  }
}

const BANNER_STYLES = {
  wait: 'border-amber-200 bg-amber-50 text-amber-900',
  live: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  ticket: 'border-blue-200 bg-blue-50 text-blue-900',
  closed: 'border-slate-200 bg-slate-50 text-slate-700',
};

function Bubble({ message, siteName }) {
  if (message.sender === 'visitor') {
    return (
      <p className={`ms-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-xl bg-[#07317b] px-4 py-3 text-[12px] font-medium leading-snug text-white shadow-sm ${message.pending ? 'opacity-60' : ''}`}>
        {message.text}
        {message.pending && <span className="sr-only"> (sending)</span>}
      </p>
    );
  }
  if (message.sender === 'system') {
    return <p className="mx-auto max-w-[90%] text-center text-[11px] text-slate-500">{message.text}</p>;
  }
  const isAgent = message.sender === 'agent';
  const name = isAgent ? message.authorName || 'Support team' : `${siteName} assistant`;
  return (
    <div className="flex items-start gap-2">
      {isAgent ? (
        <span aria-hidden="true" className="mt-5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-emerald-500 bg-emerald-50 text-sm font-bold text-emerald-800">
          {name.slice(0, 1).toUpperCase()}
        </span>
      ) : (
        <WidgetBrandAvatar className="mt-5 h-10 w-10 border-2 border-[#e2a51b] p-1" />
      )}
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-[12px] font-bold">
          {name}
          {isAgent && <span className="ms-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">Person</span>}
        </p>
        <p className={`whitespace-pre-wrap break-words rounded-2xl rounded-tl-sm px-3 py-3 text-[12px] leading-[1.5] ${isAgent ? 'bg-emerald-50' : 'bg-gradient-to-br from-[#eef6ff] to-[#d9ebf8]'}`}>
          {message.text}
        </p>
      </div>
    </div>
  );
}

/** The live Support Chat: AI first, a person on request. All requests go through chat-bridge.js. */
export function SupportChat({ chat, siteName }) {
  const [draft, setDraft] = useState('');
  const logRef = useRef(null);
  const displayName = siteName || 'this business';
  const banner = statusBanner(chat);
  const canAskPerson = !['waiting_agent', 'human_active'].includes(chat.status);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [chat.messages.length, chat.status]);

  const submit = event => {
    event.preventDefault();
    const value = draft.trim();
    if (!value || chat.busy) return;
    chat.sendMessage(value);
    setDraft('');
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-white text-[#071849]">
      <div ref={logRef} role="log" aria-live="polite" aria-label="Chat conversation" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3 pt-4">
        <div className="flex items-start gap-2">
          <WidgetBrandAvatar className="mt-5 h-10 w-10 border-2 border-[#e2a51b] p-1" />
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-[12px] font-bold">{displayName} assistant</p>
            <p className="rounded-2xl rounded-tl-sm bg-gradient-to-br from-[#eef6ff] to-[#d9ebf8] px-3 py-3 text-[12px] leading-[1.5]">
              {chat.greeting || `Hi! Ask me anything about ${displayName}. If you'd rather talk to a person, tap "Talk to a person" below.`}
            </p>
          </div>
        </div>
        {chat.messages.map(message => (
          <Bubble key={message.id} message={message} siteName={displayName} />
        ))}
        {chat.busy && chat.status !== 'human_active' && (
          <p role="status" className="text-[11px] text-slate-500">
            {chat.status === 'waiting_agent' ? 'Waiting for a person…' : 'Thinking…'}
          </p>
        )}
      </div>

      <div className="shrink-0 bg-white px-3 pb-3 pt-2">
        {banner && (
          <p role="status" className={`mb-2 rounded-lg border px-3 py-2 text-[11px] leading-snug ${BANNER_STYLES[banner.tone]}`}>
            {banner.text}
          </p>
        )}
        {chat.error && (
          <p role="alert" className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
            {chat.error}
          </p>
        )}
        {canAskPerson && chat.status !== 'closed' && (
          <button
            type="button"
            disabled={chat.busy}
            onClick={chat.requestPerson}
            className="mb-2 flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#0b1d51] bg-white px-3 text-[12px] font-semibold text-[#0b1d51] shadow-sm transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1d51]"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1v-7h3v5ZM3 19a2 2 0 0 0 2 2h1v-7H3v5Z" /></svg>
            Talk to a person
          </button>
        )}
        <form className="flex min-h-10 items-center gap-1 border-t border-slate-200" onSubmit={submit}>
          <input
            aria-label="Type a message"
            placeholder={chat.status === 'human_active' ? 'Message the team…' : 'Type and press Enter…'}
            value={draft}
            onChange={event => setDraft(event.target.value)}
            maxLength={2000}
            className="min-w-0 flex-1 bg-transparent px-1 py-2 text-[12px] text-[#071849] outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#0b1d51]"
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={!draft.trim() || chat.busy}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#07317b] text-white disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b1d51]"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4 20-7Z" /><path d="M22 2 11 13" /></svg>
          </button>
        </form>
        {chat.started && chat.status === 'closed' && (
          <button type="button" onClick={chat.startNew} className="mt-2 w-full text-center text-[11px] font-semibold text-[#0b1d51] underline">
            Start a new chat
          </button>
        )}
      </div>
    </div>
  );
}
