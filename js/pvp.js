// 友達と オンライン対戦(room)
//   同じ 合言葉の 部屋に 2人 そろうと 始まる。部屋の 中で 名前(peer)が 小さい ほうが「親」で 対戦を 動かし、
//   もう 1人(子)には 盤面(子から 見た 形)と「選んでね」を 送る。メッセージは 落ちる ことが あるので
//   盤面は いつも まるごと 送り、「選んでね」は 答えが 来るまで くり返す。
import { Game, REG } from "./engine/game.js?v=1798009394";
import { expand, fillEnergy, toHalf } from "./engine/deck.js?v=1798009394";
import { CARDS, BY_ID } from "./cat.js?v=1798009394";
import { BattleUI, HumanAgent } from "./battle.js?v=1798009394";

const CI = new Map(CARDS.map((c, i) => [c.id, i]));
const ci = c => CI.get(c.id) ?? 0;
const T = "pvp";
const sleep = ms => new Promise(r => setTimeout(r, ms));

let roomNS = null;
export async function roomAvailable() {
  try { roomNS = roomNS ?? await window.claude?.use?.("room"); } catch { roomNS = null; }
  return !!roomNS;
}

// ── 4KB を こえる メッセージは 分けて 送る ──
class Link {
  constructor(rm) { this.rm = rm; this.parts = new Map(); this.handlers = []; this.n = 0;
    this.off = rm.on(T, m => { if (m.sameTab) return; this.recv(m); }, e => this.onError?.(e)); }
  async send(obj) {
    const s = JSON.stringify(obj), id = `${Date.now().toString(36)}${(this.n++).toString(36)}`, N = 900;
    const k = Math.ceil(s.length / N) || 1;
    for (let i = 0; i < k; i++) { try { await this.rm.emit(T, { id, i, k, d: s.slice(i * N, (i + 1) * N) }); } catch (e) { console.warn("emit", e); } }
  }
  recv(m) {
    const d = m.data; if (!d || typeof d.id !== "string" || typeof d.d !== "string") return;
    let p = this.parts.get(d.id); if (!p) { p = { k: d.k, got: [], t: Date.now() }; this.parts.set(d.id, p); }
    p.got[d.i] = d.d;
    if (p.got.filter(x => x !== undefined).length === p.k) {
      this.parts.delete(d.id);
      let obj; try { obj = JSON.parse(p.got.join("")); } catch { return; }
      for (const h of this.handlers) h(obj, m);
    }
    for (const [k, v] of this.parts) if (Date.now() - v.t > 20000) this.parts.delete(k);
  }
  on(h) { this.handlers.push(h); }
  close() { try { this.off?.(); } catch { } }
}

// ── 待ち合わせ ──
//   onStatus(text) で 画面に 状況を 出す。始まると 対戦画面に なり、終わると 勝ち負け(自分から 見て)を 返す
//   つなぎ方: claude.ai の 中なら room、ほかの サイトなら PeerJS(2人の 端末を 直接 つなぐ WebRTC)
export async function playFriend({ code, nick, cards, reg, onStatus, aborted }) {
  const viaRoom = await roomAvailable();
  const c = viaRoom ? await connectRoom(code, nick, onStatus, aborted) : await connectPeer(code, nick, onStatus, aborted);
  if (!c) return -2;
  let leftCb = null; c.onLeft(() => leftCb?.());
  try {
    onStatus?.(`${c.opNick}さんが 来ました! 準備中…`);
    return c.host ? await runHost({ link: c.link, cards, reg, nick, opNick: c.opNick, setLeft: f => leftCb = f })
                  : await runGuest({ link: c.link, cards, nick, opNick: c.opNick, setLeft: f => leftCb = f });
  } finally { c.close(); }
}
async function connectRoom(code, nick, onStatus, aborted) {
  const rm = await roomNS.join(`pvp-${code}`);
  const link = new Link(rm);
  await rm.presence({ nick: String(nick).slice(0, 12), ready: true });
  const leftFns = [];
  const peersNow = () => rm.peers().filter(p => p.kind === "viewer");
  rm.onPeers(ch => { if (ch.left.length) leftFns.forEach(f => f()); });
  const close = () => { link.close(); rm.leave().catch(() => { }); };
  for (;;) {
    if (aborted?.()) { close(); return null; }
    const ps = peersNow();
    if (ps.some(p => p.sameTab) && ps.some(p => !p.sameTab)) break;
    onStatus?.("相手を 待っています…(同じ 合言葉を 入れてもらってね)");
    await sleep(800);
  }
  const me = peersNow().find(p => p.sameTab), op = peersNow().filter(p => !p.sameTab).sort((a, b) => a.peer < b.peer ? -1 : 1)[0];
  return { host: me.peer < op.peer, opNick: String(op.presence?.nick ?? "相手").slice(0, 12) || "相手", link, onLeft: f => leftFns.push(f), close };
}

