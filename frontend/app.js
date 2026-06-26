// İK-AI aday uygulaması — vanilla JS.
// İki mod: (1) girişli "token modu" (aktör token'dan gelir), (2) girişsiz "demo modu" (actor_id dropdown).
const $ = (s) => document.querySelector(s);
const api = (p, opts = {}) => IKAI.api(p, opts);

const state = {
  role: "candidate",
  actorId: null,
  cards: [],
  idx: 0,
  currentMatchId: null,
  tokenMode: false,    // girişli aday mı?
};

const scoreColor = (s) =>
  s >= 80 ? "#2ecc71" : s >= 60 ? "#ffd23f" : s >= 40 ? "#ff7a45" : "#ff5470";

// ---------- mod / oturum kurulumu ----------
function setupSession() {
  const sess = IKAI.session();
  const bar = $("#authbar");
  if (sess && sess.user.role === "candidate") {
    state.tokenMode = true;
    state.role = "candidate";
    $("#roleSwitch").hidden = true;
    document.querySelector(".actor-pick").hidden = true;
    $("#candControls").hidden = false;
    bar.innerHTML = `<span class="who">👤 ${sess.user.name}</span><button class="link" onclick="IKAI.logout()">Çıkış</button>`;
  } else if (sess) {
    // işveren/admin: bu sayfa adaya özel — paneline yönlendir bağlantısı
    const panel = sess.user.role === "employer" ? "/employer.html" : "/admin.html";
    bar.innerHTML = `<a class="link" href="${panel}">${sess.user.role === "employer" ? "İşveren paneli" : "Admin paneli"} →</a>
      <button class="link" onclick="IKAI.logout()">Çıkış</button>`;
  } else {
    bar.innerHTML = `<a class="link" href="/login.html">Giriş / Kayıt</a>`;
  }
}

// ---------- aktör seçimi (yalnızca demo modu) ----------
async function loadActors() {
  if (state.tokenMode) return;
  const sel = $("#actorSelect");
  if (state.role === "candidate") {
    $("#actorLabel").textContent = "Aday";
    const { candidates } = await api("/api/candidates");
    sel.innerHTML = candidates.map((c) => `<option value="${c.id}">${c.avatar} ${c.name} — ${c.title}</option>`).join("");
  } else {
    $("#actorLabel").textContent = "İlan";
    const { jobs } = await api("/api/jobs");
    sel.innerHTML = jobs.map((j) => `<option value="${j.id}">${j.logo} ${j.company} — ${j.title}</option>`).join("");
  }
  state.actorId = Number(sel.value);
}

// ---------- feed ----------
function feedUrl() {
  return state.tokenMode ? `/api/feed?role=candidate` : `/api/feed?role=${state.role}&actor_id=${state.actorId}`;
}
async function loadFeed() {
  const { cards } = await api(feedUrl());
  state.cards = cards;
  state.idx = 0;
  renderStack();
  refreshMatchBadge();
}

function renderStack() {
  const stack = $("#cardStack");
  stack.innerHTML = "";
  const remaining = state.cards.slice(state.idx, state.idx + 2).reverse();
  if (remaining.length === 0) {
    stack.innerHTML = `<div class="empty"><div class="big">🫠</div><b>Şimdilik bu kadar</b><p>Yeni kartlar için filtreleri genişlet ya da rolü değiştir.</p></div>`;
    return;
  }
  remaining.forEach((card, i) => {
    const isTop = i === remaining.length - 1;
    const el = buildCard(card);
    if (!isTop) el.classList.add("behind");
    else attachDrag(el, card);
    stack.appendChild(el);
  });
}

