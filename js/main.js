// Comportamento da landing EUC: idioma, navegação, revelação, vídeo, gráfico NDVI e formulário.
import { initHero } from "./hero-cow.js";
import { initMotion, splitAll } from "./motion.js";

document.documentElement.classList.add("js");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Endereço usado pela coordenação com parceiros (confirmado pelo Talys a 17/12/2026).
const CONTACT_EMAIL = "projects@eurounionconsult.com";

/* ───── Idioma PT / EN ─────
   O PT está no HTML; o EN em data-en. Guardamos o PT para poder voltar. */
const i18nEls = [...document.querySelectorAll("[data-en]")];
i18nEls.forEach((el) => { el.dataset.pt = el.innerHTML; });
const langBtn = document.getElementById("lang");
const TXT = {
  pt: { sent: "A abrir o seu cliente de email…", invalid: "Preencha nome, um email válido e o projeto.", play: "Reproduzir vídeo", pause: "Pausar vídeo" },
  en: { sent: "Opening your email client…", invalid: "Please fill in name, a valid email and your project.", play: "Play video", pause: "Pause video" },
};
let lang = "pt";
function setLang(next) {
  lang = next;
  document.documentElement.lang = next;
  const ttl = document.documentElement.dataset[next === "en" ? "titleEn" : "titlePt"];
  if (ttl) document.title = ttl;
  i18nEls.forEach((el) => { el.innerHTML = next === "en" ? el.dataset.en : el.dataset.pt; });
  langBtn.textContent = next === "en" ? "PT" : "EN";
  try { localStorage.setItem("euc.lang", next); } catch { /* modo privado: ignora */ }
  if (ndviCanvas) drawNdvi();
  if (motionReady) splitAll(true); // o innerHTML novo perdeu a divisão por palavras
}
let motionReady = false;
langBtn.addEventListener("click", () => setLang(lang === "pt" ? "en" : "pt"));
let saved = null;
try { saved = localStorage.getItem("euc.lang"); } catch { /* sem storage */ }
// Ordem: ?lang= no link → escolha guardada do visitante → idioma por defeito do site.
const fromUrl = new URLSearchParams(location.search).get("lang");
const pick = (v) => (v === "en" || v === "pt" ? v : null);
const initial = pick(fromUrl) || pick(saved) || pick(document.documentElement.dataset.defaultLang) || "pt";

/* ───── Navegação ───── */
const nav = document.getElementById("nav");
const burger = document.getElementById("burger");
const hasHero = !!document.querySelector(".hero");
const onScroll = () => nav.classList.toggle("is-solid", !hasHero || window.scrollY > window.innerHeight * 0.6);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();
burger.addEventListener("click", () => {
  const open = nav.classList.toggle("is-open");
  burger.setAttribute("aria-expanded", String(open));
});
nav.querySelectorAll(".nav__links a").forEach((a) => a.addEventListener("click", () => {
  nav.classList.remove("is-open");
  burger.setAttribute("aria-expanded", "false");
}));

/* ───── Revelação ao rolar (com atraso escalonado por grupo) ───── */
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    const sibs = [...e.target.parentElement.children].filter((n) => n.classList.contains("reveal"));
    e.target.style.transitionDelay = `${Math.max(0, sibs.indexOf(e.target)) * 70}ms`;
    e.target.classList.add("is-in");
    io.unobserve(e.target);
  });
}, { rootMargin: "0px 0px -8% 0px" });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

/* ───── Vídeo do PondiFarm ───── */
const video = document.getElementById("pfVideo");
const playBtn = document.getElementById("pfPlay");
const box = video?.parentElement;
function toggleVideo() {
  if (video.paused) {
    video.play().then(() => box.classList.add("is-playing")).catch((err) => console.error("[video] falhou a reprodução:", err));
  } else {
    video.pause(); box.classList.remove("is-playing");
  }
  playBtn.setAttribute("aria-label", video.paused ? TXT[lang].play : TXT[lang].pause);
}
if (video) {
  playBtn.addEventListener("click", toggleVideo);
  video.addEventListener("click", toggleVideo);
  video.addEventListener("error", () => console.error("[video] erro ao carregar", video.error));
}
// Começa sozinho (sem som) quando entra no ecrã; pausa ao sair.
if (video && !reduced) {
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && e.intersectionRatio > 0.5 && video.paused && !video.dataset.userPaused) toggleVideo();
    else if (!e.isIntersecting && !video.paused) { video.pause(); box.classList.remove("is-playing"); }
  }, { threshold: [0, 0.5] }).observe(video);
  playBtn.addEventListener("click", () => { video.dataset.userPaused = video.paused ? "1" : ""; });
}