// PeerJS(サインイン いらず)。合言葉から 決まる ID を 先に とった ほうが 親
const PEERJS = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js";
function loadPeerJS() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = PEERJS; sc.onload = res; sc.onerror = () => rej(new Error("つなぐ ための 部品を 読み込めませんでした(ネットに つながっているか 確認してね)")); document.head.append(sc); });
}
async function connectPeer(code, nick, onStatus, aborted) {
  onStatus?.("つないでいます…");
  await loadPeerJS();
  const hostId = `mcardweb-${code}`;
  const openPeer = id => new Promise((res, rej) => {
    const p = id ? new window.Peer(id) : new window.Peer();
    const t = setTimeout(() => rej(new Error("つなぎ役の サーバーに つながりませんでした")), 15000);
    p.on("open", () => { clearTimeout(t); res(p); });
    p.on("error", e => { clearTimeout(t); rej(e); });
  });
  let peer, host = true;
  try { peer = await openPeer(hostId); }
  catch (e) { if (e?.type !== "unavailable-id") throw e; host = false; peer = await openPeer(null); }
  let conn = null;
  if (host) {
    onStatus?.("相手を 待っています…(同じ 合言葉を 入れてもらってね)");
    conn = await new Promise(res => {
      peer.on("connection", c => { if (!conn) res(c); else c.close(); });
      const iv = setInterval(() => { if (aborted?.()) { clearInterval(iv); res(null); } }, 500);
    });
    if (!conn) { peer.destroy(); return null; }
  } else {
    onStatus?.("相手に つないでいます…");
    conn = peer.connect(hostId, { reliable: true });
  }
  await new Promise((res, rej) => { if (conn.open) return res(); conn.on("open", res); conn.on("error", rej); setTimeout(() => rej(new Error("相手に つながりませんでした(ネットの 環境に よっては つながらない ことが あります)")), 20000); });
  // 名前を 交換
  const handlers = [], leftFns = [];
  let opNick = null;
  conn.on("data", d => { if (d?.t === "nick") { opNick = String(d.nick ?? "相手").slice(0, 12) || "相手"; return; } for (const h of handlers) h(d); });
  conn.on("close", () => leftFns.forEach(f => f()));
  peer.on("disconnected", () => { try { peer.reconnect(); } catch { } });
  conn.send({ t: "nick", nick: String(nick).slice(0, 12) });
  for (let i = 0; !opNick && i < 50; i++) { conn.send({ t: "nick", nick: String(nick).slice(0, 12) }); await sleep(200); }
  const link = { send: async o => { try { conn.send(o); } catch { } }, on: h => handlers.push(h), close() { } };
  return { host, opNick: opNick ?? "相手", link, onLeft: f => leftFns.push(f), close: () => { try { conn.close(); } catch { } setTimeout(() => peer.destroy(), 500); } };
}

