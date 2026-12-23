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

// ── BGM(その場で 作る ループ曲)──
const BKEY = "mcard_bgm";
export let bgmOn = (() => { try { return localStorage.getItem(BKEY) !== "0"; } catch { return true; } })();
// 1小節 = 8分音符 8つ。chords: 小節ごとの 和音(MIDI)、mel: 8分ごとの メロディ(0 = 休み)
const SONGS = {
  menu: { bpm: 104, vol: 0.5,
    chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62], [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    mel: [76, 0, 79, 0, 76, 74, 72, 0, 72, 0, 76, 0, 74, 72, 69, 0, 69, 0, 72, 0, 77, 76, 74, 0, 74, 0, 71, 72, 74, 0, 79, 0,
      76, 0, 79, 0, 81, 79, 76, 0, 72, 0, 76, 0, 74, 72, 69, 0, 69, 72, 77, 0, 76, 74, 72, 0, 74, 0, 79, 0, 72, 0, 0, 0] },
  battle: { bpm: 140, vol: 0.45,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]],
    mel: [69, 0, 72, 76, 0, 74, 72, 71, 72, 0, 69, 0, 65, 0, 69, 72, 74, 0, 71, 67, 0, 71, 74, 76, 76, 0, 75, 0, 76, 0, 80, 0,
      81, 0, 79, 76, 0, 79, 81, 84, 84, 0, 81, 77, 0, 74, 77, 81, 77, 0, 74, 72, 0, 74, 77, 74, 76, 0, 0, 80, 0, 83, 0, 0] },
};
let cur = null, timer = null, step = 0, nextT = 0, bgmGain = null;
function bgmTick() {
  const sg = SONGS[cur]; if (!sg || !ctx) return;
  const dt = 60 / sg.bpm / 2;
  while (nextT < ctx.currentTime + 0.15) {
    const bar = Math.floor(step / 8) % sg.chords.length, i = step % 8, ch = sg.chords[bar], t = nextT;
    // ベース
    if (i % 2 === 0) tone(N(ch[0] - 12 - (cur === "battle" && i % 4 === 2 ? -12 : 0)), t, dt * 1.8, { type: cur === "battle" ? "sawtooth" : "triangle", vol: cur === "battle" ? 0.07 : 0.12, out: bgmGain });
    // 和音の 分散
    tone(N(ch[i % 3] + 12), t, dt * 0.9, { type: "square", vol: 0.025, out: bgmGain });
    // ドラム(バトルだけ)
    if (cur === "battle") { if (i % 4 === 0) tone(110, t, 0.12, { vol: 0.25, to: 40, out: bgmGain }); if (i % 4 === 2) bgmNoise(t, 0.08, 0.08); bgmNoise(t, 0.03, 0.025, 8000); }
    else if (i % 4 === 2) bgmNoise(t, 0.04, 0.03, 7000);
    // メロディ
    const m = sg.mel[step % sg.mel.length]; if (m) { tone(N(m), t, dt * 1.6, { type: "triangle", vol: 0.09, out: bgmGain }); tone(N(m), t, dt * 1.2, { type: "square", vol: 0.02, out: bgmGain }); }
    step++; nextT += dt;
  }
}
function bgmNoise(t, dur, vol, f = 2500) {
  const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; fl.type = "highpass"; fl.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(bgmGain); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
let want = null;
export function bgm(name) {
  want = name;
  if (!bgmOn) return stopBgm();
  if (!ctx) return;   // まだ 画面を さわっていない(さわった ときに 始まる)
  unlock(); if (ctx.state !== "running") return;
  if (cur === name && timer) return;
  stopBgm();
  cur = name; step = 0; nextT = ctx.currentTime + 0.1;
  bgmGain = ctx.createGain(); bgmGain.gain.setValueAtTime(0.0001, ctx.currentTime); bgmGain.gain.linearRampToValueAtTime(SONGS[name].vol, ctx.currentTime + 1); bgmGain.connect(master);
  timer = setInterval(bgmTick, 30); bgmTick();
}
function stopBgm() {
  if (timer) clearInterval(timer); timer = null;
  if (bgmGain && ctx) { const g = bgmGain; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.4); setTimeout(() => g.disconnect(), 600); }
  bgmGain = null; cur = null;
}
export function setBgm(on) { bgmOn = on; try { localStorage.setItem(BKEY, on ? "1" : "0"); } catch { } if (on && want) bgm(want); else stopBgm(); }
// 最初に さわった ときに 流しはじめる
["pointerdown", "touchend", "keydown"].forEach(ev => addEventListener(ev, () => { if (bgmOn && want && !timer) setTimeout(() => bgm(want), 50); }, { passive: true }));
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (ctx) ctx.suspend(); } else if (ctx) { ctx.resume(); } });

