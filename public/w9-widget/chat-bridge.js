/*
 * MyPowerly Support Chat bridge. Runs in the CUSTOMER'S PAGE (loaded by widget.js), not in the widget iframe.
 * The Support Chat API only accepts visitor requests whose browser Origin is a website registered on the
 * workspace's Support Chat widget, so every chat request is made here. The iframe is only the screen:
 * it sends commands and receives the transcript through postMessage.
 *
 * The visitor token goes to the API only. It is never sent to the iframe or logged. It is kept in this
 * site's sessionStorage so the chat survives the visitor moving between pages of the site; it is scoped
 * by the backend to one conversation and this origin.
 */
(function () {
  'use strict';

  var LIVE_POLL_MS = 3000;     // panel open and the chat is active
  var IDLE_POLL_MS = 15000;    // panel closed, chat still open (so a reply can still arrive)
  var MAX_PAGES = 10;          // transcript pages read per refresh
  var MAX_TEXT = 2000;
  var OPEN_STATES = ['ai_active', 'waiting_agent', 'human_active', 'ticketed'];

  function isRow(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
  function str(value) { return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''; }
  function pick(row) {
    for (var i = 1; i < arguments.length; i++) {
      var value = row;
      var parts = arguments[i].split('.');
      for (var j = 0; j < parts.length; j++) value = isRow(value) ? value[parts[j]] : undefined;
      var found = str(value);
      if (found) return found;
    }
    return '';
  }
  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    var bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  /** Resolves to the envelope's data, or with raw to the whole body (the transcript's conversation sits beside data). */
  function request(base, method, path, body, token, raw) {
    var headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(base + path, {
      method: method,
      mode: 'cors',
      credentials: 'omit',
      headers: headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (json) {
        if (response.ok && !(isRow(json) && json.success === false)) return raw || !(isRow(json) && 'success' in json) ? json : json.data;
        var error = new Error('chat request failed');
        error.status = response.status;
        error.serverMessage = isRow(json) ? str(json.message) || str(json.detail) : '';
        throw error;
      });
    });
  }

  function friendly(error) {
    var status = error && error.status;
    if (status === 429) return 'Too many messages at once. Please wait a moment and try again.';
    if (status === 403) return 'Chat is not available from this website right now.';
    if (status === 400 && error.serverMessage) return error.serverMessage;
    if (status === 503) return 'Chat is temporarily unavailable. Please try again later.';
    if (status >= 500) return 'Something went wrong on our side. Please try again.';
    return 'We could not reach the chat. Check your connection and try again.';
  }

  /** Every list shape the API may use: plain array, { results }, { data }, { messages }. */
  function readList(data) {
    if (Array.isArray(data)) return { rows: data, next: false };
    if (!isRow(data)) return { rows: [], next: false };
    var rows = Array.isArray(data.results) ? data.results : Array.isArray(data.data) ? data.data : Array.isArray(data.messages) ? data.messages : [];
    var pagination = isRow(data.pagination) ? data.pagination : {};
    var current = Number(pagination.current_page || 0);
    var total = Number(pagination.total_pages || 0);
    return { rows: rows, next: Boolean(data.next) || (current > 0 && total > current) };
  }

  function toSender(row) {
    var raw = pick(row, 'sender_type', 'author', 'sender', 'role', 'author_type').toLowerCase();
    if (raw.indexOf('visitor') !== -1 || raw === 'user' || raw === 'customer') return 'visitor';
    if (raw.indexOf('agent') !== -1 || raw.indexOf('staff') !== -1 || raw === 'human') return 'agent';
    if (raw.indexOf('system') !== -1) return 'system';
    return 'ai';
  }

  function toMessage(row) {
    if (!isRow(row)) return null;
    var text = pick(row, 'text', 'body', 'content', 'message');
    if (!text) return null;
    return {
      id: pick(row, 'id') || pick(row, 'client_message_id') || pick(row, 'created_at') + text.slice(0, 12),
      clientId: pick(row, 'client_message_id'),
      sender: toSender(row),
      text: text.slice(0, 5000),
      createdAt: pick(row, 'created_at', 'sent_at'),
      authorName: pick(row, 'author_name', 'agent_name', 'sender_name'),
    };
  }

  function readConversation(data) {
    var row = isRow(data) && isRow(data.conversation) ? data.conversation : data;
    if (!isRow(row)) return null;
    return {
      id: pick(row, 'id', 'conversation_id', 'public_id'),
      status: pick(row, 'status', 'state').toLowerCase(),
      ticketReference: pick(row, 'ticket_reference', 'ticket.reference', 'ticket.ref'),
      agentName: pick(row, 'assigned_agent.name', 'assigned_agent.full_name', 'assigned_agent_name', 'agent_name'),
    };
  }

  function start(options) {
    var iframe = options.iframe;
    var widgetOrigin = options.widgetOrigin;
    var bases = options.apiBases;
    var base = '';
    var publicId = '';
    var config = { enabled: false, greeting: '' };
    var storageKey = '';

    var session = null; // { id, token }
    var state = { status: '', ticketReference: '', agentName: '', messages: [], pending: [], busy: false, error: '' };
    var active = false;
    var timer = 0;
    var refreshing = null;
    var loading = null;
    var configTries = 0;

    function send(payload) {
      if (iframe.contentWindow) iframe.contentWindow.postMessage(payload, widgetOrigin);
    }
    function publishConfig() {
      send({ type: 'CHAT_CONFIG', enabled: !!config.enabled, greeting: config.greeting });
    }
    function publishState() {
      send({
        type: 'CHAT_STATE',
        started: !!session,
        status: state.status,
        ticketReference: state.ticketReference,
        agentName: state.agentName,
        messages: state.messages.concat(state.pending),
        busy: state.busy,
        handingOff: state.handingOff === true,
        error: state.error,
      });
    }

    function save() {
      try {
        if (session) sessionStorage.setItem(storageKey, JSON.stringify(session));
        else sessionStorage.removeItem(storageKey);
      } catch (e) { /* storage blocked: the chat lasts for this page only */ }
    }
    function restore() {
      try {
        var saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
        if (isRow(saved) && str(saved.id) && str(saved.token)) session = { id: saved.id, token: saved.token };
      } catch (e) { session = null; }
    }

    function endSession(text) {
      session = null;
      save();
      state = { status: '', ticketReference: '', agentName: '', messages: [], pending: [], busy: false, error: text || '' };
      schedule();
      publishState();
    }

    function applyConversation(conversation) {
      if (!conversation) return;
      if (conversation.status) state.status = conversation.status;
      if (conversation.ticketReference) state.ticketReference = conversation.ticketReference;
      state.agentName = conversation.agentName || (state.status === 'human_active' ? state.agentName : '');
    }

    function conversationPath(suffix) {
      return '/api/support-chat/conversations/' + encodeURIComponent(session.id) + '/' + (suffix || '');
    }

    /** Reads every transcript page and the conversation state. */
    function refresh() {
      if (!session || refreshing) return refreshing || Promise.resolve();
      var current = session;
      var messages = [];
      var conversation = null;
      function page(n) {
        return request(base, 'GET', conversationPath('messages/') + '?page=' + n, undefined, current.token, true).then(function (data) {
          if (current !== session) return;
          // The live state (ai_active, waiting_agent, human_active, ticketed, closed) comes with every transcript page.
          conversation = readConversation(isRow(data) && isRow(data.conversation) ? data.conversation : isRow(data) && isRow(data.data) ? data.data.conversation : null) || conversation;
          var list = readList(data);
          list.rows.forEach(function (row) {
            var message = toMessage(row);
            if (message) messages.push(message);
          });
          if (list.next && n < MAX_PAGES) return page(n + 1);
        });
      }
      refreshing = page(1)
        .then(function () {
          if (current !== session) return;
          var seen = {};
          messages = messages.filter(function (m) { return seen[m.id] ? false : (seen[m.id] = true); });
          messages.sort(function (a, b) { return a.createdAt && b.createdAt ? a.createdAt.localeCompare(b.createdAt) : 0; });
          var delivered = {};
          messages.forEach(function (m) { if (m.clientId) delivered[m.clientId] = true; });
          state.pending = state.pending.filter(function (m) { return !delivered[m.clientId]; });
          state.messages = messages;
          applyConversation(conversation);
          state.error = '';
          if (state.status === 'closed') state.pending = [];
        })
        .catch(function (error) {
          if (current !== session) return;
          // The token no longer opens this conversation (expired, revoked or another site): start over.
          if (error.status === 401 || error.status === 403 || error.status === 404) endSession('This chat has ended. Send a message to start a new one.');
          else if (error.status === 429) state.error = friendly(error);
        })
        .then(function () {
          refreshing = null;
          publishState();
          schedule();
        });
      return refreshing;
    }

    function schedule() {
      clearTimeout(timer);
      if (!session || state.status === 'closed') return;
      var open = !state.status || OPEN_STATES.indexOf(state.status) !== -1;
      if (!open) return;
      timer = setTimeout(refresh, active && !document.hidden ? LIVE_POLL_MS : IDLE_POLL_MS);
    }

    function startConversation() {
      return request(base, 'POST', '/api/support-chat/conversations/', { widget_id: publicId, widget: publicId }).then(function (data) {
        var conversation = readConversation(data);
        var token = pick(data, 'visitor_token', 'token', 'access_token', 'conversation.visitor_token');
        if (!conversation || !conversation.id || !token) throw Object.assign(new Error('unexpected start response'), { status: 0 });
        session = { id: conversation.id, token: token };
        save();
        state = { status: conversation.status || 'ai_active', ticketReference: '', agentName: '', messages: [], pending: state.pending, busy: true, error: '' };
      });
    }

    function sendMessage(text) {
      var clientId = uuid();
      state.pending.push({ id: 'pending-' + clientId, clientId: clientId, sender: 'visitor', text: text, createdAt: new Date().toISOString(), authorName: '', pending: true });
      state.busy = true;
      state.error = '';
      publishState();
      var ready = session && state.status !== 'closed' ? Promise.resolve() : (session = null, startConversation());
      ready
        .then(function () { return request(base, 'POST', conversationPath('messages/'), { client_message_id: clientId, text: text }, session.token); })
        .then(function () { state.busy = false; return refresh(); })
        .catch(function (error) {
          state.busy = false;
          state.pending = state.pending.filter(function (m) { return m.clientId !== clientId; });
          state.error = friendly(error);
          if (error.status === 401 || error.status === 404) { session = null; save(); }
          publishState();
        });
    }

    function handoff() {
      if (state.busy) return;
      var ready = session && state.status !== 'closed' ? Promise.resolve() : (session = null, startConversation());
      state.busy = true;
      state.handingOff = true;
      state.error = '';
      publishState();
      ready
        .then(function () { return request(base, 'POST', conversationPath('handoff/'), {}, session.token); })
        .then(function (data) {
          applyConversation(readConversation(data));
          state.busy = false;
          state.handingOff = false;
          return refresh();
        })
        .catch(function (error) {
          state.busy = false;
          state.handingOff = false;
          state.error = friendly(error);
          publishState();
        });
    }

    function loadConfig() {
      var index = 0;
      function discover(candidate) {
        // Pilot: the public id comes from the embed code. Later the validated widget settings may carry it.
        if (options.supportChatId) return Promise.resolve(options.supportChatId);
        return fetch(candidate + '/blogs/api/v2/widget-settings/validate-frontend-url/', {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ frontend_url: window.location.origin, workspace_id: options.widgetId }),
        })
          .then(function (response) { return response.json().catch(function () { return null; }); })
          .then(function (data) {
            if (!isRow(data) || !data.registered) return '';
            return pick(data, 'support_chat_widget_id', 'support_chat.public_id', 'widget_settings.support_chat_widget_id', 'widget_settings.support_chat.public_id');
          });
      }
      function tryBase() {
        if (index >= bases.length) return Promise.resolve();
        var candidate = bases[index++];
        return discover(candidate)
          .then(function (id) {
            if (!id) return tryBase();
            return request(candidate, 'GET', '/api/support-chat/widgets/' + encodeURIComponent(id) + '/config/').then(function (data) {
              var enabled = !(isRow(data) && (data.enabled === false || data.is_enabled === false || data.is_active === false));
              if (!enabled) return;
              base = candidate;
              publicId = id;
              storageKey = 'mypowerly.supportChat.' + id;
              config = { enabled: true, greeting: isRow(data) ? pick(data, 'welcome_text', 'welcome_message', 'greeting', 'settings.welcome_message') : '' };
              restore();
              if (session) refresh();
            });
          })
          .catch(function (error) {
            console.warn('[MyPowerly chat] could not load Support Chat from ' + candidate + ':', (error && (error.status || error.message)) || error);
            return tryBase();
          });
      }
      loading = tryBase().then(function () {
        loading = null;
        if (!config.enabled) console.warn('[MyPowerly chat] Support Chat is off for this page: no enabled chat widget was found.');
        publishConfig();
      });
      return loading;
    }

    window.addEventListener('message', function (event) {
      // Only our own iframe, from the exact widget origin.
      if (event.source !== iframe.contentWindow || event.origin !== widgetOrigin) return;
      var data = event.data;
      if (!isRow(data) || typeof data.type !== 'string' || data.type.indexOf('CHAT_') !== 0) return;
      if (data.type === 'CHAT_CONFIG_REQUEST') {
        // A failed first load (network blip) is tried again when the widget asks, a few times at most.
        if (!config.enabled && !loading && configTries++ < 5) loadConfig();
        publishConfig();
        publishState();
        return;
      }
      if (!config.enabled) return;
      if (data.type === 'CHAT_SEND') {
        var text = typeof data.text === 'string' ? data.text.trim().slice(0, MAX_TEXT) : '';
        if (text) sendMessage(text);
      } else if (data.type === 'CHAT_HANDOFF') {
        handoff();
      } else if (data.type === 'CHAT_ACTIVE') {
        active = data.active === true;
        if (active && session) refresh();
        else schedule();
      } else if (data.type === 'CHAT_NEW') {
        endSession('');
      }
    });

    // A config sent while the iframe was still loading is lost, so send it again once it has loaded.
    iframe.addEventListener('load', function () {
      publishConfig();
      publishState();
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && active && session) refresh();
    });

    return loadConfig();
  }

  window.MyPowerlyChat = { start: start };
})();
