'use strict';

/**
 * Dev helper: evaluate an expression inside the running renderer through the
 * Chrome DevTools Protocol. Used to drive the HUD for verification screenshots
 * without touching the user's mouse or keyboard.
 *
 *   node tools/cdp.js "SK.bus.emit('set-alert', true)"
 */

const PORT = process.env.SKYNET_CDP_PORT || 9222;

async function main() {
  const expression = process.argv.slice(2).join(' ');
  if (!expression) throw new Error('usage: node tools/cdp.js "<expression>"');

  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const page = targets.find((t) => t.type === 'page' && t.url.includes('index.html'));
  if (!page) throw new Error('renderer target not found');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  const result = await new Promise((resolve, reject) => {
    const id = 1;
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== id) return;
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    };
    ws.send(JSON.stringify({
      id,
      method: 'Runtime.evaluate',
      params: { expression, awaitPromise: true, returnByValue: true },
    }));
    setTimeout(() => reject(new Error('timeout')), 15000);
  });

  ws.close();
  const r = result.result || {};
  console.log(result.exceptionDetails ? `EXCEPTION: ${result.exceptionDetails.text}` : JSON.stringify(r.value ?? r.description ?? null));
}

main().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
