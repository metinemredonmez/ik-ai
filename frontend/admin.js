// Admin paneli.
const $ = (s) => document.querySelector(s);
const session = IKAI.requireRole("admin");

$("#authbar").innerHTML = `<span class="who">🛡️ ${session.user.name}</span>
  <button class="link" onclick="IKAI.logout()">Çıkış</button>`;

const STAT_TR = {
  candidates: "Aday", companies: "Şirket", verified_companies: "Doğrulanmış şirket",
  jobs: "İlan", users: "Kullanıcı", swipes: "Kaydırma", matches: "Eşleşme",
  messages: "Mesaj", open_reports: "Açık şikâyet", hired: "İşe alım",
};

async function loadStats() {
  const s = await IKAI.api("/api/admin/stats");
  $("#stats").innerHTML = Object.entries(s).map(([k, v]) =>
    `<div class="stat"><div class="stat-n">${v}</div><div class="stat-l">${STAT_TR[k] || k}</div></div>`).join("");
}

async function loadCompanies() {
  const { companies } = await IKAI.api("/api/admin/companies");
  $("#companyTbl").innerHTML = `<table class="tbl"><thead><tr>
    <th>Şirket</th><th>Cevap oranı</th><th>Ort. yanıt</th><th>Durum</th><th></th></tr></thead><tbody>${
    companies.map((c) => `<tr>
      <td>${c.logo} ${c.name}</td>
      <td>%${c.response_rate}</td>
      <td>${c.avg_response_hours} sa</td>
      <td>${c.verified ? '<span class="pill ok">✓ Doğrulanmış</span>' : '<span class="pill">Doğrulanmamış</span>'}</td>
      <td><button class="mini" data-id="${c.id}" data-v="${c.verified ? 0 : 1}">${c.verified ? "Kaldır" : "Doğrula"}</button></td>
    </tr>`).join("")}</tbody></table>`;
  $("#companyTbl").querySelectorAll("button").forEach((b) =>
    b.onclick = async () => {
      await IKAI.api(`/api/admin/companies/${b.dataset.id}/verify`, { method: "POST", body: { verified: b.dataset.v === "1" } });
      loadCompanies(); loadStats();
    });
}

async function loadReports() {
  const { reports } = await IKAI.api("/api/admin/reports");
  $("#reportTbl").innerHTML = reports.length ? `<table class="tbl"><thead><tr>
    <th>Hedef</th><th>Sebep</th><th>Durum</th><th></th></tr></thead><tbody>${
    reports.map((r) => `<tr>
      <td>${r.target_type} #${r.target_id}</td><td>${r.reason}</td>
      <td><span class="pill ${r.status === "open" ? "" : "ok"}">${r.status === "open" ? "Açık" : "Çözüldü"}</span></td>
      <td>${r.status === "open" ? `<button class="mini" data-id="${r.id}">Çöz</button>` : ""}</td>
    </tr>`).join("")}</tbody></table>` : `<p class="muted-note">Açık şikâyet yok.</p>`;
  $("#reportTbl").querySelectorAll("button").forEach((b) =>
    b.onclick = async () => { await IKAI.api(`/api/admin/reports/${b.dataset.id}/resolve`, { method: "POST" }); loadReports(); loadStats(); });
}

async function loadUsers() {
  const { users } = await IKAI.api("/api/admin/users");
  $("#userTbl").innerHTML = `<table class="tbl"><thead><tr><th>E-posta</th><th>Ad</th><th>Rol</th></tr></thead><tbody>${
    users.map((u) => `<tr><td>${u.email}</td><td>${u.name}</td><td><span class="pill">${u.role}</span></td></tr>`).join("")}</tbody></table>`;
}

async function loadAudit() {
  const { logs } = await IKAI.api("/api/admin/audit");
  $("#auditTbl").innerHTML = logs.length ? `<table class="tbl"><thead><tr><th>Aktör</th><th>Eylem</th><th>Detay</th></tr></thead><tbody>${
    logs.map((l) => `<tr><td>${l.actor}</td><td><span class="pill">${l.action}</span></td><td>${l.detail}</td></tr>`).join("")}</tbody></table>` : `<p class="muted-note">Kayıt yok.</p>`;
}

$(".tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  $(".tabs").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  const tab = b.dataset.tab;
  ["overview", "companies", "reports", "users", "audit"].forEach((t) => $("#" + t).classList.toggle("active", t === tab));
  ({ overview: loadStats, companies: loadCompanies, reports: loadReports, users: loadUsers, audit: loadAudit }[tab])();
});

loadStats();