// ── ワザ・演出の 音(タイプ別)──
Object.assign(S, {
  lunge: t => noise(t, 0.22, { f: 600, to: 2600, vol: 0.22, q: 0.8 }),
  land: t => { tone(120, t, 0.12, { vol: 0.25, to: 60 }); noise(t, 0.06, { f: 1800, vol: 0.12 }); },
  bigdmg: t => { tone(90, t, 0.5, { vol: 0.45, to: 30 }); noise(t, 0.45, { f: 1200, to: 100, vol: 0.45, type: "lowpass" }); noise(t, 0.08, { f: 5000, vol: 0.25 }); },
  shatter: t => { for (let i = 0; i < 10; i++) tone(2000 + Math.random() * 3000, t + i * 0.025, 0.12, { type: "triangle", vol: 0.05 }); noise(t, 0.4, { f: 6000, vol: 0.2, type: "highpass" }); tone(80, t, 0.5, { vol: 0.3, to: 30 }); },
  coinspin: t => { for (let i = 0; i < 10; i++) tone(N(96), t + i * 0.09, 0.04, { type: "square", vol: 0.025 }); },
  stamp: t => { tone(N(84), t, 0.08, { type: "sine", vol: 0.12, to: N(96) }); tone(N(91), t + 0.07, 0.15, { type: "sine", vol: 0.1 }); },
  weak: t => { tone(N(88), t, 0.12, { type: "square", vol: 0.05 }); tone(N(95), t + 0.08, 0.2, { type: "square", vol: 0.05 }); },
  a_fire: t => { noise(t, 0.6, { f: 400, to: 2500, vol: 0.35, q: 0.6 }); for (let i = 0; i < 8; i++) noise(t + 0.1 + Math.random() * 0.4, 0.04, { f: 3000, vol: 0.15 }); tone(70, t, 0.5, { vol: 0.25, to: 40 }); },
  a_water: t => { noise(t, 0.5, { f: 900, to: 300, vol: 0.35, type: "lowpass" }); for (let i = 0; i < 6; i++) tone(500 + Math.random() * 700, t + i * 0.05, 0.08, { vol: 0.08, to: 1500 }); },
  a_grass: t => { for (let i = 0; i < 6; i++) noise(t + i * 0.06, 0.1, { f: 4000, vol: 0.12, q: 2 }); tone(N(76), t + 0.1, 0.2, { type: "triangle", vol: 0.08 }); tone(N(83), t + 0.2, 0.25, { type: "triangle", vol: 0.08 }); },
  a_thunder: t => { for (let i = 0; i < 5; i++) { tone(200 + Math.random() * 1500, t + i * 0.05, 0.05, { type: "square", vol: 0.1, to: 80 }); noise(t + i * 0.05, 0.05, { f: 5000, vol: 0.25 }); } tone(60, t + 0.2, 0.6, { type: "sawtooth", vol: 0.08, to: 40 }); },
  a_fight: t => { tone(150, t, 0.2, { vol: 0.5, to: 45 }); noise(t, 0.12, { f: 800, vol: 0.45, type: "lowpass" }); noise(t + 0.02, 0.05, { f: 3500, vol: 0.2 }); },
  a_mind: t => { tone(N(72), t, 0.6, { vol: 0.12, to: N(96) }); tone(N(79), t + 0.05, 0.6, { vol: 0.08, to: N(91) }); tone(N(84), t + 0.1, 0.5, { type: "triangle", vol: 0.06, to: N(108) }); },
  a_dark: t => { noise(t, 0.25, { f: 3000, to: 300, vol: 0.35, q: 1.2 }); tone(N(40), t, 0.5, { type: "sawtooth", vol: 0.06, to: N(28) }); },
  a_steel: t => { [523, 1397, 2489, 3329].forEach((f, i) => tone(f, t, 0.6 - i * 0.1, { type: "sine", vol: 0.08 })); noise(t, 0.04, { f: 6000, vol: 0.3 }); },
  a_dragon: t => { tone(N(36), t, 0.7, { type: "sawtooth", vol: 0.12, to: N(31) }); noise(t, 0.7, { f: 300, to: 1200, vol: 0.3, q: 0.7 }); tone(N(48), t + 0.1, 0.5, { type: "square", vol: 0.05, to: N(43) }); },
  a_none: t => { noise(t, 0.2, { f: 1500, vol: 0.3 }); tone(220, t, 0.15, { vol: 0.25, to: 80 }); },
});
