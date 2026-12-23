// 対戦画面(スマホ縦): 上が 相手、下が 自分。カードを タップして 操作
import { Game, REG } from "./engine/game.js?v=1798008993";
import { CpuAgent } from "./engine/ai.js?v=1798008993";
import { expand, fillEnergy, toHalf } from "./engine/deck.js?v=1798008993";
import { STATUS_JP, KIND_JP, TYPE_JP } from "./engine/util.js?v=1798008993";
import { play, bgm } from "./sfx.js?v=1798008993";
import { FX, FX_CSS } from "./fx.js?v=1798008993";
import { S, save } from "./store.js?v=1798008993";
import { BY_ID, img, pic, face, BACK, cardHTML, E, rivalDeck, tok, costHTML } from "./cat.js?v=1798008993";

const root = () => document.getElementById("battle");
const sleep = ms => new Promise(r => setTimeout(r, ms * (globalThis.__mcardSpeed ?? 1)));
const fixLog = t => String(t).replace(/ダメカンを\s*(\d+)個/g, (_, n) => `${n * 10}ダメージ`).replace(/ダメカン/g, "ダメージ");

const CSS = `<style>${FX_CSS}
#battle{position:fixed;inset:0;z-index:12;background:repeating-linear-gradient(45deg,rgba(255,255,255,.012) 0 2px,transparent 2px 6px),repeating-linear-gradient(-45deg,rgba(0,0,0,.025) 0 2px,transparent 2px 6px),radial-gradient(ellipse 90% 60% at 50% 50%,#23966a,#0f5c3d 60%,#062b1c 100%),#0b4a30;display:flex;flex-direction:column;padding:env(safe-area-inset-top) 6px 0;user-select:none;-webkit-user-select:none;overflow:hidden}
#battle .bar{display:flex;align-items:center;gap:8px;font-size:11px;padding:3px 4px;color:#e8fff1;white-space:nowrap}
#battle .bar .who{overflow:hidden;text-overflow:ellipsis;max-width:40%}
#battle .bar b{font-size:13px}
#battle .bar .sp{flex:1}
#battle .pz{display:inline-flex;gap:2px}#battle .pz i{width:9px;height:12px;border-radius:2px;background:#fff;opacity:.85}
#battle{--sw:min(14vw,58px);--pw:min(calc(var(--sw) - 8px),4.8vh);--zw:min(calc(var(--sw) - 16px),4vh);--bw:min(calc((100vw - 2 * var(--sw) - 50px) / 5),7.2vh);--aw:min(25vw,118px,10.6vh);--hw:min(19vw,92px,9vh)}
@supports(height:1dvh){#battle{--sw:min(14vw,58px);--pw:min(calc(var(--sw) - 8px),4.8dvh);--zw:min(calc(var(--sw) - 16px),4dvh);--bw:min(calc((100vw - 2 * var(--sw) - 50px) / 5),7.2dvh);--aw:min(25vw,118px,10.6dvh);--hw:min(19vw,92px,9dvh)}}
#battle .bench{display:grid;grid-template-columns:repeat(5,var(--bw));justify-content:center;gap:4px}
#battle .mid{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;padding:2px 4%}
#battle .slot{position:relative;aspect-ratio:256/358;border-radius:6px;background:rgba(0,0,0,.18);outline:1px dashed rgba(255,255,255,.25);padding:0;min-height:0}
#battle .slot.has{outline:0;box-shadow:0 4px 10px #0007}
#battle .slot .pic{width:100%;height:100%;border-radius:6px}
#battle .act{width:var(--aw);justify-self:center}
#battle .hp{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.72);font-size:10px;font-weight:800;text-align:center;border-radius:0 0 6px 6px;line-height:1.35}
#battle .act .hp{font-size:12px}
#battle .hp.lo{color:#ff8b7f}
#battle .en{position:absolute;left:1px;top:1px;display:flex;flex-wrap:wrap;gap:1px;max-width:100%}
#battle .en img{width:13px;height:13px}
#battle .act .en img{width:17px;height:17px}
#battle .stt{position:absolute;right:1px;top:1px;display:grid;gap:1px}
#battle .stt span{background:#7b2bd6;color:#fff;font-size:9px;border-radius:4px;padding:0 3px}
#battle .tl{position:absolute;right:2px;bottom:16px;width:14px;height:14px}
#battle .tgt{outline:3px solid #ffd23f!important;animation:pulse .9s infinite}
@keyframes pulse{50%{outline-color:#fff}}
#battle .fl{position:absolute;left:50%;top:30%;transform:translateX(-50%);font-weight:800;font-size:22px;color:#ff4b3a;text-shadow:0 2px 0 #000;animation:up .9s forwards;pointer-events:none}
#battle .fl.h{color:#7dffb0}
@keyframes up{to{transform:translate(-50%,-36px);opacity:0}}
#battle .ko{animation:ko .6s}
@keyframes ko{50%{filter:brightness(3) saturate(0)}}
#battle .stad{width:min(13vw,52px);flex:none}
#battle .log{text-align:center;font-size:13px;min-height:2.6em;padding:2px 8px;flex:1;gap:8px;color:#fff;text-shadow:0 1px 2px #000;display:flex;align-items:center;justify-content:center}
#battle .hand{display:flex;gap:5px;overflow-x:auto;padding:6px 4px 4px;flex:none;min-height:calc(var(--hw) * 1.4 + 10px)}
#battle .hand button{flex:none;width:var(--hw);padding:0;border-radius:6px;background:none;position:relative}
#battle .hand button .pic{border-radius:6px}
#battle .hand button.can{box-shadow:0 0 0 2px #ffd23f}
#battle .hand button:not(.can){filter:brightness(.8)}
#battle .ctl{display:grid;grid-template-columns:1fr 1fr 1.4fr;gap:6px;padding:4px 2px 6px}
#battle .ctl button{min-height:44px;font-size:14px}
#battle .banner{position:absolute;left:0;right:0;top:42%;text-align:center;font-size:28px;font-weight:800;color:#fff;text-shadow:0 3px 0 #0008;pointer-events:none;animation:bn 1.1s forwards}
@keyframes bn{0%{opacity:0;transform:scale(.7)}20%{opacity:1;transform:scale(1)}80%{opacity:1}100%{opacity:0}}
#battle .opp .slot{transform:none}
#battle .who{font-weight:800}
#battle .board{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:space-evenly;gap:4px;transform:perspective(1000px) rotateX(15deg);transform-origin:50% 70%;transform-style:flat}
#battle .log .emb{position:absolute;left:50%;top:50%;width:84px;height:84px;margin:-42px 0 0 -42px;opacity:.16;pointer-events:none}
#battle .stbtn{min-height:30px;padding:0 10px;border-radius:99px;background:rgba(255,255,255,.14);font-size:18px}
#battle .stpal{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
#battle .stpal button{font-size:34px;min-height:64px;background:rgba(255,255,255,.12);border-radius:14px}
#battle .hand button{touch-action:pan-x;-webkit-touch-callout:none}
#battle .hand button.lift{opacity:.35}
#battle .drag{position:fixed;z-index:20;pointer-events:none;transform:translate(-50%,-70%) rotate(-4deg);filter:drop-shadow(0 12px 18px #000a)}
#battle .drag .pic{border-radius:6px}
#battle .slot.tgt:not(.has){outline:2px dashed #ffd23f!important}
#battle .over{outline:3px solid #fff!important;box-shadow:0 0 18px #ffd23f!important}
#battle .half.drop{border-color:#ffd23f;border-style:dashed}
#battle .half{margin:0 2px;padding:1px 0;border-radius:16px;border:1.5px solid rgba(255,255,255,.16);background:linear-gradient(rgba(0,0,0,.14),rgba(0,0,0,.06));box-shadow:inset 0 0 24px rgba(0,0,0,.25)}
#battle .half.me{background:linear-gradient(rgba(0,0,0,.06),rgba(0,0,0,.14))}
#battle .half.turn{border-color:rgba(255,210,63,.7);box-shadow:inset 0 0 24px rgba(0,0,0,.25),0 0 14px rgba(255,210,63,.35)}
#battle .slot:not(.has)::after{content:attr(data-l);position:absolute;inset:0;display:grid;place-items:center;font-size:9px;color:rgba(255,255,255,.28);font-weight:800;letter-spacing:.05em}
#battle .act:not(.has){outline:1.5px dashed rgba(255,255,255,.3);background:radial-gradient(circle,rgba(255,255,255,.08),rgba(0,0,0,.15))}
#battle .half{display:grid;grid-template-columns:var(--sw) minmax(0,1fr) var(--sw);gap:3px;align-items:stretch;padding:2px 3px!important}
#battle .hc{display:flex;flex-direction:column;gap:3px;justify-content:center}
#battle .hc .actrow{display:flex;justify-content:center}
#battle .hc .bench{padding:0}
#battle .hl,#battle .hr{display:flex;flex-direction:column;align-items:center;gap:6px}
#battle .me .hl{justify-content:flex-end}#battle .me .hr{justify-content:flex-end}
#battle .opp .hl{justify-content:flex-start}#battle .opp .hr{justify-content:flex-start}
#battle .log .stad{position:absolute;left:10px;top:50%;transform:translateY(-50%);z-index:1}
#battle .prz{display:flex;flex-direction:column;gap:4px;align-items:center}
#battle .prz .pr{position:relative;width:calc(var(--zw) + 5px);height:calc(var(--zw) * 1.4 + 5px)}
#battle .prz .pr i{position:absolute}
#battle .prz .pr i:nth-child(2){left:5px;top:5px}
#battle .opp .prz .pr i:nth-child(2){left:0;top:0}#battle .opp .prz .pr i:nth-child(1){left:5px;top:5px}
#battle .prz i{width:var(--zw);aspect-ratio:256/358;border-radius:2px;background:url(img/back.webp) center/cover;box-shadow:0 1px 3px #0008}
#battle .prz i.x{background:none;outline:1px dashed rgba(255,255,255,.22)}
#battle .pile{position:relative;width:var(--pw);aspect-ratio:256/358;border-radius:4px;padding:0;min-height:0;background:rgba(0,0,0,.18);outline:1px dashed rgba(255,255,255,.22)}
#battle .pile.dk{background:url(img/back.webp) center/cover;outline:0;box-shadow:1px 1px 0 #ddd,2px 2px 0 #aaa,3px 3px 0 #888,4px 4px 6px #000a}
#battle .pile .pic{border-radius:4px;width:100%;height:100%}
#battle .pile b{position:absolute;left:50%;bottom:-6px;transform:translateX(-50%);background:#000c;border-radius:99px;font-size:10px;line-height:1.5;padding:0 6px;color:#fff}
#battle .pile em{position:absolute;inset:0;display:grid;place-items:center;font-style:normal;font-size:7px;white-space:nowrap;letter-spacing:-.05em;color:rgba(255,255,255,.35);font-weight:800}
#battle .plate{display:flex;align-items:center;gap:6px;min-width:0;flex:1}#battle .plate .who{max-width:none}
#battle .plate .face{width:24px;height:24px;box-shadow:0 0 0 1.5px #fff}
#battle .plate .me{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#ffd23f,#ff9f1c);color:#1b1b1b;font-weight:800;font-size:12px;flex:none}
#battle .log{position:relative}
#battle .log::before{content:"";position:absolute;left:4%;right:4%;top:50%;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent)}
#battle .log>span{position:relative;background:rgba(6,43,28,.75);border-radius:99px;padding:3px 12px;box-shadow:0 0 0 1px rgba(255,255,255,.15)}
#battle .log>span:empty{display:none}
#battle .tray{margin:4px -6px 0;padding:0 6px env(safe-area-inset-bottom);background:linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.45));border-top:1px solid rgba(255,255,255,.12);border-radius:18px 18px 0 0}
#battle .ctl button{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.12)}
#battle .ctl button.go{background:linear-gradient(#ffe066,#ffc21a);border:0;box-shadow:0 3px 0 #b8860b}
#battle .ohand{position:relative;flex:none;height:30px;overflow:hidden;margin:-2px 0 2px;pointer-events:none}
#battle .ohand i{position:absolute;left:50%;bottom:0;width:30px;height:42px;margin-left:-15px;border-radius:3px;background:url(img/back.webp) center/cover;box-shadow:0 2px 4px #0008;transform-origin:50% -140px}
#battle .ohand .n{position:absolute;left:calc(50% + var(--ow,40px));top:2px;font-size:12px;font-weight:800;color:#fff;text-shadow:0 1px 2px #000}
#battle .thinking{opacity:.75}
</style>`;

