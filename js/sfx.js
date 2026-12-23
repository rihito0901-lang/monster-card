// 効果音(音の ファイルは 使わず、その場で 音を 作る)
let ctx = null, master = null, noiseBuf = null;
const KEY = "mcard_sound";
export let soundOn = (() => { try { return localStorage.getItem(KEY) !== "0"; } catch { return true; } })();
export function setSound(on) { soundOn = on; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { } if (on) { unlock(); play("tap"); } }

function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC();
      master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
      const g = ctx.createGain(); g.gain.value = 0.9; g.connect(master); master = g;
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
  } catch { }
}
// iPhone などは 最初に 画面を さわった ときに 音を 出せるように なる
["pointerdown", "touchstart", "keydown"].forEach(ev => addEventListener(ev, unlock, { passive: true }));

// ── 部品 ──
function tone(f, t, dur, { type = "sine", vol = 0.2, to = null, attack = 0.005, out = master } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function noise(t, dur, { vol = 0.25, f = 2000, to = null, q = 1, type = "bandpass", attack = 0.004 } = {}) {
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
const N = n => 440 * Math.pow(2, (n - 69) / 12);   // MIDI番号 → 周波数
function arp(t, notes, step, opt = {}) { notes.forEach((n, i) => { tone(N(n), t + i * step, opt.dur ?? 0.5, { type: "triangle", vol: 0.16, ...opt }); tone(N(n + 12), t + i * step, (opt.dur ?? 0.5) * 0.7, { type: "sine", vol: 0.05 }); }); }
function sparkle(t, n = 8, base = 84) { for (let i = 0; i < n; i++) tone(N(base + Math.floor(Math.random() * 12)), t + i * 0.06 + Math.random() * 0.03, 0.25, { type: "sine", vol: 0.06 }); }

// ── 音の 一覧 ──
const S = {
  tap: t => tone(1200, t, 0.05, { type: "triangle", vol: 0.08, to: 900 }),
  open: t => { noise(t, 0.12, { f: 600, vol: 0.2 }); tone(N(72), t, 0.15, { type: "triangle", vol: 0.12 }); tone(N(79), t + 0.08, 0.2, { type: "triangle", vol: 0.12 }); },
  // パックを 破る: ビリビリッ
  tear: t => { for (let i = 0; i < 7; i++) noise(t + i * 0.035, 0.06, { f: 1800 + i * 500, vol: 0.28, q: 2.5 }); noise(t, 0.35, { f: 800, to: 5000, vol: 0.18, q: 0.7 }); },
  // カードを めくる: シュッ
  flip: t => { noise(t, 0.13, { f: 3000, to: 1200, vol: 0.22, q: 0.9 }); tone(500, t + 0.05, 0.05, { type: "triangle", vol: 0.05 }); },
  slide: t => noise(t, 0.16, { f: 1500, to: 600, vol: 0.14, q: 0.8 }),
  // レアの 予感: ドドドドッ と 上がる
  tension: t => { for (let i = 0; i < 6; i++) tone(N(50 + i * 2), t + i * 0.08, 0.1, { type: "square", vol: 0.05 }); noise(t, 0.5, { f: 300, to: 3000, vol: 0.12, q: 1.5 }); },
  r0: t => tone(N(76), t, 0.18, { type: "triangle", vol: 0.1 }),
  r1: t => { tone(N(79), t, 0.25, { type: "triangle", vol: 0.13 }); tone(N(84), t + 0.08, 0.35, { type: "triangle", vol: 0.13 }); sparkle(t + 0.1, 4); },
  r2: t => { arp(t, [72, 76, 79, 84, 88], 0.07, { dur: 0.6 }); sparkle(t + 0.3, 8); },
  r3: t => { tone(N(48), t, 1.4, { type: "sawtooth", vol: 0.05 }); arp(t, [72, 76, 79, 84, 88, 91, 96], 0.06, { dur: 0.9 }); [60, 64, 67, 72].forEach(n => tone(N(n), t + 0.45, 1.6, { type: "triangle", vol: 0.07, attack: 0.05 })); sparkle(t + 0.4, 16, 88); },
  done: t => arp(t, [67, 72, 76, 79], 0.09, { dur: 0.4 }),
  coins: t => { for (let i = 0; i < 5; i++) { tone(N(88 + (i % 2) * 5), t + i * 0.07, 0.18, { type: "square", vol: 0.04 }); } },
  // 対戦
  turn: t => { tone(N(76), t, 0.18, { type: "triangle", vol: 0.12 }); tone(N(83), t + 0.12, 0.3, { type: "triangle", vol: 0.12 }); },
  play: t => { noise(t, 0.1, { f: 2200, to: 900, vol: 0.16 }); tone(160, t + 0.06, 0.08, { type: "sine", vol: 0.12 }); },
  energy: t => { tone(N(84), t, 0.12, { type: "sine", vol: 0.1, to: N(96) }); sparkle(t + 0.05, 3, 90); },
  hit: t => { noise(t, 0.18, { f: 900, to: 200, vol: 0.4, q: 0.8, type: "lowpass" }); tone(140, t, 0.22, { type: "sine", vol: 0.35, to: 50 }); noise(t, 0.05, { f: 4000, vol: 0.2 }); },
  heal: t => { arp(t, [72, 76, 79, 84], 0.05, { dur: 0.3 }); },
  ko: t => { tone(N(67), t, 0.25, { type: "square", vol: 0.06, to: N(43) }); noise(t + 0.15, 0.4, { f: 500, to: 80, vol: 0.35, type: "lowpass" }); tone(70, t + 0.15, 0.4, { type: "sine", vol: 0.3, to: 35 }); },
  coin: t => { tone(N(93), t, 0.35, { type: "sine", vol: 0.1 }); tone(N(100), t + 0.05, 0.3, { type: "sine", vol: 0.06 }); },
  win: t => { arp(t, [67, 72, 76], 0.12, { dur: 0.3 }); [72, 76, 79, 84].forEach(n => tone(N(n), t + 0.4, 1.2, { type: "triangle", vol: 0.09, attack: 0.02 })); sparkle(t + 0.5, 14); },
  lose: t => { [64, 63, 62, 59].forEach((n, i) => tone(N(n), t + i * 0.22, 0.4, { type: "triangle", vol: 0.1 })); },
};
export function play(name) {
  if (!soundOn) return;
  unlock(); if (!ctx || !S[name]) return;
  try { S[name](ctx.currentTime + 0.01); } catch { }
}
