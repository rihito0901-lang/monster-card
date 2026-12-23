// 対戦の 演出(カードが 飛ぶ・ワザ・きぜつ・コイン・スタンプ)
import { play } from "./sfx.js?v=1798009810";
import { pic, E } from "./cat.js?v=1798009810";

export const TYPE_COL = { fire: "#ff6a2b", water: "#2fa8ff", grass: "#43c45a", thunder: "#ffd21f", fight: "#e0863a", mind: "#d65bd6", dark: "#6b4fa8", steel: "#9fb3c2", dragon: "#c9a227", none: "#e8e8e8" };
const sleep = ms => new Promise(r => setTimeout(r, ms * (window.__mcardSpeed ?? 1)));
const rnd = (a, b) => a + Math.random() * (b - a);
const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

export const FX_CSS = `
#battle .fxl{position:fixed;inset:0;pointer-events:none;z-index:9;overflow:hidden}
#battle .fxl .gh{position:fixed;left:0;top:0;border-radius:6px;overflow:hidden;box-shadow:0 14px 26px #000a;will-change:transform}
#battle .fxl .pt{position:fixed;left:0;top:0;will-change:transform,opacity}
#battle .fxl .num{position:fixed;left:0;top:0;font-weight:800;font-size:46px;color:#fff;-webkit-text-stroke:2px #b3001b;text-shadow:0 4px 0 #6b0010,0 0 18px rgba(255,60,60,.8);white-space:nowrap}
#battle .fxl .num.h{-webkit-text-stroke:2px #0a7a3a;text-shadow:0 4px 0 #064d24,0 0 18px rgba(80,255,150,.8)}
#battle .fxl .num small{display:block;font-size:18px;text-align:center;-webkit-text-stroke:0;color:#ffd23f;text-shadow:0 2px 0 #000}
#battle .fxl .atk{position:fixed;left:0;right:0;top:44%;display:flex;justify-content:center}
#battle .fxl .atk b{display:inline-flex;align-items:center;gap:8px;padding:8px 26px;font-size:22px;color:#fff;border-radius:6px;transform:skewX(-12deg);box-shadow:0 6px 0 rgba(0,0,0,.35),0 0 24px rgba(0,0,0,.4);text-shadow:0 2px 0 #0008;white-space:nowrap}
#battle .fxl .atk b span{display:inline-block;transform:skewX(12deg)}
#battle .fxl .ring{position:fixed;left:0;top:0;border-radius:50%;border:4px solid #fff}
#battle .fxl .coinw{position:fixed;left:50%;top:42%;width:110px;height:110px;margin:-55px 0 0 -55px;perspective:600px}
#battle .fxl .coin{position:absolute;inset:0;transform-style:preserve-3d}
#battle .fxl .coin i{position:absolute;inset:0;border-radius:50%;backface-visibility:hidden;-webkit-backface-visibility:hidden;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}
#battle .fxl .coin i svg{width:100%;height:100%;display:block}
#battle .fxl .coin .f{transform:translateZ(4px)}
#battle .fxl .coin .b{transform:rotateY(180deg) translateZ(4px)}
#battle .fxl .coin i.e{position:absolute;inset:1px;border-radius:50%;backface-visibility:visible;-webkit-backface-visibility:visible;filter:none}
#battle .fxl .clab{position:fixed;left:0;right:0;top:calc(42% + 70px);text-align:center;font-size:24px;font-weight:800;color:#fff;text-shadow:0 3px 0 #000a}
#battle .fxl .stp{position:fixed;font-size:54px;line-height:1;padding:10px 14px;border-radius:22px;background:#fff;box-shadow:0 8px 20px #0007}
#battle .fxl .stp::after{content:"";position:absolute;left:24px;width:16px;height:16px;background:#fff;transform:rotate(45deg)}
#battle .fxl .stp.me::after{bottom:-7px}#battle .fxl .stp.op::after{top:-7px}
#battle .shake{animation:bshake .35s}
@keyframes bshake{20%{transform:translate(-6px,3px)}40%{transform:translate(5px,-4px)}60%{transform:translate(-4px,2px)}80%{transform:translate(3px,-1px)}}
`;