function buildCard(card) {
  const el = document.createElement("div");
  el.className = "swipe-card";
  const s = card.match.score;
  el.style.setProperty("--score", s);
  el.style.setProperty("--score-color", scoreColor(s));
  const reasons =
    card.match.pros.map((p) => `<div class="reason pro">${p}</div>`).join("") +
    card.match.cons.map((c) => `<div class="reason con">${c}</div>`).join("");

  if (card.type === "job") {
    const sal = card.salary_min && card.salary_max
      ? `${fmt(card.salary_min)}–${fmt(card.salary_max)} ${card.currency}` : "Maaş belirtilmemiş";
    el.innerHTML = `
      <div class="stamp like">BEĞEN</div><div class="stamp nope">GEÇ</div>
      <div class="card-head">
        <div class="score-ring"><span>%${s}</span></div>
        <div class="card-logo">${card.company.logo} ${card.company.verified ? '<span class="verified">✓ Doğrulanmış</span>' : ""}</div>
        <div class="card-title">${card.title}</div>
        <div class="card-sub">${card.company.name} · ${card.city} · ${modeTr(card.work_mode)}</div>
      </div>
      <div class="card-body">
        <div class="kv">
          <span class="chip salary">💰 ${sal}</span>
          <span class="chip">${senTr(card.seniority)}</span>
          <span class="chip">${card.min_years}+ yıl</span>
        </div>
        <div class="kv">${card.must_skills.map((x) => `<span class="chip must">${x}</span>`).join("")}
          ${card.nice_skills.map((x) => `<span class="chip">${x}</span>`).join("")}</div>
        <p class="desc">${card.description}</p>
        ${card.liked_you ? `<span class="liked-you">⚡ Bu şirket seni beğendi — sağa kaydır = anında eşleşme</span>` : ""}
        <div class="reasons"><h4>Neden %${s} eşleşme?</h4>${reasons}</div>
      </div>`;
  } else {
    const sal = `${fmt(card.salary_expect_min)}–${fmt(card.salary_expect_max)} ${card.currency}`;
    el.innerHTML = `
      <div class="stamp like">GÖRÜŞ</div><div class="stamp nope">GEÇ</div>
      <div class="card-head cand">
        <div class="score-ring"><span>%${s}</span></div>
        <div class="card-logo">${card.avatar}</div>
        <div class="card-title">${card.name}</div>
        <div class="card-sub">${card.title} · ${card.years} yıl · ${card.city}</div>
      </div>
      <div class="card-body">
        <div class="kv">
          <span class="chip salary">💰 ${sal}</span>
          <span class="chip ${card.status === "active" ? "ok" : ""}">${statusTr(card.status)}</span>
          <span class="chip">${modeTr(card.work_mode_pref)}</span>
        </div>
        <div class="kv">${card.skills.map((x) => `<span class="chip">${x}</span>`).join("")}</div>
        <p class="desc">${card.bio}</p>
        ${card.liked_you ? `<span class="liked-you">⚡ Bu aday ilanını beğendi — sağa kaydır = anında eşleşme</span>` : ""}
        <div class="reasons"><h4>Neden %${s} eşleşme?</h4>${reasons}</div>
      </div>`;
  }
  return el;
}

// ---------- sürükleme ----------
function attachDrag(el, card) {
  let startX = 0, dx = 0, dragging = false;
  const like = el.querySelector(".stamp.like");
  const nope = el.querySelector(".stamp.nope");
  const down = (e) => { dragging = true; startX = (e.touches ? e.touches[0].clientX : e.clientX); el.style.transition = "none"; };
  const move = (e) => {
    if (!dragging) return;
    const x = (e.touches ? e.touches[0].clientX : e.clientX);
    dx = x - startX;
    el.style.transform = `translate(${dx}px, ${dx / 12}px) rotate(${dx / 18}deg)`;
    like.style.opacity = Math.max(0, dx / 120);
    nope.style.opacity = Math.max(0, -dx / 120);
  };
  const up = () => {
    if (!dragging) return;
    dragging = false;
    el.style.transition = "transform .25s ease, opacity .25s ease";
    if (dx > 110) return fling(el, card, "right");
    if (dx < -110) return fling(el, card, "left");
    el.style.transform = ""; like.style.opacity = nope.style.opacity = 0;
  };
  el.addEventListener("mousedown", down); window.addEventListener("mousemove", move); window.addEventListener("mouseup", up);
  el.addEventListener("touchstart", down, { passive: true }); el.addEventListener("touchmove", move, { passive: true }); el.addEventListener("touchend", up);
}

