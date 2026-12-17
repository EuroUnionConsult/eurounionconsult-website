// Movimento do site: texto a entrar por palavras, rede de nós nos cabeçalhos,
// inclinação 3D, botões magnéticos, barra de progresso, linha do tempo e contadores.
// Tudo respeita prefers-reduced-motion e só corre o que existe na página.

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/* ───── Texto por palavras ─────
   Envolve cada palavra em <span class="w"><span>…</span></span>, mantendo <em>, <br> e <strong>.
   Volta a correr depois de mudar de idioma (o innerHTML é substituído). */
const SPLIT_SEL = "h1.split, .sec__head h2, .cta h2";
function wrapWords(el) {
  if (el.querySelector(".w")) return; // já dividido
  let i = 0;
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const parts = n.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        parts.forEach((p) => {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
          const w = document.createElement("span"); w.className = "w";
          const inner = document.createElement("span"); inner.textContent = p; inner.style.setProperty("--i", i++);
          w.appendChild(inner); frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === Node.ELEMENT_NODE && n.tagName !== "BR") {
        walk(n);
      }
    });
  };
  walk(el);
  el.classList.add("split");
}
export function splitAll(markIn = false) {
  if (reduced) return;
  document.querySelectorAll(SPLIT_SEL).forEach((el) => {
    wrapWords(el);
    if (markIn) el.classList.add("is-in");
  });
}
function observeSplits() {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
  }), { rootMargin: "0px 0px -10% 0px" });
  document.querySelectorAll(SPLIT_SEL).forEach((el) => io.observe(el));
}

/* ───── Barra de progresso de leitura ───── */
function progressBar() {
  const bar = document.createElement("div");
  bar.className = "progress"; bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  const upd = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  };
  addEventListener("scroll", upd, { passive: true }); upd();
}

/* ───── Rede de nós (digital twin) nos cabeçalhos das subpáginas ───── */
function nodeNet(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) { console.error("[motion] canvas 2D indisponível"); return; }
  const host = canvas.parentElement;
  const mouse = { x: -9999, y: -9999 };
  let W = 0, H = 0, nodes = [], running = false, raf = 0;
  const COLORS = ["rgba(191,228,255,", "rgba(247,148,29,", "rgba(255,255,255,"];
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = host.clientWidth; H = host.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(90, Math.max(28, (W * H) / 16000)));
    nodes = Array.from({ length: n }, (_, k) => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
      r: Math.random() * 1.6 + 0.8, c: COLORS[k % 7 === 0 ? 1 : k % 3 === 0 ? 2 : 0],
    }));
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const LINK = 130;
    for (const p of nodes) {
      const dx = mouse.x - p.x, dy = mouse.y - p.y;
      if (dx * dx + dy * dy < 200 * 200) { p.vx += dx * 0.00004; p.vy += dy * 0.00004; } // atração suave para o rato
      p.vx *= 0.995; p.vy *= 0.995;
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > W) p.vx *= -1;
      if (p.y < 0 || p.y > H) p.vy *= -1;
    }
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < LINK) {
          ctx.strokeStyle = `rgba(191,228,255,${(1 - d / LINK) * 0.28})`;
          ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      const md = Math.hypot(mouse.x - a.x, mouse.y - a.y);
      if (md < 170) {
        ctx.strokeStyle = `rgba(247,148,29,${(1 - md / 170) * 0.55})`;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      }
      ctx.fillStyle = a.c + "0.9)"; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  const loop = () => { draw(); if (running) raf = requestAnimationFrame(loop); };
  const start = () => { if (!running) { running = true; raf = requestAnimationFrame(loop); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); };
  resize();
  new ResizeObserver(() => { resize(); if (!running) draw(); }).observe(host);
  host.addEventListener("pointermove", (e) => { const r = host.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
  host.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
  if (reduced) { draw(); return; } // um único quadro estático
  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop())).observe(host);
}

/* ───── Inclinação 3D, botões magnéticos e foco de luz (só rato) ───── */
function tilt() {
  document.querySelectorAll(".tilt").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${-y * 6}deg) rotateY(${x * 7}deg) translateY(-4px)`;
    });
    el.addEventListener("pointerleave", () => { el.style.transform = ""; });
  });
}
function magnet() {
  document.querySelectorAll(".magnet, .hero__cta .btn, .cta .btn").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    });
    el.addEventListener("pointerleave", () => { el.style.transform = ""; });
  });
}
function spotlight() {
  document.querySelectorAll(".pf, .cta, .phero, .info, .skill--key").forEach((el) => {
    el.classList.add("spot");
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  });
}

/* ───── Linha do tempo das novidades: preenchimento, filtros e «ver todas» ───── */
function timeline() {
  const tl = document.getElementById("tl");
  if (!tl) return;
  const fill = tl.querySelector(".tl__fill");
  const items = [...tl.querySelectorAll(".tl__item")];
  const more = document.getElementById("tlMore");
  const LIMIT = 7;
  const dropMore = () => more?.parentElement?.remove();
  if (items.length > LIMIT && more) tl.classList.add("is-collapsed"); else dropMore();

  function upd() {
    const r = tl.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.7 - r.top) / r.height));
    fill.style.setProperty("--p", p.toFixed(3));
  }
  more?.addEventListener("click", () => { tl.classList.remove("is-collapsed"); dropMore(); upd(); });

  document.querySelectorAll(".filt").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".filt").forEach((x) => x.classList.toggle("is-on", x === b));
    const f = b.dataset.f;
    tl.classList.remove("is-collapsed"); dropMore();
    let k = 0;
    items.forEach((it) => {
      const show = f === "all" || it.dataset.p === f;
      it.classList.toggle("is-hidden", !show);
      if (show) it.classList.add("is-in");
      if (show && !reduced) {
        it.animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }],
          { duration: 500, delay: Math.min(k++, 8) * 45, easing: "cubic-bezier(.2,.7,.2,1)", fill: "backwards" });
      }
    });
    upd();
  }));
  addEventListener("scroll", upd, { passive: true }); upd();
}

/* ───── Contadores ───── */
function counters() {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const el = e.target, to = Number(el.dataset.count), t0 = performance.now(), D = 1400;
    if (reduced) { el.textContent = String(to); return; }
    const step = (t) => {
      const k = Math.min(1, (t - t0) / D);
      el.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.6 });
  document.querySelectorAll("[data-count]").forEach((el) => io.observe(el));
}

export function initMotion() {
  // Cada parte isolada: uma falha regista-se e não impede as outras nem parte a página.
  const parts = { progressBar, splitAll, observeSplits, timeline, counters,
    net: () => document.querySelectorAll(".phero__net").forEach(nodeNet) };
  if (finePointer && !reduced) Object.assign(parts, { tilt, magnet, spotlight });
  for (const [name, fn] of Object.entries(parts)) {
    try { fn(); } catch (err) { console.error(`[motion] ${name} falhou:`, err); }
  }
}