// ── 親: 対戦を 動かす ──
function snapFor(g, side) {      // side から 見た 盤面(side が 0番)
  const fl = i => i === side ? 0 : 1;
  const sl = s => s ? [s.uid, fl(s.owner), s.cards.map(ci), s.energy.map(ci), g.energyList(s).map(x => x.u), s.tool ? ci(s.tool) : -1, s.dmg, g.maxHp(s), Object.keys(s.st).filter(k => s.st[k])] : null;
  const P = [g.P[side], g.P[1 - side]].map((p, i) => ({ n: p.name, h: i === 0 ? p.hand.map(c => [c.uid, ci(c)]) : p.hand.length, dk: p.deck.length, ds: p.discard.map(ci), pz: p.prizes.length, a: sl(p.active), b: p.bench.map(sl) }));
  return { cur: fl(g.cur), turn: g.turn, reg: g.reg, st: g.stadium ? [ci(g.stadium.card), fl(g.stadium.owner)] : null, P, over: g.over, w: g.winner < 0 ? -1 : fl(g.winner), why: g.reason };
}
function runHost({ link, cards, reg, nick, opNick, setLeft }) {
  return new Promise(resolve => {
    let guestCards = null, started = false, done = false;
    const asks = new Map(); let askN = 0;
    let g, ui, stT = 0;
    link.on(msg => {
      if (msg.t === "deck" && !guestCards) guestCards = msg;
      if (msg.t === "ans" && asks.has(msg.id)) { const a = asks.get(msg.id); asks.delete(msg.id); clearInterval(a.iv); a.res(msg.v); }
      if (msg.t === "stamp" && ui) ui.showStamp(1, String(msg.s).slice(0, 4));
      if (msg.t === "quit" && g && !g.over) { g.end(0, `${opNick}さんが こうさんした`); flushAsks(); }
    });
    const flushAsks = () => { for (const [, a] of asks) { clearInterval(a.iv); a.res(a.kind === "action" ? { t: "end" } : []); } asks.clear(); };
    setLeft(() => { if (g && !g.over) { g.end(0, `${opNick}さんが いなくなった`); flushAsks(); ui?.say("相手が いなくなりました"); } });
    // 子に 聞く(答えが 来るまで くり返す)
    const ask = (kind, payload) => new Promise(res => {
      if (g.over) return res(kind === "action" ? { t: "end" } : []);
      const id = ++askN; const send = () => link.send({ t: "ask", id, kind, ...payload, s: snapFor(g, 1) });
      const a = { res, kind, iv: setInterval(send, 2500) }; asks.set(id, a); send();
    });
    const remote = {
      action: (gg, me, list) => ask("action", { acts: list }),
      choose: async (gg, me, req) => {
        const r = { kind: req.kind, min: req.min, max: req.max, title: req.title, cost: req.cost, units: req.units, shown: req.shown?.map(c => c.name) };
        if (req.kind === "cards") r.cards = req.cards.map(c => [c.uid ?? 0, ci(c)]);
        if (req.kind === "slots") r.slots = req.slots.map(s => s.uid);
        const v = await ask("choose", { req: r });
        return Array.isArray(v) ? v.filter(Number.isInteger) : [];
      },
    };
    (async () => {
      // 子の デッキを 待つ
      for (let i = 0; !guestCards && i < 120; i++) { await link.send({ t: "hello", reg }); await sleep(1000); }
      if (!guestCards) { resolve(-2); return; }
      const fix = list => { const R = REG[reg]; const t = list.reduce((a, [, n]) => a + n, 0); return reg === "half" && t > 30 ? toHalf(list, BY_ID) : fillEnergy(list, BY_ID, R.deck); };
      const okList = l => Array.isArray(l) && l.every(x => Array.isArray(x) && BY_ID.has(x[0]) && Number.isInteger(x[1]) && x[1] > 0 && x[1] <= 60);
      const theirs = okList(guestCards.cards) ? guestCards.cards : [["SD1-001", 4], ["SD1-E02", 26]];
      ui = new BattleUI({ name: opNick, pvp: true });
      const human = new HumanAgent(ui);
      g = new Game({ decks: [expand(fix(cards), BY_ID), expand(fix(theirs), BY_ID)], agents: [human, remote], reg, names: [String(nick).slice(0, 12) || "あなた", opNick],
        view: { ev: (gg, e) => {
          const big = ["turn", "damage", "ko", "heal", "prize", "coin", "promote", "end"].includes(e.k);
          link.send({ t: "ev", e: { k: e.k, u: e.slot?.uid, v: e.v, heads: e.heads, p: e.p === undefined ? undefined : 1 - e.p, text: e.text, to: e.target?.uid, atk: e.atk?.name, c: e.card?.id, weak: e.weak, label: e.label, mega: e.mega }, ...(big ? { s: snapFor(gg, 1) } : {}) });
          if (!big) { clearTimeout(stT); stT = setTimeout(() => link.send({ t: "state", s: snapFor(gg, 1) }), 150); }
          return ui.ev(gg, e);
        } } });
      ui.g = g; ui.human = human; ui.sendStamp = s => link.send({ t: "stamp", s });
      started = true;
      await link.send({ t: "start", reg, nick });
      ui.open();
      const tick = setInterval(() => { if (g) link.send({ t: "state", s: snapFor(g, 1) }); }, 4000);
      let w = -1;
      try { w = await g.play(); } catch (e) { console.error(e); ui.say("エラーで 対戦を 終えました"); }
      clearInterval(tick); flushAsks();
      for (let i = 0; i < 3; i++) { await link.send({ t: "end", s: snapFor(g, 1) }); await sleep(300); }
      done = true;
      await ui.result(w); ui.close(); resolve(w);
    })();
  });
}