function fling(el, card, direction) {
  const off = direction === "right" ? 600 : -600;
  el.style.transform = `translate(${off}px, -40px) rotate(${off / 18}deg)`;
  el.style.opacity = "0";
  setTimeout(() => doSwipe(card, direction), 180);
}

async function doSwipe(card, direction) {
  const body = state.tokenMode
    ? { role: "candidate", target_id: card.id, direction }
    : { role: state.role, actor_id: state.actorId, target_id: card.id, direction };
  const res = await api("/api/swipe", { method: "POST", body });
  state.idx++;
  renderStack();
  refreshMatchBadge();
  if (res.matched) showMatch(res);
}

function programmaticSwipe(direction) {
  const top = $("#cardStack .swipe-card:not(.behind)");
  const card = state.cards[state.idx];
  if (!top || !card) return;
  fling(top, card, direction === "super" ? "right" : direction);
}

function showMatch(res) {
  const m = res.match_card;
  $("#matchFaces").innerHTML = state.role === "candidate"
    ? `<span>🧑‍💻</span><span>💞</span><span>${m.job.logo}</span>`
    : `<span>${m.candidate.avatar}</span><span>💞</span><span>🏢</span>`;
  $("#matchSubtitle").innerHTML = `<b>${m.candidate.name}</b> ↔ <b>${m.job.title} @ ${m.job.company}</b><br>Uyum: %${m.score}`;
  state.currentMatchId = res.match_id;
  $("#matchModal").hidden = false;
}

// ---------- eşleşmeler + sohbet ----------
function matchesUrl() {
  return state.tokenMode ? `/api/matches?role=candidate` : `/api/matches?role=${state.role}&actor_id=${state.actorId}`;
}
async function refreshMatchBadge() {
  const { matches } = await api(matchesUrl());
  $("#matchBadge").textContent = matches.length;
  return matches;
}
async function renderMatches() {
  const matches = await refreshMatchBadge();
  const list = $("#matchList");
  if (!matches.length) { list.innerHTML = `<div class="match-empty">Henüz eşleşme yok.<br>Keşfet'te sağa kaydırmaya başla 👉</div>`; return; }
  list.innerHTML = matches.map((m) => {
    const face = state.role === "candidate" ? m.company.logo : m.candidate.avatar;
    const title = state.role === "candidate" ? m.job.title : m.candidate.name;
    const sub = state.role === "candidate" ? m.company.name : m.candidate.title;
    return `<div class="match-row" data-mid="${m.match_id}"><div class="face">${face}</div>
      <div class="mt"><b>${title}</b><small>${sub}${m.last_message ? " · " + m.last_message : ""}</small></div>
      <div class="pct">%${m.score}</div></div>`;
  }).join("");
  list.querySelectorAll(".match-row").forEach((row) => row.addEventListener("click", () => openChat(Number(row.dataset.mid))));
}
async function openChat(mid) {
  state.currentMatchId = mid;
  const m = await api(`/api/match/${mid}`);
  $("#chatTitle").innerHTML = `${m.company.logo} ${m.job.title} <small style="opacity:.6">@ ${m.company.name} · %${m.score}</small>`;
  renderMessages(m.messages, true);
  $("#chatModal").hidden = false;
}
function renderMessages(messages, withIntro) {
  const body = $("#chatBody");
  body.innerHTML = withIntro ? `<div class="msg sys">🎉 Eşleştiniz! Bir merhaba ile başlayın.</div>` : "";
  messages.forEach((msg) => {
    const d = document.createElement("div");
    d.className = "msg " + (msg.sender_role === state.role ? "me" : "them");
    d.textContent = msg.body;
    body.appendChild(d);
  });
  body.scrollTop = body.scrollHeight;
}