const LV = ["やさしい", "ふつう", "つよい"];

export function startBattle({ rival, myCards, reg }) {
  return new Promise(resolve => {
    const R = REG[reg];
    let mine = myCards.map(x => [...x]);
    const tot = l => l.reduce((a, [, n]) => a + n, 0);
    if (reg === "half" && tot(mine) > 30) mine = toHalf(mine, BY_ID); else mine = fillEnergy(mine, BY_ID, R.deck);
    let theirs = rivalDeck(rival);
    if (reg === "half") theirs = toHalf(theirs, BY_ID); else theirs = fillEnergy(theirs, BY_ID, 60);
    const ui = new BattleUI(rival);
    const human = new HumanAgent(ui);
    const g = new Game({ decks: [expand(mine, BY_ID), expand(theirs, BY_ID)], agents: [human, new CpuAgent(rival.level ?? 1)], view: ui, reg, names: ["あなた", rival.name] });
    ui.g = g; ui.human = human;
    ui.open();
    g.play().catch(e => { console.error(e); ui.say("エラーで 対戦を 終えました"); return -1; }).then(w => ui.result(w).then(() => { ui.close(); resolve(w); }));
  });
}

export class HumanAgent {
  constructor(ui) { this.ui = ui; this.auto = globalThis.__mcardAuto ? new CpuAgent(1) : null; }   // __mcardAuto: 動作 確認用(自動で 遊ぶ)
  action(g, me, list) { if (this.auto) { this.ui.acts = list; this.ui.render(); this.ui.acts = null; return this.auto.action(g, me, list); } return this.ui.askAction(list); }
  choose(g, me, req) { return this.auto ? this.auto.choose(g, me, req) : this.ui.askChoose(req); }
}

