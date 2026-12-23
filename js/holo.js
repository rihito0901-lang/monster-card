// キラカードの 光(指で なぞる・スマホを 傾けると 光が 動く)
export const HOLO_CSS = `<style>
.holo{position:relative;transform-style:preserve-3d;transition:transform .12s ease-out;--mx:50%;--my:50%;--rx:0deg;--ry:0deg;transform:perspective(700px) rotateX(var(--rx)) rotateY(var(--ry))}
.holo>.shine{position:absolute;inset:0;border-radius:inherit;pointer-events:none;mix-blend-mode:screen;opacity:.45;
  background:linear-gradient(115deg,transparent 38%,rgba(255,255,255,.45) 47%,rgba(255,255,255,.1) 51%,transparent 58%);background-size:260% 260%;background-position:var(--mx) var(--my)}
.holo.h2>.shine{opacity:.55;background:linear-gradient(115deg,transparent 32%,rgba(255,236,150,.35) 42%,rgba(255,255,255,.55) 47%,rgba(150,220,255,.35) 52%,transparent 62%);background-size:240% 240%;background-position:var(--mx) var(--my)}
.holo.h3>.shine{opacity:.5;mix-blend-mode:soft-light;background:linear-gradient(115deg,transparent 18%,#ff6bd6 28%,#ffd86b 36%,#6bff9e 44%,#6bdcff 52%,#b06bff 60%,transparent 70%);background-size:280% 280%;background-position:var(--mx) var(--my)}
.holo.h3>.spk{position:absolute;inset:0;border-radius:inherit;pointer-events:none;mix-blend-mode:screen;opacity:.45;
  background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.4) 48%,transparent 56%),radial-gradient(circle,#fff 0 .8px,transparent 1.3px);background-size:260% 260%,19px 23px;background-position:var(--mx) var(--my),calc(var(--mx) * .3) calc(var(--my) * .3);
  -webkit-mask:linear-gradient(115deg,transparent 25%,#000 45%,#000 55%,transparent 75%) var(--mx) var(--my)/260% 260%;mask:linear-gradient(115deg,transparent 25%,#000 45%,#000 55%,transparent 75%) var(--mx) var(--my)/260% 260%}
.holo.gold>.shine{opacity:.7;mix-blend-mode:overlay;background:linear-gradient(115deg,transparent 28%,#ffe9a0 38%,#fffbe6 46%,#ffc63a 52%,#b87800 58%,transparent 70%);background-size:260% 260%;background-position:var(--mx) var(--my);filter:none}
.holo.gold>.spk{opacity:.7;background:linear-gradient(115deg,transparent 40%,rgba(255,245,200,.45) 48%,transparent 56%),radial-gradient(circle,#fff6c8 0 .9px,transparent 1.4px),radial-gradient(circle,#ffd25a 0 .7px,transparent 1.2px);background-size:260% 260%,17px 21px,11px 13px;background-position:var(--mx) var(--my),calc(var(--mx) * .3) calc(var(--my) * .3),calc(var(--mx) * -.25) calc(var(--my) * .35)}
</style>`;

const live = new Set();
let tilt = null;
function apply(el, px, py) {   // px,py: 0〜1
  el.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
  el.style.setProperty("--my", (py * 100).toFixed(1) + "%");
  el.style.setProperty("--ry", ((px - 0.5) * 18).toFixed(1) + "deg");
  el.style.setProperty("--rx", ((0.5 - py) * 18).toFixed(1) + "deg");
}
// el(カードの 入れもの)を キラに する。t: 1〜3
export function holo(el, t, r = "") {
  if (!el || t < 1) return;
  el.classList.add("holo", "h" + t); if (r === "UR" || r === "MUR") el.classList.add("gold");
  if (!el.querySelector(":scope>.shine")) { const s = document.createElement("i"); s.className = "shine"; el.append(s); if (t >= 3) { const k = document.createElement("i"); k.className = "spk"; el.append(k); } }
  const mv = e => { const r = el.getBoundingClientRect(); apply(el, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))); };
  el.addEventListener("pointermove", mv);
  el.addEventListener("pointerleave", () => { if (!tilt) apply(el, 0.5, 0.5); });
  live.add(el);
  // ゆっくり 光が 流れる(さわっていない とき)
  if (!el._auto) { let a = Math.random() * 6; el._auto = setInterval(() => { if (!el.isConnected) { clearInterval(el._auto); live.delete(el); return; } if (tilt || el.matches(":hover")) return; a += 0.05; apply(el, 0.5 + Math.sin(a) * 0.35, 0.5 + Math.cos(a * 0.7) * 0.25); }, 50); }
}
// スマホの 傾き
function onTilt(e) {
  if (e.beta == null) return;
  tilt = { x: Math.max(-1, Math.min(1, (e.gamma ?? 0) / 25)), y: Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 25)) };
  for (const el of live) { if (!el.isConnected) { live.delete(el); continue; } apply(el, 0.5 + tilt.x / 2, 0.5 + tilt.y / 2); }
}
let asked = false;
// iPhone は 画面を さわった ときに 許可を もらう 必要が ある
export function askTilt() {
  if (asked) return; asked = true;
  try {
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === "function") D.requestPermission().then(s => { if (s === "granted") addEventListener("deviceorientation", onTilt); }).catch(() => { });
    else if (D) addEventListener("deviceorientation", onTilt);
  } catch { }
}
