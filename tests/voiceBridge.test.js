import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { stepFor, isVoiceMessage } from '../src/lib/useVoiceCall.js';

const source = readFileSync(new URL('../public/w9-widget/voice-bridge.js', import.meta.url), 'utf8');
const WIDGET = 'https://widget.example';

function boot(validation, site) {
  const sent = [];
  const listeners = {};
  const calls = [];
  const iframeWindow = { postMessage: (payload, target) => sent.push({ payload, target }) };
  const window = {
    location: { origin: 'https://abc.com', pathname: '/contact' },
    addEventListener: (type, handler) => { listeners[type] = handler; },
  };
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const body = url.includes('validate-frontend-url') ? validation : { success: true, data: site };
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => body };
  };
  vm.runInNewContext(source, { window, fetch, URL, console, setTimeout, clearTimeout, performance, document: {}, navigator: {}, crypto: {} });
  const iframe = { contentWindow: iframeWindow };
  return { window, iframe, iframeWindow, sent, listeners, calls };
}

const registered = { registered: true, voice_calls_enabled: true, voice_site_id: 'site-1', widget_settings: {} };
const siteConfig = { id: 'site-1', consent_version: 'v1', privacy_policy_url: 'https://abc.com/privacy', turnstile_site_key: 'key', turnstile_action: 'voice_call' };
const start = env => env.window.MyPowerlyVoice.start({ widgetId: 'ws-1', iframe: env.iframe, widgetOrigin: WIDGET, apiBases: ['https://api.example/v1'] });

test('asks the backend with the customer page origin and reports calling as enabled', async () => {
  const env = boot(registered, siteConfig);
  await start(env);
  const validation = env.calls[0];
  assert.deepEqual(JSON.parse(validation.init.body), { frontend_url: 'https://abc.com', workspace_id: 'ws-1' });
  assert.equal(validation.init.credentials, 'omit');
  assert.equal(validation.init.headers.Authorization, undefined);
  assert.equal(env.calls[1].url, 'https://api.example/v1/api/voice/public/sites/site-1/');
  const config = env.sent.find(item => item.payload.type === 'VOICE_CONFIG');
  assert.equal(config.payload.enabled, true);
  assert.equal(config.target, WIDGET);
});

test('stays hidden when calling is off or the site is unknown', async () => {
  for (const validation of [{ registered: true, voice_calls_enabled: false, voice_site_id: 'site-1' }, { registered: false }]) {
    const env = boot(validation, siteConfig);
    await start(env);
    assert.equal(env.sent.find(item => item.payload.type === 'VOICE_CONFIG').payload.enabled, false);
  }
});

test('ignores commands from other frames or origins', async () => {
  const env = boot(registered, siteConfig);
  await start(env);
  const before = env.calls.length;
  const command = { type: 'VOICE_START', aiConsent: true, contact: { name: 'A', phone: '1', email: 'a@b.c' } };
  env.listeners.message({ source: {}, origin: WIDGET, data: command });
  env.listeners.message({ source: env.iframeWindow, origin: 'https://evil.example', data: command });
  assert.equal(env.calls.length, before);
});

test('step mapping and message shape', () => {
  assert.equal(stepFor('preparing', 'idle'), 'connecting');
  assert.equal(stepFor('live', 'idle'), 'active');
  assert.equal(stepFor('ended', 'idle'), 'done');
  assert.equal(stepFor('error', 'consent'), 'error');
  assert.equal(stepFor('idle', 'consent'), 'consent');
  assert.equal(isVoiceMessage({ type: 'VOICE_STATE' }), true);
  assert.equal(isVoiceMessage({ type: 'WIDGET_READY' }), false);
  assert.equal(isVoiceMessage(null), false);
});
