# Integrating E.D.I.T.H. Cloud Bridge with `INDEX.html`

Your existing `INDEX.html` at `https://opbwolf59.github.io/E.D.I.T.H/` is **preserved intact**.
When the bridge is not configured or offline, `INDEX.html` continues to talk directly to Groq as before.

## Minimal Non-Destructive Integration

1. Copy `edith-bridge-adapter.js` into your repository (e.g. `js/edith-bridge-adapter.js`).
2. Include it before `</body>` in `INDEX.html`:

```html
<script src="./js/edith-bridge-adapter.js"></script>
<script>
  // Initialize only when you have a short-lived website token
  window.edithBridge = new window.EdithBridgeClient({
    bridgeUrl: 'https://edith-cloud-bridge.<your-subdomain>.workers.dev',
    sessionId: '<session-id>',
    accessToken: '<short-lived-jwt>'
  });
  window.edithBridge.connect();
</script>
```

3. Inside `sendMessage()` (after `addMessage('user', text)`), optionally mirror the user message to the bridge:

```js
if (window.edithBridge) {
  window.edithBridge.sendEvent('chat.message', { text, executeAi: false });
}
```

4. Inside `sendMessage()` (after `addMessage('edith', reply)`), optionally mirror the assistant reply to the ESP32:

```js
if (window.edithBridge) {
  window.edithBridge.sendEvent('assistant.message', { text: reply });
}
```
