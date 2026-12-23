// キラカードの 光(指で なぞる・スマホを 傾けると 光が 動く)
export const HOLO_CSS = `<style>
.holo{position:relative;transform-style:preserve-3d;transition:transform .12s ease-out;--mx:50%;--my:50%;--rx:0deg;--ry:0deg;transform:perspective(700px) rotateX(var(--rx)) rotateY(var(--ry))}
.holo>.shine{position:absolute;inset:0;border-radius:inherit;pointer-events:none;mix-blend-mode:screen;opacity:.75;
  background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.55) 45%,rgba(255,255,255,.1) 52%,transparent 62%);background-size:260% 260%;background-position:var(--mx) var(--my)}
.holo.h2>.shine{opacity:.9;background:linear-gradient(115deg,transparent 22%,rgba(255,240,150,.55) 38%,rgba(255,255,255,.75) 46%,rgba(140,220,255,.5) 54%,transparent 70%);background-size:240% 240%;background-position:var(--mx) var(--my)}
.holo.h3>.shine{opacity:.95;mix-blend-mode:color-dodge;background:
  radial-gradient(circle at var(--mx) var(--my),rgba(255,255,255,.7),transparent 35%),
  linear-gradient(115deg,#ff6bd6 0%,#ffd86b 18%,#6bff9e 36%,#6bdcff 54%,#b06bff 72%,#ff6bd6 90%);background-size:100% 100%,300% 300%;background-position:0 0,var(--mx) var(--my);filter:saturate(1.3)}
.holo.h3>.spk{position:absolute;inset:0;border-radius:inherit;pointer-events:none;mix-blend-mode:screen;opacity:.6;
  background-image:radial-gradient(circle,#fff 0 1px,transparent 1.6px),radial-gradient(circle,#fff 0 .8px,transparent 1.4px);background-size:23px 29px,17px 13px;background-position:calc(var(--mx) * .3) calc(var(--my) * .3),calc(var(--mx) * -.2) calc(var(--my) * .4)}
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
export function holo(el, t) {
  if (!el || t < 1) return;
  el.classList.add("holo", "h" + t);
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