// ── 子: 盤面を 受けとって 見せ、聞かれたら 答える ──
class FakeGame {
  constructor() { this.P = [this.blank(), this.blank()]; this.R = REG.standard; this.reg = "standard"; this.stadium = null; this.log = []; this.cur = 1; this.turn = 0; this.over = false; this.winner = -1; this.reason = ""; this.map = new Map(); }
  blank() { return { name: "", hand: [], deck: [], discard: [], prizes: [], active: null, bench: [] }; }
  apply(s) {
    if (!s) return;
    this.cur = s.cur; this.turn = s.turn; this.reg = s.reg; this.R = REG[s.reg] ?? REG.standard; this.over = s.over; this.winner = s.w; this.reason = s.why ?? "";
    this.stadium = s.st ? { card: CARDS[s.st[0]], owner: s.st[1] } : null;
    this.map = new Map();
    const sl = a => { if (!a) return null; const x = { uid: a[0], owner: a[1], cards: a[2].map(i => CARDS[i]), energy: a[3].map(i => CARDS[i]), _u: a[4], tool: a[5] >= 0 ? CARDS[a[5]] : null, dmg: a[6], _mx: a[7], st: Object.fromEntries(a[8].map(k => [k, 1])) }; this.map.set(x.uid, x); return x; };
    this.P = s.P.map((p, i) => ({ idx: i, name: p.n, hand: Array.isArray(p.h) ? p.h.map(([u, c]) => ({ ...CARDS[c], uid: u })) : Array.from({ length: p.h }, () => null), deck: { length: p.dk }, discard: p.ds.map(c => CARDS[c]), prizes: { length: p.pz }, active: sl(p.a), bench: p.b.map(sl) }));
  }
  top(s) { return s.cards[s.cards.length - 1]; }
  maxHp(s) { return s._mx; }
  energyList(s) { return s.energy.map((e, i) => ({ e, u: s._u[i] ?? ["none"] })); }
  findSlot(u) { return this.map.get(u) ?? null; }
  slots(p) { return [p.active, ...p.bench].filter(Boolean); }
  end() { }
}
function runGuest({ link, cards, nick, opNick, setLeft }) {
  return new Promise(resolve => {
    const g = new FakeGame();
    const ui = new BattleUI({ name: opNick, pvp: true });
    ui.g = g;
    let started = false, ended = false, lastAsk = 0; const answers = new Map();
    const q = []; let busy = false;
    const pump = async () => {
      if (busy) return; busy = true;
      while (q.length) { const m = q.shift(); try { await handle(m); } catch (e) { console.warn(e); } }
      busy = false;
    };
    const finish = async () => { if (ended) return; ended = true; clearInterval(hello); const w = g.winner; await ui.result(w); ui.close(); resolve(w); };
    const handle = async msg => {
      if (msg.t === "start" && !started) { started = true; ui.open(); return; }
      if (msg.t === "stamp") { ui.showStamp(1, String(msg.s).slice(0, 4)); return; }
      if (!started) return;
      if (msg.s) g.apply(msg.s);
      if (msg.t === "ev") {
        const e = { ...msg.e, slot: g.findSlot(msg.e.u), target: msg.e.to !== undefined ? g.findSlot(msg.e.to) : undefined, atk: msg.e.atk ? { name: msg.e.atk } : undefined, card: msg.e.c ? BY_ID.get(msg.e.c) : undefined };
        if (e.k === "log") g.log.push(e.text);
        await ui.ev(g, e);
      }
      if (msg.t === "state") ui.render();
      if (msg.t === "ask") {
        if (answers.has(msg.id)) { link.send({ t: "ans", id: msg.id, v: answers.get(msg.id) }); return; }
        if (msg.id <= lastAsk) return;      // 答えている 途中の くり返し
        lastAsk = msg.id;
        let v;
        const auto = globalThis.__mcardAuto;     // 動作 確認用
        if (auto && msg.kind === "action") { await sleep(30); const A = msg.acts; v = A.find(a => a.t === "bench") ?? A.find(a => a.t === "attach") ?? A.find(a => a.t === "evolve") ?? A.find(a => a.t === "attack") ?? { t: "end" }; }
        else if (auto) { const r = msg.req; v = r.kind === "yesno" ? [0] : Array.from({ length: r.units ? (r.cards?.length ?? 0) : Math.max(r.min, r.kind === "slots" ? 1 : 0) }, (_, i) => i); }
        else if (msg.kind === "action") v = await ui.askAction(msg.acts);
        if (v === undefined) {
          const r = { ...msg.req };
          if (r.kind === "cards") r.cards = r.cards.map(([u, c]) => ({ ...CARDS[c], uid: u }));
          if (r.kind === "slots") r.slots = r.slots.map(u => g.findSlot(u)).filter(Boolean);
          if (r.shown) r.shown = r.shown.map(n => ({ name: n }));
          v = await ui.askChoose(r);
        }
        answers.set(msg.id, v);
        link.send({ t: "ans", id: msg.id, v });
      }
      if (msg.t === "end" || g.over) await finish();
    };
    link.on(msg => { q.push(msg); pump(); });
    // こうさん・相手が いなくなった
    ui.onQuit = () => { link.send({ t: "quit" }); };
    ui.sendStamp = s => link.send({ t: "stamp", s });
    setLeft(() => { if (!ended) { g.over = true; g.reason = `${opNick}さんが いなくなった`; g.winner = 0; if (!started) { ended = true; clearInterval(hello); resolve(-2); } else finish(); } });
    // デッキを 送る(始まるまで くり返す)
    const hello = setInterval(() => { if (!started) link.send({ t: "deck", cards, nick }); }, 1500);
    link.send({ t: "deck", cards, nick });
  });
}