/* ───── Gráfico NDVI do ReSoilTwin ─────
   Valores REAIS: Sentinel-2 L2A, AOI Campo Real, agosto de 2026, com máscara SCL ao pixel
   (docs/evidence/2026-08-29-mascara-scl.md no repo resoiltwin). Só datas com a área
   utilizável (04/08, 09/08 e 24/08 ficaram de fora por excesso de nuvem). */
const NDVI = [
  ["01/08", 0.4852], ["06/08", 0.4658], ["08/08", 0.4338], ["11/08", 0.4750],
  ["16/08", 0.4611], ["18/08", 0.4415], ["19/08", 0.4431], ["21/08", 0.4641],
];
const ndviCanvas = document.getElementById("ndvi");
let ndviProgress = reduced ? 1 : 0;
function drawNdvi() {
  const c = ndviCanvas, ctx = c.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = c.clientWidth, H = c.clientHeight;
  if (!W || !H) return;
  c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // Fundo em "pixels" de satélite, tingido pelo NDVI médio.
  const cell = 18;
  for (let y = 0; y < H; y += cell) for (let x = 0; x < W; x += cell) {
    const n = Math.sin(x * 0.07) * Math.cos(y * 0.09) * 0.5 + 0.5;
    ctx.fillStyle = `rgba(0,147,232,${0.03 + n * 0.06})`;
    ctx.fillRect(x, y, cell - 1, cell - 1);
  }
  const pad = { l: 46, r: 24, t: 48, b: 40 };
  const min = 0.42, max = 0.50;
  const X = (i) => pad.l + (i / (NDVI.length - 1)) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  ctx.font = "500 10px 'JetBrains Mono', monospace";
  ctx.fillStyle = "rgba(143,208,255,.6)";
  ctx.strokeStyle = "rgba(143,208,255,.12)";
  [0.42, 0.46, 0.50].forEach((v) => {
    ctx.beginPath(); ctx.moveTo(pad.l, Y(v)); ctx.lineTo(W - pad.r, Y(v)); ctx.stroke();
    ctx.fillText(v.toFixed(2), 8, Y(v) + 3);
  });
  NDVI.forEach(([d], i) => { if (i % 2 === 0 || i === NDVI.length - 1) ctx.fillText(d, X(i) - 14, H - 14); });
  // Linha (desenhada progressivamente).
  const upto = ndviProgress * (NDVI.length - 1);
  const grad = ctx.createLinearGradient(pad.l, 0, W - pad.r, 0);
  grad.addColorStop(0, "#0093e8"); grad.addColorStop(1, "#f7941d");
  ctx.strokeStyle = grad; ctx.lineWidth = 2.5; ctx.lineJoin = "round";
  ctx.beginPath();
  NDVI.forEach(([, v], i) => {
    if (i > Math.ceil(upto)) return;
    let x = X(i), y = Y(v);
    if (i > upto) { const f = upto - (i - 1); x = X(i - 1) + (x - X(i - 1)) * f; y = Y(NDVI[i - 1][1]) + (y - Y(NDVI[i - 1][1])) * f; }
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();
  NDVI.forEach(([, v], i) => {
    if (i > upto) return;
    ctx.beginPath(); ctx.arc(X(i), Y(v), 3.5, 0, Math.PI * 2);
    ctx.fillStyle = "#fff"; ctx.fill();
  });
}
if (ndviCanvas) new IntersectionObserver(([e], obs) => {
  if (!e.isIntersecting) return;
  obs.disconnect();
  if (reduced) return drawNdvi();
  const start = performance.now();
  const step = (now) => {
    ndviProgress = Math.min(1, (now - start) / 1600);
    drawNdvi();
    if (ndviProgress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}, { threshold: 0.3 }).observe(ndviCanvas);
if (ndviCanvas) new ResizeObserver(() => drawNdvi()).observe(ndviCanvas);

/* ───── Formulário: abre o email do visitante (site estático, sem backend) ───── */
const form = document.getElementById("form");
const note = document.getElementById("formNote");
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const d = new FormData(form);
  const nome = String(d.get("nome") || "").trim();
  const email = String(d.get("email") || "").trim();
  const msg = String(d.get("msg") || "").trim();
  if (!nome || !msg || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { note.textContent = TXT[lang].invalid; return; }
  const area = String(d.get("area") || "").trim();
  const subject = encodeURIComponent(`Projeto${area ? ` (${area})` : ""} — ${nome}`);
  const body = encodeURIComponent(`${msg}\n\n${nome}\n${email}`);
  note.textContent = TXT[lang].sent;
  window.location.href = `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${body}`;
});

document.getElementById("ano").textContent = new Date().getFullYear();
setLang(initial);
initMotion();
motionReady = true;

/* ───── Hero 3D (só na página inicial) ───── */
const heroCanvas = document.getElementById("hero3d");
if (heroCanvas) {
  initHero(heroCanvas, { reduced }).catch((err) => {
    console.error("[hero3d] erro inesperado:", err);
    document.documentElement.classList.add("no-webgl");
  });
}
