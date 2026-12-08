/**
 * E.D.I.T.H. Cloud Bridge — Non-Destructive Website Adapter
 *
 * Hooks into the existing E.D.I.T.H. `INDEX.html` functions (`sendMessage`,
 * `addMessage`, `speak`) without modifying or breaking standalone Groq mode.
 * If the bridge is unconfigured or offline, the website continues working normally.
 */
(function (global) {
  'use strict';

  const DEFAULT_CONFIG = {
    bridgeUrl: 'https://edith-cloud-bridge.edith-abhinav.workers.dev',
    sessionId: '',
    accessToken: '', // Short-lived JWT obtained from your auth flow (never store long-lived secrets here)
    reconnectBaseMs: 1500,
    reconnectMaxMs: 20000
  };

  class EdithBridgeClient {
    constructor(config) {
      this.config = Object.assign({}, DEFAULT_CONFIG, config || {});
      this.ws = null;
      this.seenIds = new Set();
      this.reconnectAttempts = 0;
      this.pingTimer = null;
      this.closedByUser = false;
    }

    isConfigured() {
      return Boolean(this.config.bridgeUrl && this.config.sessionId && this.config.accessToken);
    }

    connect() {
      if (!this.isConfigured()) return;
      this.closedByUser = false;

      const wsBase = this.config.bridgeUrl.replace(/^http/i, 'ws').replace(/\/$/, '');
      const url = `${wsBase}/v1/ws?sessionId=${encodeURIComponent(this.config.sessionId)}&token=${encodeURIComponent(this.config.accessToken)}`;

      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.startHeartbeat();
      };

      ws.onmessage = (evt) => {
        try {
          const event = JSON.parse(evt.data);
          this.handleEvent(event);
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        this.stopHeartbeat();
        if (!this.closedByUser) {
          const delay = Math.min(
            this.config.reconnectMaxMs,
            this.config.reconnectBaseMs * Math.pow(2, this.reconnectAttempts++)
          );
          setTimeout(() => this.connect(), delay);
        }
      };
    }

    startHeartbeat() {
      this.stopHeartbeat();
      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.sendEvent('ping', {});
        }
      }, 25000);
    }

    stopHeartbeat() {
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
    }

    sendEvent(type, payload) {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
      const id = 'evt_' + Math.random().toString(36).slice(2, 14) + Date.now().toString(36);
      this.seenIds.add(id);
      this.ws.send(
        JSON.stringify({
          v: '1.0',
          id,
          type,
          sessionId: this.config.sessionId,
          senderRole: 'website',
          ts: Date.now(),
          payload: payload || {}
        })
      );
      return true;
    }

    handleEvent(event) {
      if (!event || !event.id || this.seenIds.has(event.id)) return;
      this.seenIds.add(event.id);

      if (event.type === 'transcript' || event.type === 'chat.message') {
        if (event.senderRole === 'device' && event.payload && event.payload.text) {
          if (typeof global.addMessage === 'function') {
            global.addMessage('user', `[ESP32] ${event.payload.text}`);
          }
        }
      } else if (event.type === 'assistant.message') {
        if (event.senderRole !== 'website' && event.payload && event.payload.text) {
          if (typeof global.addMessage === 'function') {
            global.addMessage('edith', event.payload.text);
          }
          if (typeof global.speak === 'function') {
            global.speak(event.payload.text);
          }
        }
      }
    }

    disconnect() {
      this.closedByUser = true;
      this.stopHeartbeat();
      if (this.ws) this.ws.close(1000, 'Client disconnect');
    }
  }

  global.EdithBridgeClient = EdithBridgeClient;
})(window);
