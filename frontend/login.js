// Giriş / kayıt akışı.
const $ = (s) => document.querySelector(s);
let mode = "login";

const dest = (role) =>
  role === "employer" ? "/employer.html" : role === "admin" ? "/admin.html" : "/";

function afterAuth(res) {
  IKAI.setSession({ token: res.token, user: res.user });
  const next = new URLSearchParams(location.search).get("next");
  location.href = next || dest(res.user.role);
}

$("#modeSwitch").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  mode = b.dataset.mode;
  $("#modeSwitch").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
  document.querySelectorAll(".reg-only").forEach((el) => (el.hidden = mode !== "register"));
  $("#submitBtn").textContent = mode === "register" ? "Kayıt ol" : "Giriş yap";
  $("#err").textContent = "";
});

$("#authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#err").textContent = "";
  const email = $("#email").value.trim();
  const password = $("#password").value;
  try {
    if (mode === "register") {
      const res = await IKAI.api("/api/auth/register", {
        method: "POST",
        body: { email, password, role: $("#role").value, name: $("#name").value.trim() || email },
      });
      afterAuth(res);
    } else {
      const res = await IKAI.api("/api/auth/login", { method: "POST", body: { email, password } });
      afterAuth(res);
    }
  } catch (err) {
    $("#err").textContent = err.message;
  }
});

document.querySelectorAll(".demo-logins button").forEach((b) =>
  b.addEventListener("click", async () => {
    try {
      const res = await IKAI.api("/api/auth/login", {
        method: "POST",
        body: { email: b.dataset.email, password: "demo1234" },
      });
      afterAuth(res);
    } catch (err) {
      $("#err").textContent = err.message;
    }
  })
);

// zaten girişliyse yönlendir
const s = IKAI.session();
if (s) location.href = dest(s.user.role);
