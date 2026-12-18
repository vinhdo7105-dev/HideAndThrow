// Lightweight WebSocket client for 4-player Online Hide & Throw rooms

export function buildWebSocketUrl(serverUrl) {
  const raw = (serverUrl || "").trim();
  if (!raw) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws`;
  }

  let normalized = raw;
  if (!/^(https?|wss?):\/\//i.test(normalized)) {
    normalized = `http://${normalized}`;
  }

  try {
    const parsed = new URL(normalized);
    const wsProto = parsed.protocol === "https:" || parsed.protocol === "wss:" ? "wss:" : "ws:";
    const basePath = parsed.pathname.replace(/\/+$/, "");
    const wsPath = basePath.endsWith("/ws") ? basePath : `${basePath}/ws`;
    return `${wsProto}//${parsed.host}${wsPath}`;
  } catch (_) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws`;
  }
}

export class NetClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.selfId = null;
    this.roomCode = "";
    this.handlers = {};
  }

  on(eventName, fn) {
    this.handlers[eventName] = fn;
  }

  _emit(eventName, data) {
    if (this.handlers[eventName]) {
      this.handlers[eventName](data);
    }
  }

  connect(serverUrl, joinPayload) {
    this.disconnect();
    const wsUrl = buildWebSocketUrl(serverUrl);

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      const timeoutId = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch (_) {}
          reject(new Error("Kết nối server quá thời gian (timeout)."));
        }
      }, 6500);

      ws.addEventListener("open", () => {
        this.connected = true;
        ws.send(JSON.stringify({ type: "join", ...joinPayload }));
      });

      ws.addEventListener("message", (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch (_) {
          return;
        }

        if (msg.type === "welcome") {
          this.selfId = msg.selfId;
          this.roomCode = msg.room;
          if (!settled) {
            settled = true;
            clearTimeout(timeoutId);
            resolve(msg);
          }
          this._emit("welcome", msg);
          return;
        }

        if (msg.type === "error") {
          if (!settled) {
            settled = true;
            clearTimeout(timeoutId);
            reject(new Error(msg.message || "Không thể vào phòng."));
          } else {
            this._emit("error", msg);
          }
          return;
        }

        this._emit(msg.type, msg);
      });

      ws.addEventListener("error", () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          reject(new Error("Không kết nối được tới server WebSocket."));
        }
      });

      ws.addEventListener("close", () => {
        const wasConnected = this.connected;
        this.connected = false;
        if (!settled) {
          settled = true;
          clearTimeout(timeoutId);
          reject(new Error("Kết nối tới server đã bị đóng."));
        } else if (wasConnected) {
          this._emit("disconnect", {});
        }
      });
    });
  }

  _send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  sendState(state) {
    this._send({ type: "state", ...state });
  }

  sendThrow(origin, dir, charge, scoped = false, empowered = false) {
    this._send({ type: "throw", origin, dir, charge, scoped: !!scoped, empowered: !!empowered });
  }

  sendSkill(payload) {
    this._send({ type: "skill", ...payload });
  }

  sendPickup(pileId) {
    this._send({ type: "pickup", pileId });
  }

  sendHit(hitPayload) {
    this._send({ type: "hit", ...hitPayload });
  }

  sendRestart() {
    this._send({ type: "restart" });
  }

  sendChat(text, isEmote = false) {
    this._send({ type: "chat", text, isEmote: !!isEmote });
  }

  sendPing(ts) {
    this._send({ type: "ping", ts });
  }

  disconnect() {
    this.connected = false;
    this.selfId = null;
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try { old.close(); } catch (_) {}
    }
  }
}
