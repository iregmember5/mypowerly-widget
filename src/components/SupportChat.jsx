import { useEffect, useRef, useState } from 'react';
import { WidgetBrandAvatar } from './PartnerLogos';

/** What the visitor sees above the input for each conversation state. */
function statusBanner(chat) {
  switch (chat.status) {
    case 'waiting_agent':
    case 'human_active':
      return null; // shown by ConnectionSteps
    case 'ticketed':
      return null; // shown by TicketCard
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

const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function StepIcon({ state }) {
  if (state === 'done') {
    return (
      <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      </span>
    );
  }
  if (state === 'active') {
    return <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-amber-200 border-t-amber-600 motion-reduce:animate-none" />;
  }
  return <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border-2 border-slate-200 bg-white" />;
}

/** Green bar while a person is in the chat; says "Connected!" for the first few seconds. */
function LiveBar({ agentName }) {
  const [justJoined, setJustJoined] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setJustJoined(false), 6000);
    return () => clearTimeout(timer);
  }, []);
  const who = agentName || 'A member of our team';
  return (
    <div role="status" className="mb-2 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900">
      <span aria-hidden="true" className="relative flex h-2.5 w-2.5 shrink-0">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
      </span>
      <span className="leading-snug">
        <b>{justJoined ? 'Connected!' : 'Live'}</b> {who} {justJoined ? 'joined the chat.' : 'is chatting with you.'}
      </span>
    </div>
  );
}

/** Live progress while the visitor waits for a person: request sent, finding someone (with a timer), a person joins. */
function WaitingSteps({ sending }) {
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, Math.round((now - since) / 1000));
  const steps = [
    { label: sending ? 'Sending your request…' : 'Request sent', state: sending ? 'active' : 'done' },
    { label: 'Finding an available person…', state: sending ? 'todo' : 'active', extra: sending ? '' : clock(elapsed) },
    { label: 'A person joins the chat', state: 'todo' },
  ];
  return (
    <div role="status" aria-live="polite" className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-950">
      <p className="mb-2 text-[12px] font-bold">Connecting you with a person</p>
      <ol className="space-y-1.5">
        {steps.map(step => (
          <li key={step.label} className={`flex items-center gap-2 text-[11px] ${step.state === 'todo' ? 'text-amber-900/50' : ''}`}>
            <StepIcon state={step.state} />
            <span className="flex-1">{step.label}</span>
            {step.extra && <span className="font-mono text-[10px] tabular-nums text-amber-800">{step.extra}</span>}
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[10px] text-amber-900/80">
        {elapsed >= 30 ? "Almost there. If no one is free, we'll save your request and reply here." : 'Please stay on this page. This usually takes under a minute.'}
      </p>
    </div>
  );
}

/** Short, readable ticket number from the server's reference (a UUID): #04EB33A4. */
const shortTicket = reference => {
  const value = String(reference || '').trim();
  if (!value) return '';
  return `#${(/^[0-9a-f-]{32,36}$/i.test(value) ? value.replace(/-/g, '').slice(0, 8) : value).toUpperCase()}`;
};

/** Shown when no one could take the chat and it became a ticket. */
function TicketCard({ chat }) {
  const ticket = shortTicket(chat.ticketReference);
  const named = chat.agentName && chat.agentName.toLowerCase() !== 'support agent' ? chat.agentName : '';
  // Once the team has answered, the ticket is a conversation: a slim status line replaces the notice.
  if (chat.messages.some(message => message.sender === 'agent')) {
    return (
      <div role="status" className="mb-2 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900">
        <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
        <span className="min-w-0 flex-1 leading-snug">
          <b>{named || 'Our team'}</b> is answering your request{ticket && <span className="ms-1 font-mono text-[10px] text-emerald-800">{ticket}</span>}
        </span>
        <button type="button" onClick={chat.startNew} className="shrink-0 text-[10px] font-semibold text-emerald-800 underline hover:text-emerald-950">
          New chat
        </button>
      </div>
    );
  }
  return (
    <div role="status" className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-blue-950">
      <div className="flex items-start gap-2">
        <span aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 0 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M13 5v2M13 17v2M13 11v2" /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold">
            We've saved your request{ticket && <span className="ms-1 rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-800 ring-1 ring-blue-200">{ticket}</span>}
          </p>
          <p className="mt-1 text-[11px] leading-snug text-blue-900/90">
            {named || chat.agentName
              ? `${named || 'Someone from our team'} has picked up your request and will reply in this chat.`
              : 'No one was free to join just now. The team will reply in this chat, so you can add more details below.'}
          </p>
        </div>
      </div>
      <button type="button" onClick={chat.startNew} className="mt-2 w-full rounded-md border border-blue-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
        Start a new chat
      </button>
    </div>
  );
}

function ConnectionSteps({ chat }) {
  if (chat.status === 'ticketed') return <TicketCard chat={chat} />;
  if (chat.status === 'human_active') return <LiveBar agentName={chat.agentName} />;
  const sending = chat.handingOff && chat.status !== 'waiting_agent';
  if (chat.status === 'waiting_agent' || sending) return <WaitingSteps key="waiting" sending={sending} />;
  return null;
}

function Bubble({ message, siteName, agentName }) {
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
  const realName = value => (value && value.trim().toLowerCase() !== 'support agent' ? value.trim() : '');
  const name = isAgent ? realName(message.authorName) || realName(agentName) || 'Support team' : `${siteName} assistant`;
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
  const canAskPerson = !['waiting_agent', 'human_active', 'ticketed'].includes(chat.status);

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
          <Bubble key={message.id} message={message} siteName={displayName} agentName={chat.agentName} />
        ))}
        {chat.busy && !['human_active', 'waiting_agent'].includes(chat.status) && (
          <p role="status" className="text-[11px] text-slate-500">
            Thinking…
          </p>
        )}
      </div>

      <div className="shrink-0 bg-white px-3 pb-3 pt-2">
        <ConnectionSteps chat={chat} />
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
            placeholder={chat.status === 'human_active' ? 'Message the team…' : chat.status === 'ticketed' ? (chat.messages.some(message => message.sender === 'agent') ? 'Reply to the team…' : 'Add details for the team…') : 'Type and press Enter…'}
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
