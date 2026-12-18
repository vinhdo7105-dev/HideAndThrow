// Client-side Auth & Cloud Profile Sync + Leaderboard API client

const STORAGE_AUTH_TOKEN_KEY = "ht_auth_token_v1";

export class AuthClient {
  constructor() {
    this.token = this._loadToken();
    this.user = null;
    this._saveTimer = null;
  }

  _loadToken() {
    try {
      return localStorage.getItem(STORAGE_AUTH_TOKEN_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  _setToken(token) {
    this.token = token || "";
    try {
      if (this.token) {
        localStorage.setItem(STORAGE_AUTH_TOKEN_KEY, this.token);
      } else {
        localStorage.removeItem(STORAGE_AUTH_TOKEN_KEY);
      }
    } catch (_) {}
  }

  isLoggedIn() {
    return !!(this.token && this.user);
  }

  async _requestJson(path, { method = "GET", body = null, auth = false } = {}) {
    const headers = {};
    if (body !== null) {
      headers["Content-Type"] = "application/json; charset=utf-8";
    }
    if (auth && this.token) {
      headers["Authorization"] = `Bearer ${this.token}`;
    }

    const res = await fetch(path, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });

    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }

    if (!res.ok) {
      const err = new Error((data && data.message) || `Lỗi HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async restoreSession() {
    if (!this.token) {
      this.user = null;
      return null;
    }
    try {
      const data = await this._requestJson("/api/auth/me", { method: "GET", auth: true });
      this.user = data.user || null;
      return { user: this.user, profile: data.profile || null };
    } catch (err) {
      if (err && (err.status === 401 || err.status === 403)) {
        this._setToken("");
        this.user = null;
      }
      return null;
    }
  }

  async register({ username, password, nickname, guestProfile = null }) {
    const data = await this._requestJson("/api/auth/register", {
      method: "POST",
      body: { username, password, nickname, guestProfile },
    });
    this._setToken(data.token || "");
    this.user = data.user || null;
    return { user: this.user, profile: data.profile || null };
  }

  async login({ username, password }) {
    const data = await this._requestJson("/api/auth/login", {
      method: "POST",
      body: { username, password },
    });
    this._setToken(data.token || "");
    this.user = data.user || null;
    return { user: this.user, profile: data.profile || null };
  }

  async logout() {
    if (this.token) {
      try {
        await this._requestJson("/api/auth/logout", { method: "POST", auth: true });
      } catch (_) {}
    }
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this._setToken("");
    this.user = null;
  }

  saveProfile(profile, immediate = false) {
    if (!this.isLoggedIn() || !profile) return Promise.resolve(false);
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }

    const push = async () => {
      try {
        await this._requestJson("/api/auth/profile", {
          method: "PUT",
          auth: true,
          body: { profile },
        });
        return true;
      } catch (_) {
        return false;
      }
    };

    if (immediate) {
      return push();
    }
    return new Promise((resolve) => {
      this._saveTimer = setTimeout(async () => {
        this._saveTimer = null;
        resolve(await push());
      }, 500);
    });
  }

  async fetchLeaderboard() {
    return this._requestJson("/api/leaderboard", { method: "GET" });
  }
}