export class FX {
  constructor(root) { this.root = root; }
  layer() { let l = this.root().querySelector(".fxl"); if (!l) { l = document.createElement("div"); l.className = "fxl"; this.root().append(l); } return l; }
  el(cls, html = "") { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; this.layer().append(d); return d; }

  // カードが from(四角) から to(要素) へ 飛ぶ
  async fly(card, from, toEl, { big = false } = {}) {
    if (!from || !card) return;
    const tr = toEl?.getBoundingClientRect();
    const w = tr ? tr.width : 90, h = w * 358 / 256;
    const g = this.el("gh", pic(card)); g.style.width = w + "px";
    const fc = center(from), tc = tr ? center(tr) : { x: innerWidth / 2, y: innerHeight * 0.45 };
    if (toEl) toEl.style.visibility = "hidden";
    play("lunge");
    const sx = from.width / w || 0.8;
    await g.animate([
      { transform: `translate(${fc.x - w / 2}px,${fc.y - h / 2}px) scale(${sx}) rotate(${rnd(-8, 8)}deg)` },
      { transform: `translate(${(fc.x + tc.x) / 2 - w / 2}px,${Math.min(fc.y, tc.y) - h / 2 - 40}px) scale(${big ? 1.6 : 1.25}) rotate(${rnd(-6, 6)}deg)`, offset: 0.55 },
      { transform: `translate(${tc.x - w / 2}px,${tc.y - h / 2}px) scale(1) rotate(0deg)` },
    ], { duration: 420 * (window.__mcardSpeed ?? 1), easing: "cubic-bezier(.3,.7,.4,1)" }).finished.catch(() => { });
    g.remove(); if (toEl) { toEl.style.visibility = ""; toEl.animate([{ transform: "scale(1.15)" }, { transform: "scale(1)" }], { duration: 220, easing: "ease-out" }); }
    play("land"); if (tr) this.ring(tc.x, tc.y, "#fff", w * 0.9);
  }
  // トレーナーズ: 真ん中に 大きく 見せてから 消える
  async showBig(card, from) {
    const w = Math.min(innerWidth * 0.5, 220), h = w * 358 / 256;
    const g = this.el("gh", pic(card)); g.style.width = w + "px";
    const fc = from ? center(from) : { x: innerWidth / 2, y: innerHeight }, tx = innerWidth / 2 - w / 2, ty = innerHeight * 0.42 - h / 2;
    play("lunge");
    await g.animate([{ transform: `translate(${fc.x - w / 2}px,${fc.y - h / 2}px) scale(.4)` }, { transform: `translate(${tx}px,${ty}px) scale(1)` }], { duration: 320 * (window.__mcardSpeed ?? 1), easing: "cubic-bezier(.2,.8,.3,1.2)" }).finished.catch(() => { });
    play("open");
    await sleep(650);
    await g.animate([{ transform: `translate(${tx}px,${ty}px) scale(1)`, opacity: 1 }, { transform: `translate(${tx}px,${ty - 30}px) scale(1.1)`, opacity: 0 }], { duration: 260, easing: "ease-in" }).finished.catch(() => { });
    g.remove();
  }
  ring(x, y, col, size = 80, dur = 450) {
    const r = this.el("ring"); r.style.borderColor = col; r.style.width = r.style.height = size + "px";
    r.animate([{ transform: `translate(${x - size / 2}px,${y - size / 2}px) scale(.3)`, opacity: 1 }, { transform: `translate(${x - size / 2}px,${y - size / 2}px) scale(1.6)`, opacity: 0 }], { duration: dur, easing: "ease-out" }).finished.then(() => r.remove(), () => r.remove());
  }
  // ワザ名の 帯
  async atkName(name, type) {
    const col = TYPE_COL[type] ?? "#888";
    const a = this.el("atk", `<b style="background:linear-gradient(90deg,${col},${col}dd)"><span>${E(name)}</span></b>`);
    a.animate([{ transform: "translateX(-110%)", opacity: 0 }, { transform: "translateX(0)", opacity: 1, offset: 0.25 }, { transform: "translateX(0)", opacity: 1, offset: 0.8 }, { transform: "translateX(110%)", opacity: 0 }], { duration: 1100 * (window.__mcardSpeed ?? 1), easing: "ease-out" }).finished.then(() => a.remove(), () => a.remove());
    await sleep(420);
  }
  // ワザ: 体当たり → 当たったところに エフェクト
  async attack(atkEl, tgtEl, name, type) {
    await this.atkName(name, type);
    if (!atkEl) return;
    const ar = atkEl.getBoundingClientRect(), trr = tgtEl?.getBoundingClientRect();
    const a = center(ar), t = trr ? center(trr) : { x: a.x, y: a.y - 200 };
    const dx = (t.x - a.x) * 0.45, dy = (t.y - a.y) * 0.45;
    play("lunge");
    const sp = window.__mcardSpeed ?? 1;
    atkEl.style.zIndex = 3; atkEl.style.position = "relative";
    const an = atkEl.animate([
      { transform: "translate(0,0) scale(1)" },
      { transform: `translate(${-dx * 0.12}px,${-dy * 0.12}px) scale(.96)`, offset: 0.25 },
      { transform: `translate(${dx}px,${dy}px) scale(1.12)`, offset: 0.55 },
      { transform: "translate(0,0) scale(1)" },
    ], { duration: 560 * sp, easing: "cubic-bezier(.5,0,.3,1)" });
    await sleep(300);
    this.impact(t.x, t.y, type, trr ? trr.width : 90);
    play("a_" + (TYPE_COL[type] ? type : "none"));
    if (tgtEl) tgtEl.animate([{ transform: "translate(0,0)" }, { transform: "translate(-7px,3px) rotate(-2deg)" }, { transform: "translate(6px,-3px) rotate(2deg)" }, { transform: "translate(-3px,1px)" }, { transform: "translate(0,0)" }], { duration: 380 });
    await an.finished.catch(() => { });
    atkEl.style.zIndex = ""; atkEl.style.position = "";
    await sleep(200);
  }
  // タイプ別の 粒
  impact(x, y, type, size = 90) {
    const col = TYPE_COL[type] ?? "#fff";
    this.ring(x, y, col, size * 1.1, 500); this.ring(x, y, "#fff", size * 0.6, 350);
    const flash = this.el("pt"); flash.style.cssText += `width:${size * 1.4}px;height:${size * 1.4}px;border-radius:50%;background:radial-gradient(circle,#fff,${col}99 40%,transparent 70%)`;
    flash.animate([{ transform: `translate(${x - size * 0.7}px,${y - size * 0.7}px) scale(.4)`, opacity: 1 }, { transform: `translate(${x - size * 0.7}px,${y - size * 0.7}px) scale(1.3)`, opacity: 0 }], { duration: 400 }).finished.then(() => flash.remove(), () => flash.remove());
    const N = 16;
    for (let i = 0; i < N; i++) {
      const p = this.el("pt"); let s = rnd(8, 16), html = "", css = "", ang = Math.PI * 2 * i / N + rnd(-0.2, 0.2), dist = rnd(size * 0.5, size * 1.1), dur = rnd(450, 800), rot = rnd(-360, 360), gy = 0;
      switch (type) {
        case "fire": css = `border-radius:50% 50% 50% 0;background:radial-gradient(circle at 40% 60%,#fff6a0,#ff9a1f 45%,#e8340f)`; gy = -size * 0.6; s = rnd(10, 22); break;
        case "water": css = `border-radius:50% 0 50% 50%;background:radial-gradient(circle at 35% 35%,#fff,#5cc8ff 45%,#1468c8)`; gy = size * 0.5; break;
        case "grass": css = `border-radius:0 80% 0 80%;background:linear-gradient(135deg,#a8f07a,#2d9a3d)`; s = rnd(12, 20); rot = rnd(-540, 540); break;
        case "thunder": html = `<svg viewBox="0 0 10 20" width="${s}" height="${s * 2}"><path d="M6 0L0 11h4l-2 9 8-12H6z" fill="#ffe43a" stroke="#fff" stroke-width=".8"/></svg>`; s = rnd(10, 18); break;
        case "fight": html = `<svg viewBox="0 0 20 20" width="${s * 1.6}" height="${s * 1.6}"><path d="M10 0l2.5 7H20l-6 4.5 2.5 7.5L10 14.5 3.5 19 6 11.5 0 7h7.5z" fill="#ffb34d" stroke="#fff" stroke-width="1"/></svg>`; break;
        case "mind": css = `border-radius:50%;border:3px solid #ff9df5;background:transparent`; s = rnd(14, 26); break;
        case "dark": css = `background:linear-gradient(90deg,transparent,#b28cff,#3a2266,transparent);height:4px!important;border-radius:4px`; s = rnd(30, 60); rot = ang * 180 / Math.PI; break;
        case "steel": css = `background:linear-gradient(90deg,#fff,#b8c8d8);height:3px!important`; s = rnd(14, 28); rot = ang * 180 / Math.PI; break;
        case "dragon": css = `border-radius:50%;background:radial-gradient(circle,#fff,#ffd23f 40%,#8a3fd6)`; break;
        default: css = `border-radius:50%;background:radial-gradient(circle,#fff,#ddd)`;
      }
      p.innerHTML = html; if (!html) p.style.cssText += `width:${s}px;height:${s}px;${css}`;
      const ex = Math.cos(ang) * dist, ey = Math.sin(ang) * dist;
      p.animate([
        { transform: `translate(${x}px,${y}px) rotate(0deg) scale(1)`, opacity: 1 },
        { transform: `translate(${x + ex}px,${y + ey + gy}px) rotate(${rot}deg) scale(.3)`, opacity: 0 },
      ], { duration: dur, easing: "cubic-bezier(.1,.7,.3,1)" }).finished.then(() => p.remove(), () => p.remove());
    }
  }
  // 大きな ダメージ数字
  number(el, v, { heal = false, weak = false } = {}) {
    if (!el) return;
    const c = center(el.getBoundingClientRect());
    const n = this.el("num" + (heal ? " h" : ""), `${heal ? "+" : ""}${v}${weak ? "<small>弱点!</small>" : ""}`);
    const big = !heal && v >= 100;
    if (!heal) { play(big ? "bigdmg" : "hit"); if (weak) setTimeout(() => play("weak"), 120); }
    if (big) { const b = this.root().querySelector(".board"); b?.classList.remove("shake"); void b?.offsetWidth; b?.classList.add("shake"); }
    if (!heal) el.animate([{ filter: "brightness(2) saturate(0) sepia(1) hue-rotate(-50deg) saturate(6)" }, { filter: "none" }], { duration: 400 });
    requestAnimationFrame(() => {
      const w = n.offsetWidth, h = n.offsetHeight;
      n.animate([
        { transform: `translate(${c.x - w / 2}px,${c.y - h / 2}px) scale(2.2)`, opacity: 0 },
        { transform: `translate(${c.x - w / 2}px,${c.y - h / 2}px) scale(1)`, opacity: 1, offset: 0.18 },
        { transform: `translate(${c.x - w / 2}px,${c.y - h / 2 - 10}px) scale(1)`, opacity: 1, offset: 0.75 },
        { transform: `translate(${c.x - w / 2}px,${c.y - h / 2 - 40}px) scale(.9)`, opacity: 0 },
      ], { duration: 1100 * (window.__mcardSpeed ?? 1), easing: "ease-out" }).finished.then(() => n.remove(), () => n.remove());
    });
  }
  // きぜつ: 砕けて 飛び散る
  async shatter(el, card) {
    if (!el) return;
    const r = el.getBoundingClientRect(), sp = window.__mcardSpeed ?? 1;
    await el.animate([{ filter: "none", transform: "none" }, { filter: "grayscale(1) brightness(1.4)", transform: "translate(-3px,0)" }, { filter: "grayscale(1) brightness(1.6)", transform: "translate(3px,0)" }, { filter: "grayscale(1) brightness(2)", transform: "none" }], { duration: 380 * sp }).finished.catch(() => { });
    play("shatter");
    el.style.visibility = "hidden";
    const pts = [[0, 0], [45, 0], [100, 0], [100, 35], [100, 70], [100, 100], [55, 100], [0, 100], [0, 60], [0, 25]], c = [rnd(40, 60), rnd(40, 60)];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const s = this.el("gh", card ? pic(card) : ""); s.style.cssText += `width:${r.width}px;height:${r.height}px;box-shadow:none;border-radius:0;clip-path:polygon(${a[0]}% ${a[1]}%,${b[0]}% ${b[1]}%,${c[0]}% ${c[1]}%);filter:grayscale(.6) brightness(1.3)`;
      const mx = ((a[0] + b[0]) / 2 - 50) / 50, my = ((a[1] + b[1]) / 2 - 50) / 50;
      s.animate([
        { transform: `translate(${r.left}px,${r.top}px) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${r.left + mx * rnd(60, 120)}px,${r.top + my * rnd(60, 120) + 80}px) rotate(${rnd(-90, 90)}deg)`, opacity: 0 },
      ], { duration: rnd(600, 900) * sp, easing: "cubic-bezier(.2,.6,.4,1)" }).finished.then(() => s.remove(), () => s.remove());
    }
    this.ring(r.left + r.width / 2, r.top + r.height / 2, "#fff", r.width * 1.2, 600);
    await sleep(700);
  }
  // 3Dコイン
  async coin(heads, label = "") {
    const sp = window.__mcardSpeed ?? 1;
    const face = (front) => {
      const g = front ? ["#fff8cf", "#ffd23f", "#e0a000", "#8a5a00"] : ["#f2f9ff", "#b9d3e8", "#7f9fbb", "#34536e"];
      const id = front ? "cf" : "cb";
      const motif = front
        ? `<path d="M50 24l7.6 15.5 17.1 2.5-12.4 12.1 2.9 17-15.2-8-15.2 8 2.9-17L25.3 42l17.1-2.5z" fill="${g[3]}" opacity=".55" transform="translate(1.6 2)"/><path d="M50 24l7.6 15.5 17.1 2.5-12.4 12.1 2.9 17-15.2-8-15.2 8 2.9-17L25.3 42l17.1-2.5z" fill="url(#${id}s)" stroke="${g[2]}" stroke-width="1.2"/><path d="M50 30l5 10.5 6-.8-11 11.2z" fill="#fff" opacity=".55"/>`
        : `<mask id="${id}m"><rect width="100" height="100" fill="#fff"/><circle cx="58" cy="44" r="20" fill="#000"/></mask><g transform="translate(1.6 2)" opacity=".5"><circle cx="48" cy="52" r="22" fill="${g[3]}" mask="url(#${id}m)"/></g><circle cx="48" cy="52" r="22" fill="url(#${id}s)" stroke="${g[2]}" stroke-width="1.2" mask="url(#${id}m)"/><path d="M68 62l1.6 3.4 3.6.4-2.7 2.4.8 3.6-3.3-1.9-3.3 1.9.8-3.6-2.7-2.4 3.6-.4z M71 34l1 2.1 2.3.3-1.7 1.5.5 2.3-2.1-1.2-2.1 1.2.5-2.3-1.7-1.5 2.3-.3z M60 74l.8 1.6 1.8.2-1.3 1.2.4 1.8-1.7-.9-1.7.9.4-1.8-1.3-1.2 1.8-.2z" fill="url(#${id}s)" stroke="${g[2]}" stroke-width=".6"/>`;
      return `<svg viewBox="0 0 100 100"><defs>
        <radialGradient id="${id}g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${g[0]}"/><stop offset=".45" stop-color="${g[1]}"/><stop offset="1" stop-color="${g[2]}"/></radialGradient>
        <linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g[0]}"/><stop offset=".5" stop-color="${g[1]}"/><stop offset="1" stop-color="${g[2]}"/></linearGradient>
        <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g[1]}"/><stop offset="1" stop-color="${g[3]}"/></linearGradient>
        <path id="${id}a" d="M50 50m-33 0a33 33 0 1 1 66 0a33 33 0 1 1-66 0"/></defs>
        <circle cx="50" cy="50" r="49.5" fill="url(#${id}r)"/>
        <circle cx="50" cy="50" r="47.5" fill="none" stroke="${g[3]}" stroke-width="3" stroke-dasharray="1.3 1.3" opacity=".7"/>
        <circle cx="50" cy="50" r="45" fill="url(#${id}g)"/>
        <circle cx="50" cy="50" r="39" fill="none" stroke="${g[2]}" stroke-width="1.4"/>
        <circle cx="50" cy="50" r="42" fill="none" stroke="${g[3]}" stroke-width="1.6" stroke-dasharray=".1 3.2" stroke-linecap="round" opacity=".6"/>
        <text font-size="6.4" font-weight="800" letter-spacing="1.6" fill="${g[3]}" opacity=".75"><textPath href="#${id}a" startOffset="0">${front ? "MONSTER ★ CARD ★ MONSTER ★ CARD ★" : "MOON ☾ NIGHT ☾ MOON ☾ NIGHT ☾"}</textPath></text>
        ${motif}
        <ellipse cx="36" cy="28" rx="20" ry="11" fill="#fff" opacity=".28" transform="rotate(-30 36 28)"/>
      </svg>`;
    };
    const edge = Array.from({ length: 7 }, (_, i) => `<i class="e" style="transform:translateZ(${i - 3}px);background:${i % 2 ? "#9c8a5a" : "#6f6242"}"></i>`).join("");
    const w = this.el("coinw", `<div class="coin">${edge}<i class="f">${face(true)}</i><i class="b">${face(false)}</i></div>`);
    const c = w.firstChild, turns = 6 + (heads ? 0 : 1);
    play("coinspin");
    await c.animate([
      { transform: "translateY(120px) rotateY(0deg) scale(.6)" },
      { transform: `translateY(-90px) rotateY(${turns * 90}deg) scale(1.1)`, offset: 0.5 },
      { transform: `translateY(0) rotateY(${turns * 180}deg) scale(1)` },
    ], { duration: 1100 * sp, easing: "cubic-bezier(.3,.5,.4,1)", fill: "forwards" }).finished.catch(() => { });
    play("coin");
    const l = this.el("clab", `${label ? E(label) + ": " : ""}${heads ? "おもて!" : "うら…"}`);
    c.animate([{ transform: `rotateY(${turns * 180}deg) scale(1.15)` }, { transform: `rotateY(${turns * 180}deg) scale(1)` }], { duration: 200, fill: "forwards" });
    await sleep(650);
    w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).finished.then(() => w.remove(), () => w.remove()); l.remove();
  }
  // スタンプ
  stamp(who, s, nearEl) {
    const r = nearEl?.getBoundingClientRect() ?? { left: 20, top: who ? 60 : innerHeight - 200, width: 0, height: 0 };
    const b = this.el("stp " + (who ? "op" : "me"), s);
    const y = who ? r.top + r.height + 14 : r.top - 90;
    play("stamp");
    b.animate([
      { transform: `translate(${r.left}px,${y}px) scale(.2)`, opacity: 0 },
      { transform: `translate(${r.left}px,${y}px) scale(1.15)`, opacity: 1, offset: 0.12 },
      { transform: `translate(${r.left}px,${y}px) scale(1)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${r.left}px,${y}px) scale(1)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${r.left}px,${y - 20}px) scale(.9)`, opacity: 0 },
    ], { duration: 2200, easing: "ease-out" }).finished.then(() => b.remove(), () => b.remove());
  }
}