// ---------- CV → profil ----------
$("#cvBtn") && $("#cvBtn").addEventListener("click", () => {
  if (!state.tokenMode) { location.href = "/login.html?next=/"; return; }
  $("#cvModal").hidden = false;
});
$("#cvClose") && $("#cvClose").addEventListener("click", () => ($("#cvModal").hidden = true));
$("#cvParse") && $("#cvParse").addEventListener("click", async () => {
  const text = $("#cvText").value.trim();
  if (!text) return;
  $("#cvResult").innerHTML = "<i>Ayrıştırılıyor…</i>";
  try {
    const r = await api("/api/cv/parse", { method: "POST", body: { text, apply: true } });
    const p = r.profile;
    $("#cvResult").innerHTML = `<div class="cv-ok">✓ Profil güncellendi (kaynak: ${r.source === "llm" ? "Claude LLM" : "kurallı"})</div>
      <div class="cv-row"><b>Unvan:</b> ${p.title}</div>
      <div class="cv-row"><b>Kıdem/Deneyim:</b> ${p.seniority} · ${p.years} yıl</div>
      <div class="cv-row"><b>Yetenekler:</b> ${(p.skills || []).join(", ") || "—"}</div>`;
    loadFeed();
  } catch (e) { $("#cvResult").innerHTML = `<div class="err">${e.message}</div>`; }
});

$("#statusSel") && $("#statusSel").addEventListener("change", async (e) => {
  try { await api("/api/candidate/status", { method: "POST", body: { status: e.target.value } }); }
  catch (err) { alert(err.message); }
});

// ---------- biçimleyiciler ----------
const fmt = (n) => (n || 0).toLocaleString("tr-TR");
const modeTr = (m) => ({ remote: "Uzaktan", hybrid: "Hibrit", office: "Ofis", any: "Farketmez" }[m] || m);
const senTr = (s) => ({ junior: "Junior", mid: "Mid", senior: "Senior", lead: "Lead", principal: "Principal" }[s] || s);
const statusTr = (s) => ({ active: "Aktif arıyor", open: "Tekliflere açık", passive: "Pasif", not_looking: "Aramıyor" }[s] || s);

// ---------- olaylar ----------
$("#roleSwitch").addEventListener("click", async (e) => {
  const btn = e.target.closest("button"); if (!btn) return;
  $("#roleSwitch").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
  state.role = btn.dataset.role;
  await loadActors(); await loadFeed();
});
$("#actorSelect").addEventListener("change", async (e) => { state.actorId = Number(e.target.value); await loadFeed(); });
$(".tabs").addEventListener("click", (e) => {
  const btn = e.target.closest("button"); if (!btn) return;
  $(".tabs").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
  const tab = btn.dataset.tab;
  $("#discover").classList.toggle("active", tab === "discover");
  $("#matches").classList.toggle("active", tab === "matches");
  if (tab === "matches") renderMatches();
});
$("#actions").addEventListener("click", (e) => {
  const btn = e.target.closest("button"); if (!btn) return;
  if (btn.classList.contains("act-info")) {
    const body = $("#cardStack .swipe-card:not(.behind) .card-body");
    if (body) body.scrollTo({ top: body.scrollHeight, behavior: "smooth" });
    return;
  }
  if (btn.classList.contains("act-like")) programmaticSwipe("right");
  if (btn.classList.contains("act-nope")) programmaticSwipe("left");
  if (btn.classList.contains("act-super")) programmaticSwipe("super");
});
document.addEventListener("keydown", (e) => {
  if (!$("#discover").classList.contains("active")) return;
  if (e.key === "ArrowRight") programmaticSwipe("right");
  if (e.key === "ArrowLeft") programmaticSwipe("left");
  if (e.key === "ArrowUp") programmaticSwipe("super");
});
$("#matchKeep").addEventListener("click", () => ($("#matchModal").hidden = true));
$("#matchChat").addEventListener("click", () => { $("#matchModal").hidden = true; if (state.currentMatchId) openChat(state.currentMatchId); });
$("#chatClose").addEventListener("click", () => ($("#chatModal").hidden = true));
$("#chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#chatText").value.trim();
  if (!text || !state.currentMatchId) return;
  $("#chatText").value = "";
  const { messages } = await api(`/api/match/${state.currentMatchId}/message`, {
    method: "POST", body: { sender_role: state.role, body: text },
  });
  renderMessages(messages, true);
});

// ---------- başlat ----------
(async function init() {
  setupSession();
  await loadActors();
  await loadFeed();
})();
