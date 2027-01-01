import test from 'node:test';
import assert from 'node:assert/strict';
import { isChatMessage, readChatState } from '../src/lib/useSupportChat.js';

test('only CHAT_ messages are accepted from the page', () => {
  assert.equal(isChatMessage({ type: 'CHAT_STATE' }), true);
  assert.equal(isChatMessage({ type: 'VOICE_STATE' }), false);
  assert.equal(isChatMessage('CHAT_STATE'), false);
  assert.equal(isChatMessage(null), false);
});

test('chat state keeps plain strings and known senders only', () => {
  const state = readChatState({
    started: true,
    status: 'human_active',
    agentName: 'Jake Miller',
    ticketReference: 7,
    busy: 'yes',
    messages: [
      { id: 'm1', sender: 'visitor', text: 'Hi' },
      { id: 'm2', sender: 'agent', text: 'Hello, I can help', authorName: 'Jake Miller' },
      { id: 'm3', sender: '<img onerror=x>', text: 'AI answer' },
      { id: 'm4', sender: 'ai', text: { html: '<b>x</b>' } },
      null,
    ],
  });
  assert.equal(state.started, true);
  assert.equal(state.status, 'human_active');
  assert.equal(state.ticketReference, '');
  assert.equal(state.busy, false);
  assert.deepEqual(state.messages.map(m => [m.id, m.sender]), [['m1', 'visitor'], ['m2', 'agent'], ['m3', 'ai']]);
  assert.equal(state.messages[1].authorName, 'Jake Miller');
});

test('missing state is empty, not an error', () => {
  const state = readChatState(undefined);
  assert.deepEqual(state.messages, []);
  assert.equal(state.status, '');
});