export class BattleUI {
  constructor(rival) { this.fx = new FX(root); this.rival = rival; this.acts = null; this.pend = null; this.logLine = ""; this.quit = false; }
  open() {
    bgm("battle");
    const r = root(); r.hidden = false; document.body.style.overflow = "hidden";
    r.innerHTML = CSS + `<div id="bb" style="display:contents"></div>`;
    this.render();
  }
  close() { bgm("menu"); const r = root(); r.hidden = true; r.innerHTML = ""; document.body.style.overflow = ""; }
  get my() { return this.g.P[0]; } get op() { return this.g.P[1]; }

  // ── エンジンからの お知らせ ──
  async ev(g, e) {
    if (this.quit && e.k !== "end") return;
    const cpu = g.cur === 1 || this.setupCpu, R = () => root();
    if (e.k === "log") { this.say(e.text); await sleep(cpu ? 420 : 160); return; }
    // カードが 飛ぶ 前の 場所(手札)を 覚えておく
    const card = e.card ?? (e.slot && e.k === "bench" ? g.top(e.slot) : null);
    const actor = e.p ?? e.slot?.owner ?? g.cur;
    let from = null;
    if (card && ["bench", "evolve", "attach", "tool", "trainer", "stadium"].includes(e.k)) {
      const h = actor === 0 ? R().querySelector(`[data-h="${card.uid}"]`) : null;
      from = (h ?? R().querySelector(actor === 0 ? ".tray .hand" : ".ohand"))?.getBoundingClientRect() ?? null;
    }
    const koEl = e.k === "ko" ? R().querySelector(`[data-u="${e.slot?.uid}"]`) : null;
    if (e.k !== "ko") this.render();
    const at = u => R().querySelector(`[data-u="${u}"]`);
    switch (e.k) {
      case "turn": play("turn"); this.banner(e.p === 0 ? "あなたの 番" : `${this.rival.name}の 番`); await sleep(700); return;
      case "coin": await this.fx.coin(e.heads, e.label); return;
      case "bench": case "evolve": case "tool": await this.fx.fly(card, from, at(e.slot?.uid)); if (e.k === "evolve") play(e.mega ? "r3" : "r1"); return;
      case "attach": if (from) await this.fx.fly(card, from, at(e.slot?.uid)); else play("energy"); { const el = at(e.slot?.uid); if (el) { const r = el.getBoundingClientRect(); this.fx.ring(r.left + r.width / 2, r.top + r.height / 2, "#ffd23f", r.width); } } play("energy"); return;
      case "trainer": await this.fx.showBig(card, from); return;
      case "stadium": await this.fx.fly(card, from, R().querySelector(".stad")); return;
      case "attack_start": { const top = e.slot ? g.top(e.slot) : null; await this.fx.attack(at(e.slot?.uid), at(e.target?.uid), e.atk?.name ?? "", top?.type); return; }
      case "damage": this.fx.number(at(e.slot?.uid), e.v, { weak: e.weak }); await sleep(cpu ? 600 : 480); return;
      case "status_tick": this.fx.number(at(e.slot?.uid), e.v); await sleep(450); return;
      case "heal": play("heal"); this.fx.number(at(e.slot?.uid), e.v, { heal: true }); await sleep(420); return;
      case "ko": await this.fx.shatter(koEl, e.slot ? g.top(e.slot) : null); this.render(); return;
      case "end": return;
    }
    if (cpu) await sleep(260);
  }
  showStamp(who, s) { this.fx.stamp(who, s, root().querySelector(who ? ".bar .plate" : ".tray .bar .plate")); }
  stampMenu() {
    const L = ["👍", "😆", "😮", "😢", "🔥", "👏", "🙏", "💦"];
    this.sheet(`<h2>スタンプ</h2><div class="stpal">${L.map(x => `<button data-s="${x}">${x}</button>`).join("")}</div><div class="btns"><button data-x>とじる</button></div>`, m => m.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { this.closeSheet(); this.showStamp(0, b.dataset.s); this.sendStamp?.(b.dataset.s); }));
  }
  say(t) { this.logLine = fixLog(t); const el = root().querySelector(".log > span"); if (el) el.textContent = this.logLine; }
  banner(t) { root().querySelectorAll(".banner").forEach(x => x.remove()); const b = document.createElement("div"); b.className = "banner"; b.textContent = t; root().append(b); setTimeout(() => b.remove(), 1150); }
  float(slot, t, heal) { const el = root().querySelector(`[data-u="${slot?.uid}"]`); if (!el) return; const f = document.createElement("div"); f.className = "fl" + (heal ? " h" : ""); f.textContent = t; el.append(f); setTimeout(() => f.remove(), 900); }
  flash(slot) { const el = root().querySelector(`[data-u="${slot?.uid}"]`); el?.classList.add("ko"); }

  // ── 盤面 ──
  slotHTML(s, big, mine) {
    if (!s) return `<div class="slot ${big ? "act" : ""}" data-l="${big ? "バトル場" : "ベンチ"}"></div>`;
    const g = this.g, c = g.top(s), mx = g.maxHp(s), hp = Math.max(0, mx - s.dmg);
    const en = g.energyList(s).flatMap(x => x.u.map(u => u === "any" ? "none" : u)).slice(0, 12);
    const st = Object.keys(s.st).filter(k => STATUS_JP[k]).map(k => `<span>${STATUS_JP[k]}</span>`).join("");
    const tg = this.pend?.targets?.has(s.uid) ? " tgt" : "";
    return `<button class="slot has ${big ? "act" : ""}${tg}" data-u="${s.uid}" data-m="${mine ? 1 : 0}">${pic(c, "c")}
      <div class="en">${en.map(t => `<img src="${tok(t)}" alt="">`).join("")}</div><div class="stt">${st}</div>
      ${s.tool ? `<img class="tl" src="img/t10.png" alt="どうぐ">` : ""}<div class="hp ${hp * 4 <= mx ? "lo" : ""}">${hp}/${mx}</div></button>`;
  }
  render() {
    const ohand = n => { const k = Math.min(n, 12), step = Math.min(7, 40 / Math.max(1, k - 1)); return Array.from({ length: k }, (_, i) => `<i style="transform:rotate(${(-(i - (k - 1) / 2) * step).toFixed(1)}deg)"></i>`).join("") + `<span class="n" style="--ow:${Math.round(Math.sin((k - 1) / 2 * step * Math.PI / 180) * 170) + 22}px">${n}</span>`; };
    const g = this.g; if (!g) return;
    const bb = root().querySelector("#bb"); if (!bb) return;
    const me = this.my, op = this.op, R = g.R;
    const bench = (p, mine) => Array.from({ length: R.bench }, (_, i) => this.slotHTML(p.bench[i], false, mine)).join("");
    const pz = p => `<span class="pz">${Array.from({ length: p.prizes.length }, () => "<i></i>").join("")}</span>`;
    const acts = this.acts ?? [];
    const idOf = u => me.hand.find(h => h.uid === u)?.id;
    const can = c => acts.some(a => a.uid !== undefined && idOf(a.uid) === c.id);
    const myTurn = !!this.acts;
    const prz = p => { const tot = R.prizes ?? 6, per = Math.max(1, Math.ceil(tot / 3)), n = p.prizes.length; let k = 0; return `<div class="prz" aria-label="サイド ${n}枚">${Array.from({ length: Math.ceil(tot / per) }, () => `<div class="pr">${Array.from({ length: per }, () => `<i class="${k++ < n ? "" : "x"}"></i>`).join("")}</div>`).join("")}</div>`; };
    const deckP = p => `<div class="pile dk" aria-label="山札"><b>${p.deck.length}</b></div>`;
    const trashP = (p, who) => `<button class="pile" data-tr="${who}" aria-label="トラッシュ">${p.discard.length ? pic(p.discard[p.discard.length - 1]) : "<em>トラッシュ</em>"}<b>${p.discard.length}</b></button>`;
    const curMe = g.cur === 0;
    bb.innerHTML = `
      <div class="bar"><span class="plate">${face(this.rival.face)}<span class="who">${E(this.rival.name)}</span></span><span class="sp"></span></div>
      <div class="ohand" aria-label="相手の 手札 ${op.hand.length}枚">${ohand(op.hand.length)}</div>
      <div class="board">
      <div class="half opp ${curMe ? "" : "turn"}">
      <div class="hl">${trashP(op, 1)}${deckP(op)}</div>
      <div class="hc"><div class="bench opp">${bench(op, false)}</div><div class="actrow">${this.slotHTML(op.active, true, false)}</div></div>
      <div class="hr">${prz(op)}</div>
      </div>
      <div class="log"><svg class="emb" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#fff" stroke-width="5"/><circle cx="50" cy="50" r="30" fill="none" stroke="#fff" stroke-width="3"/><path d="M50 26l6.5 14.5 15.5 1.5-11.7 10.4 3.4 15.6L50 60l-13.7 8 3.4-15.6L28 42l15.5-1.5z" fill="#fff"/></svg>${g.stadium ? `<button class="slot has stad" data-st="1" style="padding:0">${pic(g.stadium.card, "c")}</button>` : ""}<span>${E(this.logLine)}</span></div>
      <div class="half me ${curMe ? "turn" : ""}">
      <div class="hl">${prz(me)}</div>
      <div class="hc"><div class="actrow">${this.slotHTML(me.active, true, true)}</div><div class="bench">${bench(me, true)}</div></div>
      <div class="hr">${deckP(me)}${trashP(me, 0)}</div>
      </div>
      </div>
      <div class="tray">
      <div class="bar"><span class="plate"><span class="me">あ</span><span class="who">あなた</span></span><span class="sp"></span>${this.rival.pvp ? '<button class="stbtn" id="bStamp" aria-label="スタンプ">😊</button>' : ""}<span>手札<b>${me.hand.length}</b></span></div>
      <div class="hand">${me.hand.map(c => `<button data-h="${c.uid}" class="${myTurn && can(c) ? "can" : ""}">${pic(c)}</button>`).join("")}</div>
      <div class="ctl"><button id="bLog">ログ</button><button id="bMenu">メニュー</button><button class="${myTurn ? "go" : ""}" id="bEnd" ${myTurn ? "" : "disabled"}>${this.pend ? "やめる" : myTurn ? "番を 終える" : "相手の 番…"}</button></div>
      </div>`;
    bb.querySelector("#bStamp") && (bb.querySelector("#bStamp").onclick = () => this.stampMenu());
    bb.querySelectorAll("[data-h]").forEach(b => { b.onclick = () => { if (this.dragged) { this.dragged = false; return; } this.tapHand(Number(b.dataset.h)); }; this.dragSetup(b); });
    bb.querySelectorAll("[data-u]").forEach(b => b.onclick = () => this.tapSlot(Number(b.dataset.u)));
    bb.querySelector("[data-st]") && (bb.querySelector("[data-st]").onclick = () => this.tapStadium());
    bb.querySelectorAll("[data-tr]").forEach(b => b.onclick = () => b.dataset.tr === "0" ? this.showList("あなたの トラッシュ", me.discard) : this.showList(`${this.rival.name}の トラッシュ`, op.discard));
    bb.querySelector("#bLog").onclick = () => this.sheet(`<h2>ログ</h2><div style="font-size:14px">${g.log.slice(-80).reverse().map(t => `<p style="margin:3px 0">${E(fixLog(t))}</p>`).join("")}</div><div class="btns"><button data-x>とじる</button></div>`);
    bb.querySelector("#bMenu").onclick = () => this.menu();
    bb.querySelector("#bEnd").onclick = () => {
      if (this.pend) { this.pend = null; this.render(); return; }
      if (!this.acts) return;
      const hasAtk = this.acts.some(a => a.t === "attack");
      this.sheet(`<h2>番を 終えますか?</h2>${hasAtk ? '<p class="note">ワザを まだ 使っていません(バトル場の モンスターを タップすると ワザを 選べます)</p>' : ""}<div class="btns"><button class="go" id="y">終える</button><button data-x>もどる</button></div>`, b => b.querySelector("#y").onclick = () => { this.closeSheet(); this.finish({ t: "end" }); });
    };
  }

  // ── シート(下から 出る 画面)──
  sheet(html, mount) {
    let m = root().querySelector(".sh");
    if (!m) { m = document.createElement("div"); m.className = "sh"; root().append(m); }
    m.innerHTML = `<style>.sh{position:absolute;inset:0;z-index:5;background:rgba(0,10,5,.7);display:flex;align-items:flex-end}.sh .in{background:#1683c9;border-radius:18px 18px 0 0;width:100%;max-height:calc(100% - 48px);overflow:auto;overscroll-behavior:contain;padding:14px 14px calc(14px + env(safe-area-inset-bottom))}.sh h2{font-size:18px;margin-bottom:8px}.sh .crow{display:flex;gap:10px;align-items:flex-start}.sh .cimg{width:52%;flex:none;filter:drop-shadow(0 4px 10px #0006)}.sh .ctx{flex:1;min-width:0;font-size:12.5px;line-height:1.4}.sh .ctx h3{font-size:15px;margin:2px 0 4px}.sh .ctx h3 small{font-size:11px}.sh .ctx p{margin:3px 0;font-size:12.5px}.sh .ctx .sub,.sh .ctx .rule{font-size:11.5px}.sh .ctx .ti{width:1.05em;height:1.05em}</style><div class="in ctext">${html}</div>`;
    m.onclick = e => { if (e.target === m) this.closeSheet(); };
    m.querySelectorAll("[data-x]").forEach(x => x.onclick = () => this.closeSheet());
    mount?.(m);
    return m;
  }
  closeSheet() { root().querySelector(".sh")?.remove(); }
  cardRow(c, extra = "") { return `<div class="crow"><div class="cimg">${pic(c)}</div><div class="ctx">${cardHTML(c)}${extra}</div></div>`; }
  showList(title, cards) { this.sheet(`<h2>${E(title)}(${cards.length}枚)</h2><div class="grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${cards.map(c => `<div class="cd">${pic(c)}</div>`).join("") || '<p class="note">なし</p>'}</div><div class="btns"><button data-x>とじる</button></div>`); }
  menu() {
    this.sheet(`<h2>メニュー</h2><p class="note">相手: ${E(this.rival.name)}${this.rival.pvp ? "(プレイヤー)" : `(${LV[this.rival.level ?? 1]})`} ・ ${E(this.g.R.name)}</p><div class="btns">
      <button id="mt">相手の トラッシュを 見る</button><button class="hot" id="mq">こうさんする</button><button data-x>とじる</button></div>`, b => {
      b.querySelector("#mt").onclick = () => this.showList(`${this.rival.name}の トラッシュ`, this.op.discard);
      b.querySelector("#mq").onclick = () => this.sheet(`<h2>こうさんしますか?</h2><div class="btns"><button class="hot" id="y">こうさんする</button><button data-x>もどる</button></div>`, b2 => b2.querySelector("#y").onclick = () => { this.closeSheet(); this.surrender(); });
    });
  }
  surrender() {
    this.quit = true;
    if (this.onQuit) this.onQuit(); else this.g.end(1, "こうさん");
    if (this.actRes) { const r = this.actRes; this.actRes = null; this.acts = null; r({ t: "end" }); }
    if (this.chRes) { const r = this.chRes; this.chRes = null; r([]); }
  }

  // ── 自分の 番: 行動を 選ぶ ──
  askAction(list) {
    if (this.quit) return Promise.resolve({ t: "end" });
    this.acts = list; this.pend = null; this.render();
    return new Promise(res => { this.actRes = res; });
  }
  finish(a) { const r = this.actRes; if (!r) return; this.actRes = null; this.acts = null; this.pend = null; this.render(); r(a); }
  slotByUid(u) { return this.g.findSlot(u); }
  tapHand(uid) {
    const c = this.my.hand.find(x => x.uid === uid); if (!c) return;
    const mine = (this.acts ?? []).filter(a => a.uid !== undefined && this.my.hand.find(h => h.uid === a.uid)?.id === c.id);
    const L = { bench: "ベンチに 出す", item: "使う", supporter: "使う(サポート)", stadium: "場に 出す" };
    const btn = [];
    for (const a of mine) if (L[a.t] && !btn.some(b => b.t === a.t)) btn.push({ t: a.t, label: L[a.t], a });
    const tg = { evolve: "進化させる", attach: "エネルギーを つける", tool: "どうぐを つける" };
    for (const k of Object.keys(tg)) { const xs = mine.filter(a => a.t === k); if (xs.length) btn.push({ t: k, label: `${tg[k]}(相手を 選ぶ)`, xs }); }
    this.sheet(this.cardRow(c) + `<div class="btns">${btn.map((b, i) => `<button class="go" data-i="${i}">${b.label}</button>`).join("")}${!this.acts ? '<p class="note">相手の 番です</p>' : !btn.length ? '<p class="note">今は 使えません</p>' : ""}<button data-x>とじる</button></div>`, m => {
      m.querySelectorAll("[data-i]").forEach(x => x.onclick = () => {
        const b = btn[Number(x.dataset.i)]; this.closeSheet();
        if (b.a) return this.finish(b.a);
        if (b.xs.length === 1) return this.finish(b.xs[0]);
        this.pend = { targets: new Map(b.xs.map(a => [a.to, a])), label: b.label }; this.render(); this.say(`${b.label}: 光っている モンスターを タップ`);
      });
    });
  }
  // ── 長おし(または 上に スライド)で 手札を つかんで、出したい 場所に はなす ──
  handActs(uid) {
    const c = this.my.hand.find(x => x.uid === uid); if (!c || !this.acts) return [];
    return this.acts.filter(a => a.uid !== undefined && this.my.hand.find(h => h.uid === a.uid)?.id === c.id);
  }
  dragSetup(btn) {
    const uid = Number(btn.dataset.h);
    let st = null, timer = null, ghost = null, over = null, hot = [];
    const clear = () => { clearTimeout(timer); timer = null; };
    const targetAt = (x, y) => { const el = document.elementFromPoint(x, y); return el; };
    const begin = e => {
      const acts = this.handActs(uid); if (!acts.length || this.pend) return;
      this.dragged = true; play("flip");
      const r = btn.getBoundingClientRect();
      ghost = document.createElement("div"); ghost.className = "drag"; ghost.innerHTML = btn.innerHTML;
      ghost.style.width = r.width * 1.25 + "px"; root().append(ghost); move(st.x, st.y);
      btn.classList.add("lift");
      // 置ける ところを 光らせる
      const to = new Set(acts.filter(a => a.to !== undefined).map(a => a.to));
      hot = [...root().querySelectorAll("[data-u]")].filter(el => to.has(Number(el.dataset.u)));
      hot.forEach(el => el.classList.add("tgt"));
      if (acts.some(a => a.t === "bench")) root().querySelectorAll(".half.me .bench .slot:not(.has)").forEach(el => { el.classList.add("tgt"); hot.push(el); });
      if (acts.some(a => ["item", "supporter", "stadium"].includes(a.t))) { const h = root().querySelector(".half.me"); h.classList.add("drop"); hot.push(h); }
    };
    const move = (x, y) => { if (!ghost) return; ghost.style.left = x + "px"; ghost.style.top = y + "px"; const el = targetAt(x, y); const t = el?.closest("[data-u], .half.me .bench .slot, .half.me"); if (over !== t) { over?.classList.remove("over"); over = t; over?.classList.add("over"); } };
    const drop = (x, y) => {
      const el = targetAt(x, y); const acts = this.handActs(uid);
      hot.forEach(h => h.classList.remove("tgt", "drop")); over?.classList.remove("over"); ghost?.remove(); ghost = null; btn.classList.remove("lift");
      if (!el || el.closest(".tray") || !acts.length) return;
      const slot = el.closest("[data-u]");
      if (slot) { const a = acts.find(a => a.to === Number(slot.dataset.u)); if (a) return this.finish(a); }
      if (el.closest(".half.me")) {
        const b = acts.find(a => a.t === "bench"); if (b && (el.closest(".bench") || !slot)) return this.finish(b);
        const u = acts.find(a => ["item", "supporter", "stadium"].includes(a.t)); if (u) return this.finish(u);
      }
      if (el.closest(".half, .log")) { const u = acts.find(a => ["item", "supporter", "stadium"].includes(a.t)); if (u) return this.finish(u); }
      this.say("そこには 出せません");
    };
    btn.addEventListener("pointerdown", e => {
      if (e.button > 0) return;
      st = { x: e.clientX, y: e.clientY, id: e.pointerId }; this.dragged = false;
      timer = setTimeout(() => { timer = null; if (st) { try { btn.setPointerCapture(st.id); } catch { } begin(); } }, 260);
    });
    btn.addEventListener("pointermove", e => {
      if (!st) return;
      if (ghost) { e.preventDefault(); return move(e.clientX, e.clientY); }
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (timer && dy < -14 && Math.abs(dy) > Math.abs(dx)) { clear(); try { btn.setPointerCapture(st.id); } catch { } begin(); move(e.clientX, e.clientY); return; }
      if (timer && Math.hypot(dx, dy) > 10) { clear(); st = null; }   // 横に うごかした = 手札の スクロール
    });
    const up = e => { clear(); if (ghost) drop(e.clientX, e.clientY); st = null; };
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointercancel", () => { clear(); if (ghost) { hot.forEach(h => h.classList.remove("tgt", "drop")); over?.classList.remove("over"); ghost.remove(); ghost = null; btn.classList.remove("lift"); } st = null; });
    btn.addEventListener("contextmenu", e => e.preventDefault());
  }
  tapSlot(u) {
    const g = this.g, s = this.slotByUid(u); if (!s) return;
    if (this.pend?.targets?.has(u)) { const a = this.pend.targets.get(u); this.pend = null; return this.finish(a); }
    const c = g.top(s), mine = s.owner === 0, mx = g.maxHp(s);
    const acts = this.acts ?? [];
    const info = `<p class="sub">HP ${Math.max(0, mx - s.dmg)}/${mx}${s.cards.length > 1 ? ` ・ 進化前: ${s.cards.slice(0, -1).map(x => E(x.name)).join("→")}` : ""}${s.tool ? ` ・ どうぐ: ${E(s.tool.name)}` : ""}</p>
      <p class="sub">エネルギー: ${s.energy.length ? s.energy.map(e => E(e.name)).join("、") : "なし"}</p>${Object.keys(s.st).filter(k => STATUS_JP[k]).length ? `<p class="sub">状態: ${Object.keys(s.st).filter(k => STATUS_JP[k]).map(k => STATUS_JP[k]).join("・")}</p>` : ""}`;
    const btn = [];
    if (mine && acts.length) {
      if (s === this.my.active) c.attacks.forEach((at, i) => {
        const ok = acts.find(a => a.t === "attack" && a.i === i);
        btn.push(`<button class="${ok ? "go" : ""}" ${ok ? `data-a="${i}"` : "disabled"} style="text-align:left"><span class="cost">${costHTML(at.cost)}</span> <b>${E(at.name)}</b> ${at.dmg ? E(at.dmg + (at.mod ?? "")) : ""}${ok ? "" : " <small>(使えない)</small>"}</button>`);
      });
      if (acts.some(a => a.t === "ability" && a.from === u)) btn.push(`<button class="go" data-ab="1">特性「${E(c.ability?.name ?? "")}」を 使う</button>`);
      if (s === this.my.active && acts.some(a => a.t === "retreat")) btn.push(`<button data-rt="1">にげる(エネルギー ${c.retreat}個)</button>`);
    }
    this.sheet(this.cardRow(c, info) + `<div class="btns">${btn.join("")}<button data-x>とじる</button></div>`, m => {
      m.querySelectorAll("[data-a]").forEach(x => x.onclick = () => { this.closeSheet(); this.finish({ t: "attack", i: Number(x.dataset.a) }); });
      m.querySelector("[data-ab]") && (m.querySelector("[data-ab]").onclick = () => { this.closeSheet(); this.finish(acts.find(a => a.t === "ability" && a.from === u)); });
      m.querySelector("[data-rt]") && (m.querySelector("[data-rt]").onclick = () => {
        this.closeSheet(); const xs = acts.filter(a => a.t === "retreat");
        if (xs.length === 1) return this.finish(xs[0]);
        this.pend = { targets: new Map(xs.map(a => [a.to, a])), label: "にげる" }; this.render(); this.say("入れ替える ベンチの モンスターを タップ");
      });
    });
  }
  tapStadium() {
    const st = this.g.stadium; if (!st) return;
    const a = (this.acts ?? []).find(x => x.t === "stadiumAct");
    this.sheet(this.cardRow(st.card) + `<div class="btns">${a ? '<button class="go" id="sa">効果を 使う</button>' : ""}<button data-x>とじる</button></div>`, m => m.querySelector("#sa") && (m.querySelector("#sa").onclick = () => { this.closeSheet(); this.finish(a); }));
  }

  // ── 選ぶ(カード・モンスター・はい/いいえ)──
  askChoose(req) {
    if (this.quit) return Promise.resolve([]);
    this.render();
    return new Promise(res => {
      this.chRes = res;
      const done = r => { this.chRes = null; this.closeSheet(); res(r); };
      if (req.kind === "yesno") {
        this.sheet(`<h2>${E(fixLog(req.title))}</h2><div class="btns"><button class="go" id="y">はい</button><button id="n">いいえ</button></div>`, m => { m.querySelector("#y").onclick = () => done([0]); m.querySelector("#n").onclick = () => done([1]); m.onclick = null; });
        return;
      }
      const isS = req.kind === "slots", arr = isS ? req.slots : req.cards;
      const sel = new Set();
      const units = req.units;
      const enough = () => units ? [...sel].reduce((a, i) => a + units[i], 0) >= req.cost : sel.size >= req.min && sel.size <= req.max;
      const lbl = (x, i) => { const c = isS ? this.g.top(x) : x; const extra = isS ? `<span class="n">${Math.max(0, this.g.maxHp(x) - x.dmg)}</span>` : ""; return `<button class="cd" style="padding:0;${sel.has(i) ? "outline:3px solid #ffd23f" : ""}" data-i="${i}">${pic(c)}${extra}${isS ? `<span class="new" style="background:#0009">${x.owner === 0 ? "自分" : "相手"}</span>` : ""}</button>`; };
      const draw = m => {
        const n = units ? [...sel].reduce((a, i) => a + units[i], 0) : sel.size;
        const goal = units ? `${n} / ${req.cost}` : `${n} / ${req.max}`;
        const okLabel = enough() ? `決定 ${goal}` : units ? `あと ${req.cost - n} 選んでね` : `あと ${req.min - n}枚 選んでね`;
        m.querySelector(".in").innerHTML = `<h2>${E(fixLog(req.title))}</h2>${req.shown?.length ? `<p class="note">見た カード: ${req.shown.map(c => E(c.name)).join("、")}</p>` : ""}
          <div class="grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${arr.map(lbl).join("")}</div>
          <div class="btns">${req.max === 1 && req.min === 1 && !units ? "" : `<button class="go" id="ok" ${enough() ? "" : "disabled"}>${okLabel}</button>`}${req.min === 0 ? '<button id="no">選ばない</button>' : ""}<button id="see">盤面を 見る</button></div>`;
        m.querySelectorAll("[data-i]").forEach(x => x.onclick = () => {
          const i = Number(x.dataset.i);
          if (req.max === 1 && req.min === 1 && !units) return done([i]);
          if (sel.has(i)) sel.delete(i); else if (sel.size < req.max) sel.add(i); else if (req.max === 1) { sel.clear(); sel.add(i); }
          draw(m);
        });
        m.querySelector("#ok") && (m.querySelector("#ok").onclick = () => done([...sel]));
        m.querySelector("#no") && (m.querySelector("#no").onclick = () => done([]));
        m.querySelector("#see").onclick = () => { m.style.display = "none"; const back = document.createElement("button"); back.textContent = "選ぶ 画面に もどる"; back.className = "go"; back.style.cssText = "position:absolute;left:12px;right:12px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:6"; back.onclick = () => { back.remove(); m.style.display = "flex"; }; root().append(back); };
      };
      const m = this.sheet("", null); m.onclick = null; draw(m);
    });
  }

  // ── 結果 ──
  result(w) {
    return new Promise(res => {
      const win = w === 0, draw = w === -1;
      // ごほうび: 最後まで 戦えば パック +2、勝てば さらに +2(こうさんは なし)
      const packs = this.quit ? 0 : win ? 4 : 2;
      play(win ? "win" : "lose");
      if (packs) { S.tickets += packs; save(); const el = document.getElementById("tkn"); if (el) el.textContent = S.tickets; }
      this.render();
      this.sheet(`<div style="text-align:center"><h2 style="font-size:30px;color:${win ? "#ffd23f" : "#fff"}">${win ? "勝ち!" : draw ? "引き分け" : "負け…"}</h2><p>${E(this.g.reason)}</p>${win ? `<p class="note">${E(this.rival.name)}に 勝った!${this.rival.pvp ? "" : " メダル +1"}</p>` : ""}${packs ? `<p style="font-size:20px;font-weight:800;color:#ffd23f">パック +${packs}</p>` : `<p class="note">こうさんした ときは パックは もらえません</p>`}<div class="btns"><button class="go" id="ok">もどる</button></div></div>`, m => { m.onclick = null; m.querySelector("#ok").onclick = () => res(); });
    });
  }
}
