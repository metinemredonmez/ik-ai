// Paylaşılan oturum + API yardımcısı (tüm sayfalar kullanır).
const IKAI = {
  session() {
    try { return JSON.parse(localStorage.getItem("ikai_session") || "null"); }
    catch { return null; }
  },
  setSession(s) { localStorage.setItem("ikai_session", JSON.stringify(s)); },
  clear() { localStorage.removeItem("ikai_session"); },
  headers(extra) {
    const s = this.session();
    const h = Object.assign({ "Content-Type": "application/json" }, extra || {});
    if (s && s.token) h["Authorization"] = "Bearer " + s.token;
    return h;
  },
  async api(path, opts = {}) {
    const o = Object.assign({}, opts);
    o.headers = this.headers(opts.headers);
    if (o.body && typeof o.body !== "string") o.body = JSON.stringify(o.body);
    const r = await fetch(path, o);
    const ct = r.headers.get("content-type") || "";
    const data = ct.includes("json") ? await r.json() : await r.text();
    if (!r.ok) throw new Error((data && data.detail) || ("HTTP " + r.status));
    return data;
  },
  logout() { this.clear(); location.href = "/login.html"; },
  requireRole(role) {
    const s = this.session();
    if (!s || s.user.role !== role) {
      location.href = "/login.html?next=" + encodeURIComponent(location.pathname);
      throw new Error("yetki yok");
    }
    return s;
  },
};
