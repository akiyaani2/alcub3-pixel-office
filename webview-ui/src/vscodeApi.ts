// Replaced VS Code API with WebSocket client for standalone mode

let ws: WebSocket | null = null;

function getWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function connect() {
  ws = new WebSocket(getWsUrl());

  ws.onopen = () => {
    console.log('[WS] Connected to ALCUB3 Pixel Office server');
  };

  ws.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      // Dispatch to all registered handlers as a MessageEvent-like object
      const event = new MessageEvent('message', { data });
      window.dispatchEvent(event);
    } catch {}
  };

  ws.onclose = () => {
    console.log('[WS] Disconnected, reconnecting in 3s...');
    setTimeout(connect, 3000);
  };

  ws.onerror = () => {
    ws?.close();
  };
}

// Auto-connect on import
connect();

// Shim the vscode.postMessage interface — sends to WebSocket server
export const vscode = {
  postMessage(msg: unknown): void {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  },
};
