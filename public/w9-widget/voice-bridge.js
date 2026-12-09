/*
 * MyPowerly voice bridge. Runs in the CUSTOMER'S PAGE (loaded by widget.js), not in the widget iframe.
 * The backend only accepts anonymous calls whose browser Origin is the registered website, so every
 * voice request, the Turnstile check, the microphone and the audio socket live here. The iframe is
 * only the screen: it sends commands and receives status through postMessage.
 *
 * Visitor tokens and one-use tickets stay in this closure. They are never put in a URL, storage,
 * the console or a message to the iframe.
 */
(function () {
  'use strict';

  var SAMPLE_RATE = 8000;
  var FRAME_SAMPLES = 160;
  var FRAME_BYTES = FRAME_SAMPLES * 2;
  var BYTES_PER_MS = 16;
  var BURST_BYTES = 3200;
  var MAX_QUEUED_SECONDS = 8;
  var POLL_MS = 3000;
  var READY_TIMEOUT_MS = 25000;
  var DEAD = ['FAILED', 'CLEANUP_PENDING', 'CLEANING', 'CLEANED', 'CLEANUP_FAILED'];
  var TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var WORKLET =
    'registerProcessor("voice-capture", class extends AudioWorkletProcessor {' +
    ' process(inputs) { var ch = inputs[0];' +
    '  if (ch.length) { var mono = new Float32Array(ch[0].length);' +
    '   for (var c = 0; c < ch.length; c++) for (var i = 0; i < mono.length; i++) mono[i] += ch[c][i] / ch.length;' +
    '   this.port.postMessage(mono, [mono.buffer]); }' +
    '  return true; } });';

  function Failure(message) {
    this.message = message;
  }

  // ---------- audio helpers (8 kHz mono PCM, 20 ms frames) ----------

  function createFramer(inputRate) {
    var ratio = inputRate / SAMPLE_RATE;
    var pending = [];
    var position = 0;
    var frame = [];
    return function (chunk, muted) {
      for (var i = 0; i < chunk.length; i++) pending.push(chunk[i]);
      var frames = [];
      while (position + ratio <= pending.length) {
        var start = Math.floor(position);
        var end = Math.max(start + 1, Math.floor(position + ratio));
        var sum = 0;
        for (var j = start; j < end; j++) sum += pending[j];
        var sample = Math.max(-1, Math.min(1, sum / (end - start)));
        frame.push(muted ? 0 : Math.round(sample < 0 ? sample * 32768 : sample * 32767));
        position += ratio;
        if (frame.length === FRAME_SAMPLES) {
          var buffer = new ArrayBuffer(FRAME_BYTES);
          var view = new DataView(buffer);
          for (var k = 0; k < frame.length; k++) view.setInt16(k * 2, frame[k], true);
          frames.push(buffer);
          frame = [];
        }
      }
      var used = Math.floor(position);
      pending = pending.slice(used);
      position -= used;
      return frames;
    };
  }

  function createPacer() {
    var tokens = BURST_BYTES;
    var last = performance.now();
    return function (bytes) {
      var time = performance.now();
      tokens = Math.min(BURST_BYTES, tokens + (time - last) * BYTES_PER_MS);
      last = time;
      if (tokens < bytes) return false;
      tokens -= bytes;
      return true;
    };
  }

  // Must run from a visitor click so the browser allows the microphone and playback.
  function openAudio() {
    var context = new (window.AudioContext || window.webkitAudioContext)();
    var stream = null;
    var queued = [];
    var nextStart = 0;
    var muted = false;

    function interrupt() {
      queued.forEach(function (source) { try { source.stop(); } catch (e) { /* already stopped */ } });
      queued = [];
      nextStart = 0;
    }
    function close() {
      interrupt();
      if (stream) stream.getTracks().forEach(function (track) { track.stop(); });
      if (context.state !== 'closed') context.close();
    }

    try { context.resume(); } catch (e) { /* ignore */ }
    return navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(function (media) {
        stream = media;
        var url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
        return context.audioWorklet.addModule(url).then(
          function () { URL.revokeObjectURL(url); },
          function (error) { URL.revokeObjectURL(url); throw error; }
        );
      })
      .then(function () {
        return {
          capture: function (onFrame) {
            var frame = createFramer(context.sampleRate);
            var node = new AudioWorkletNode(context, 'voice-capture', { numberOfOutputs: 0 });
            node.port.onmessage = function (event) { frame(event.data, muted).forEach(onFrame); };
            context.createMediaStreamSource(stream).connect(node);
          },
          play: function (data) {
            var view = new DataView(data);
            var length = Math.floor(data.byteLength / 2);
            if (!length || context.state === 'closed') return;
            if (nextStart - context.currentTime > MAX_QUEUED_SECONDS) return;
            var buffer = context.createBuffer(1, length, SAMPLE_RATE);
            var channel = buffer.getChannelData(0);
            for (var i = 0; i < length; i++) channel[i] = view.getInt16(i * 2, true) / 32768;
            var source = context.createBufferSource();
            source.buffer = buffer;
            source.connect(context.destination);
            source.onended = function () { queued = queued.filter(function (item) { return item !== source; }); };
            nextStart = Math.max(nextStart, context.currentTime + 0.05);
            source.start(nextStart);
            nextStart += buffer.duration;
            queued.push(source);
          },
          interrupt: interrupt,
          setMuted: function (value) { muted = value; },
          close: close,
        };
      })
      .catch(function (error) {
        close();
        throw error;
      });
  }

  // ---------- Turnstile (runs in this page so the hostname is the customer's site) ----------

  var turnstileLoad;
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!turnstileLoad) {
      turnstileLoad = new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = TURNSTILE_SRC;
        script.async = true;
        script.onload = function () { resolve(window.turnstile); };
        script.onerror = function () { turnstileLoad = null; reject(new Failure('The security check could not load. Please try again.')); };
        document.head.appendChild(script);
      });
    }
    return turnstileLoad;
  }

  /** A fresh token for every attempt. The container only shows if Cloudflare needs the visitor to act. */
  function getTurnstileToken(siteKey, action, siteId) {
    return loadTurnstile().then(function (turnstile) {
      return new Promise(function (resolve, reject) {
        var holder = document.createElement('div');
        holder.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;display:none';
        document.body.appendChild(holder);
        var id;
        function done(error, token) {
          try { turnstile.remove(id); } catch (e) { /* ignore */ }
          holder.remove();
          if (error) reject(new Failure(error)); else resolve(token);
        }
        id = turnstile.render(holder, {
          sitekey: siteKey,
          action: action,
          cData: siteId,
          appearance: 'interaction-only',
          'before-interactive-callback': function () { holder.style.display = 'block'; },
          'after-interactive-callback': function () { holder.style.display = 'none'; },
          callback: function (token) { done(null, token); },
          'error-callback': function () { done('The security check failed. Please try again.'); },
          'expired-callback': function () { done('The security check expired. Please try again.'); },
          'timeout-callback': function () { done('The security check timed out. Please try again.'); },
        });
      });
    });
  }

  // ---------- backend calls (JSON, no credentials, no Authorization header) ----------

  function request(base, method, path, body) {
    return fetch(base + path, {
      method: method,
      mode: 'cors',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (json) {
        if (response.ok && json && json.success !== false) return json.data;
        var error = new Error('voice request failed');
        error.status = response.status;
        error.serverMessage = json && typeof json.message === 'string' ? json.message : '';
        error.retryAfter = response.headers.get('Retry-After');
        throw error;
      });
    });
  }

  function friendly(error) {
    if (error instanceof Failure) return error.message;
    var status = error && error.status;
    if (status === 429) return 'Too many calls right now. Please try again a little later.';
    if (status === 403) return 'Calling is not available from this website right now.';
    if (status === 404) return 'Calling is not available right now.';
    if (status === 409) return 'This call request is no longer valid. Please try again.';
    if (status === 400 && error.serverMessage) return error.serverMessage;
    if (status === 503) return 'Calling is temporarily unavailable. Please try again later.';
    if (status >= 500) return 'Something went wrong on our side. Please try again.';
    return 'We could not connect. Check your connection and try again.';
  }

  function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    var bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var hex = Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }

  /** wss://host[/v1]/ws/voice/media/ built from the API base the widget validated against. */
  function mediaUrl(base, websocketPath) {
    var url = new URL(base);
    var prefix = url.pathname.replace(/\/+$/, '').replace(/\/api$/i, '');
    return (url.protocol === 'http:' ? 'ws:' : 'wss:') + '//' + url.host + prefix + websocketPath;
  }

  // ---------- the bridge ----------

  function start(options) {
    var iframe = options.iframe;
    var widgetOrigin = options.widgetOrigin;
    var bases = options.apiBases;
    var base = '';
    var site = null; // { id, consentVersion, privacyUrl, turnstileKey, action }
    var config = { enabled: false };

    var phase = 'idle';
    var message = '';
    var startedAt = 0;
    var muted = false;
    var attempt = 0;
    var audio = null;
    var socket = null;
    var visitorToken = '';
    var readyTimer;

    function send(payload) {
      if (iframe.contentWindow) iframe.contentWindow.postMessage(payload, widgetOrigin);
    }
    function publishConfig() {
      send({ type: 'VOICE_CONFIG', enabled: !!config.enabled, privacyUrl: config.privacyUrl || '', consentVersion: config.consentVersion || '' });
    }
    function publishState() {
      send({ type: 'VOICE_STATE', phase: phase, message: message, startedAt: startedAt, muted: muted });
    }
    function setState(next, text) {
      phase = next;
      message = text || '';
      if (next === 'live') startedAt = Date.now();
      publishState();
    }

    /** Releases the microphone and socket. A session that never went live is revoked. */
    function finish(next, text) {
      var wasLive = phase === 'live';
      attempt += 1;
      clearTimeout(readyTimer);
      var open = socket;
      socket = null;
      if (open) {
        try { if (open.readyState === 1 && wasLive) open.send(JSON.stringify({ type: 'stop' })); open.close(); } catch (e) { /* ignore */ }
      }
      if (audio) audio.close();
      audio = null;
      if (visitorToken && !wasLive) {
        request(base, 'POST', '/api/voice/public/sessions/revoke/', { visitor_token: visitorToken }).catch(function () {});
      }
      // A live call keeps its capability so the visitor can still withdraw callback permission.
      if (!wasLive) visitorToken = '';
      muted = false;
      setState(next, text);
    }

    function loadConfig() {
      var origin = window.location.origin;
      var index = 0;
      function tryBase() {
        if (index >= bases.length) return Promise.resolve();
        var candidate = bases[index++];
        return fetch(candidate + '/blogs/api/v2/widget-settings/validate-frontend-url/', {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ frontend_url: origin, workspace_id: options.widgetId }),
        })
          .then(function (response) { return response.json().catch(function () { return null; }); })
          .then(function (data) {
            if (!data || !data.registered) return tryBase();
            base = candidate;
            var id = data.voice_site_id || (data.widget_settings && data.widget_settings.voice_site_id);
            var enabled = data.voice_calls_enabled === true || (data.widget_settings && data.widget_settings.voice_calls_enabled === true);
            if (!enabled || !id) return;
            return request(base, 'GET', '/api/voice/public/sites/' + encodeURIComponent(id) + '/').then(function (data2) {
              site = {
                id: data2.id,
                consentVersion: data2.consent_version,
                privacyUrl: data2.privacy_policy_url || '',
                turnstileKey: data2.turnstile_site_key,
                action: data2.turnstile_action || 'voice_call',
              };
              config = { enabled: !!(site.turnstileKey && site.consentVersion), privacyUrl: site.privacyUrl, consentVersion: site.consentVersion };
            });
          })
          .catch(function () { /* stay hidden */ });
      }
      return tryBase().then(publishConfig);
    }

    function createSession(contact, idempotencyKey) {
      function attemptOnce() {
        return getTurnstileToken(site.turnstileKey, site.action, site.id).then(function (token) {
          var body = {
            site_id: site.id,
            idempotency_key: idempotencyKey,
            turnstile_token: token,
            ai_consent: true,
            consent_version: site.consentVersion,
            contact: {
              name: contact.name,
              phone: contact.phone,
              email: contact.email,
              callback_permission: contact.callbackPermission === true,
            },
            source_page: window.location.origin + window.location.pathname,
            landing_page: window.location.origin + '/',
          };
          return request(base, 'POST', '/api/voice/public/sessions/', body);
        });
      }
      // After an unknown network outcome, retry once with a FRESH token and the SAME key and payload.
      return attemptOnce().catch(function (error) {
        if (error && error.status) throw error;
        if (error instanceof Failure) throw error;
        return attemptOnce();
      });
    }

    function openMedia(ticket, current) {
      // The ticket may only go to the API host, so only accept a relative media path.
      if (!/^\/(?:v1\/)?ws\/[A-Za-z0-9/_-]+$/.test(ticket.websocket_path)) throw new Failure('The server returned an unexpected audio address.');
      var ws = new WebSocket(mediaUrl(base, ticket.websocket_path));
      socket = ws;
      ws.binaryType = 'arraybuffer';
      readyTimer = setTimeout(function () { finish('error', 'The assistant did not answer. Please try again.'); }, READY_TIMEOUT_MS);
      ws.onopen = function () { ws.send(JSON.stringify({ type: 'authenticate', ticket: ticket.ticket })); };
      ws.onmessage = function (event) {
        if (current !== attempt) return;
        if (event.data instanceof ArrayBuffer) { if (audio) audio.play(event.data); return; }
        var type;
        try { type = JSON.parse(String(event.data)).type; } catch (e) { return; }
        if (type === 'interrupted' && audio) audio.interrupt();
        if (type === 'ready' && phase === 'connecting') {
          clearTimeout(readyTimer);
          setState('live');
          var allow = createPacer();
          audio.capture(function (frame) {
            if (socket === ws && ws.readyState === 1 && allow(frame.byteLength)) ws.send(frame);
          });
        }
      };
      ws.onclose = function (event) {
        if (current !== attempt) return;
        socket = null;
        if (phase === 'live') return finish('ended', 'The call ended.');
        finish('error', event.code === 4403 || event.code === 4401 ? 'The server refused the audio connection.' : 'The audio connection failed. Please try again.');
      };
    }

    function startCall(contact) {
      if (!config.enabled || !site) return;
      if (['idle', 'ended', 'error'].indexOf(phase) === -1) return;
      var current = ++attempt;
      function cancelled() { return current !== attempt; }
      visitorToken = '';
      muted = false;
      setState('microphone');

      // Microphone first, straight from the visitor's click, so the browser allows audio.
      openAudio()
        .catch(function () { throw new Failure('We could not use your microphone. Allow microphone access in your browser, then try again.'); })
        .then(function (opened) {
          if (cancelled()) { opened.close(); return null; }
          audio = opened;
          setState('preparing');
          return createSession(contact, uuid());
        })
        .then(function (data) {
          if (!data || cancelled()) return null;
          visitorToken = data.visitor_token;
          var session = data.session;
          if (session.effective_status !== 'PENDING') throw new Failure('This call request has already expired. Please try again.');
          return request(base, 'POST', '/api/voice/public/sessions/provision/', { visitor_token: visitorToken }).then(function poll(job) {
            if (cancelled()) return null;
            if (job.provisioning_status === 'READY') return session;
            if (DEAD.indexOf(job.provisioning_status) !== -1) throw new Failure('The phone system could not prepare the call.');
            if (Date.now() >= Date.parse(session.expires_at)) throw new Failure('Preparing the call took too long. Please try again.');
            return wait(POLL_MS).then(function () {
              if (cancelled()) return null;
              return request(base, 'POST', '/api/voice/public/sessions/status/', { visitor_token: visitorToken }).then(poll);
            });
          });
        })
        .then(function (session) {
          if (!session || cancelled()) return null;
          setState('connecting');
          return request(base, 'POST', '/api/voice/public/sessions/connect/', { visitor_token: visitorToken });
        })
        .then(function (ticket) {
          if (!ticket || cancelled()) return;
          openMedia(ticket, current);
        })
        .catch(function (error) {
          if (cancelled()) return;
          finish('error', friendly(error));
        });
    }

    window.addEventListener('message', function (event) {
      // Only our own iframe, from the exact widget origin.
      if (event.source !== iframe.contentWindow || event.origin !== widgetOrigin) return;
      var data = event.data;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
      if (data.type === 'VOICE_CONFIG_REQUEST') {
        publishConfig();
        publishState();
      } else if (data.type === 'VOICE_START') {
        var c = data.contact || {};
        if (data.aiConsent !== true || typeof c.name !== 'string' || typeof c.phone !== 'string' || typeof c.email !== 'string') return;
        startCall({ name: c.name.slice(0, 100), phone: c.phone.replace(/[^+\d]/g, '').slice(0, 16), email: c.email.slice(0, 254), callbackPermission: c.callbackPermission === true });
      } else if (data.type === 'VOICE_END') {
        if (phase === 'live') finish('ended', 'The call ended.');
        else if (['idle', 'ended', 'error'].indexOf(phase) === -1) finish('idle', '');
        else setState('idle');
      } else if (data.type === 'VOICE_MUTE') {
        if (phase !== 'live' || !audio) return;
        muted = data.muted === true;
        audio.setMuted(muted);
        publishState();
      } else if (data.type === 'VOICE_WITHDRAW_CALLBACK') {
        if (!visitorToken) return;
        request(base, 'POST', '/api/voice/public/sessions/contact/', { visitor_token: visitorToken, contact: { callback_permission: false } })
          .then(function () { send({ type: 'VOICE_NOTICE', text: 'We will not call or email you back.' }); })
          .catch(function (error) { send({ type: 'VOICE_NOTICE', text: friendly(error) }); });
      }
    });

    window.addEventListener('pagehide', function () {
      if (phase !== 'idle') finish('ended', '');
    });

    return loadConfig();
  }

  window.MyPowerlyVoice = { start: start };
})();
