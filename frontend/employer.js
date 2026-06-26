// İşveren paneli: aday keşfet (inceleme listesi) + ilanlar + pipeline kanban.
const $ = (s) => document.querySelector(s);
const session = IKAI.requireRole("employer");
const fmt = (n) => (n || 0).toLocaleString("tr-TR");
const STAGE_TR = { matched: "Eşleşti", interview: "Ön görüşme", technical: "Teknik",
  offer: "Teklif", hired: "İşe alındı", rejected: "Olumsuz" };

const state = { jobId: null };

$("#authbar").innerHTML = `<span class="who">🏢 ${session.user.name}</span>
  <button class="link" onclick="IKAI.logout()">Çıkış</button>`;

async function loadJobs() {
  const { jobs } = await IKAI.api("/api/employer/jobs");
  const sel = $("#jobSelect");
  sel.innerHTML = jobs.map((j) => `<option value="${j.id}">${j.title}</option>`).join("")
    || `<option value="">(ilan yok — ekleyin)</option>`;
  state.jobId = jobs.length ? Number(sel.value) : null;
  renderJobList(jobs);
}

function renderJobList(jobs) {
  $("#jobList").innerHTML = jobs.length
    ? jobs.map((j) => `<div class="job-row"><b>${j.title}</b>
        <small>${j.city} · ${j.work_mode} · 💰 ${fmt(j.salary_min)}–${fmt(j.salary_max)} ${j.currency}</small></div>`).join("")
    : `<p class="muted-note">Henüz ilan yok. Sağdaki formla ekleyin.</p>`;
}

// ---- Aday Keşfet (inceleme listesi) ----
async function loadDiscover() {
  if (!state.jobId) { $("#candList").innerHTML = `<p class="muted-note">Önce bir ilan oluşturun/seçin.</p>`; return; }
  const { cards } = await IKAI.api(`/api/feed?role=employer&actor_id=${state.jobId}`);
  $("#candList").innerHTML = cards.length ? "" : `<p class="muted-note">Bu ilan için değerlendirilecek aday kalmadı.</p>`;
  cards.forEach((c) => $("#candList").appendChild(reviewCard(c)));
}

function reviewCard(c) {
  const s = c.match.score;
  const reasons = c.match.pros.map((p) => `<div class="reason pro">${p}</div>`).join("")
    + c.match.cons.map((x) => `<div class="reason con">${x}</div>`).join("");
  const el = document.createElement("div");
  el.className = "review-card";
  el.innerHTML = `
    <div class="rc-head">
      <div class="rc-face">${c.avatar}</div>
      <div class="rc-id"><b>${c.name}</b><small>${c.title} · ${c.years} yıl · ${c.city}</small></div>
      <div class="rc-score" style="--score:${s};--sc:${s>=80?'#2ecc71':s>=60?'#ffd23f':'#ff7a45'}">%${s}</div>
    </div>
    <div class="kv">${c.skills.map((x) => `<span class="chip">${x}</span>`).join("")}</div>
    ${c.liked_you ? `<span class="liked-you">⚡ Bu aday ilanını beğendi — "Görüş" anında eşleşir</span>` : ""}
    <div class="reasons">${reasons}</div>
    <div class="rc-actions">
      <button class="btn-ghost pass">Geç</button>
      <button class="btn-primary like">Görüş 💬</button>
    </div>`;
  el.querySelector(".pass").onclick = () => decide(c, "left", el);
  el.querySelector(".like").onclick = () => decide(c, "right", el);
  return el;
}

async function decide(c, direction, el) {
  el.style.opacity = ".4"; el.style.pointerEvents = "none";
  const res = await IKAI.api("/api/swipe", {
    method: "POST",
    body: { role: "employer", actor_id: state.jobId, target_id: c.id, direction },
  });
  el.remove();
  if (res.matched) {
    $("#matchSubtitle").innerHTML = `<b>${res.match_card.candidate.name}</b> ile eşleştiniz · uyum %${res.match_card.score}`;
    $("#matchModal").hidden = false;
  }
}
$("#matchKeep").onclick = () => ($("#matchModal").hidden = true);

// ---- Yeni ilan ----
$("#jobForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#jobErr").textContent = ""; $("#jobOk").textContent = "";
  const csv = (id) => $(id).value.split(",").map((x) => x.trim()).filter(Boolean);
  try {
    await IKAI.api("/api/employer/jobs", {
      method: "POST",
      body: {
        title: $("#j_title").value.trim(),
        salary_min: Number($("#j_smin").value), salary_max: Number($("#j_smax").value),
        seniority: $("#j_sen").value, work_mode: $("#j_mode").value,
        city: $("#j_city").value.trim(), min_years: Number($("#j_years").value) || 0,
        must_skills: csv("#j_must"), nice_skills: csv("#j_nice"), description: $("#j_desc").value.trim(),
      },
    });
    $("#jobOk").textContent = "İlan yayınlandı ✓";
    $("#jobForm").reset();
    loadJobs();
  } catch (err) {
    $("#jobErr").textContent = err.message;
  }
});

// ---- Pipeline kanban ----
async function loadPipeline() {
  if (!state.jobId) { $("#board").innerHTML = `<p class="muted-note">Önce bir ilan seçin.</p>`; return; }
  const data = await IKAI.api(`/api/employer/pipeline?job_id=${state.jobId}`);
  $("#board").innerHTML = data.order.map((st) => {
    const items = (data.columns[st] || []).map((m) => pipeCard(m, st, data.order)).join("");
    return `<div class="col"><h3>${STAGE_TR[st]} <span class="cnt">${(data.columns[st]||[]).length}</span></h3>${items}</div>`;
  }).join("");
  $("#board").querySelectorAll("[data-move]").forEach((b) =>
    b.onclick = () => moveStage(Number(b.dataset.mid), b.dataset.move));
}

function pipeCard(m, stage, order) {
  const i = order.indexOf(stage);
  const next = order[i + 1], prevReject = "rejected";
  const fwd = next && next !== "rejected"
    ? `<button class="mini" data-mid="${m.match_id}" data-move="${next}">→ ${STAGE_TR[next]}</button>` : "";
  const rej = stage !== "rejected" && stage !== "hired"
    ? `<button class="mini reject" data-mid="${m.match_id}" data-move="rejected">✕</button>` : "";
  return `<div class="pcard"><div class="pc-top"><span>${m.candidate.avatar} <b>${m.candidate.name}</b></span><span class="pct">%${m.score}</span></div>
    <small>${m.candidate.title}</small><div class="pc-actions">${fwd}${rej}</div></div>`;
}

async function moveStage(mid, status) {
  await IKAI.api(`/api/employer/pipeline/${mid}/status`, { method: "POST", body: { status } });
  loadPipeline();
}

// ---- tabs / job switch ----
$(".tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  $(".tabs").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  ["discover", "jobs", "pipeline"].forEach((t) => $("#" + t).classList.toggle("active", t === b.dataset.tab));
  if (b.dataset.tab === "discover") loadDiscover();
  if (b.dataset.tab === "pipeline") loadPipeline();
});
$("#jobSelect").addEventListener("change", (e) => {
  state.jobId = Number(e.target.value);
  loadDiscover();
});

(async function init() { await loadJobs(); await loadDiscover(); })();
