// 画面: ホーム・パック・対戦・デッキ・アルバム
import { S, save, loadLocal, connectCloud, freeState, claimFree, addCards, ownedN, ownedMap, saveStatus, FREE_N, FREE_EVERY } from "./store.js?v=1798008993";
import { CARDS, BY_ID, img, pic, BACK, PACK_NAME, PACK_CODES, SET_NAME, RNAME, tier, rollPack, cardHTML, E, RIVALS, face, RENTAL, RECIPES, TYPES, TYPE_JP, KIND_JP, tok, ENERGY, costHTML } from "./cat.js?v=1798008993";
import { checkDeck } from "./engine/deck.js?v=1798008993";
import { buildOwnedDeck, bestTypes } from "./engine/autodeck.js?v=1798008993";
import { startBattle } from "./battle.js?v=1798008993";
import { play, soundOn, setSound, bgm, bgmOn, setBgm } from "./sfx.js?v=1798008993";
import { playFriend } from "./pvp.js?v=1798008993";

const $ = s => document.querySelector(s);
const view = $("#view");
export function toast(t, ms = 1800) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), ms); }
export function modal(html, mount) {
  const m = $("#modal"), b = $("#mbox"); b.innerHTML = html; m.classList.add("on"); b.scrollTop = 0;
  const close = () => m.classList.remove("on");
  m.onclick = e => { if (e.target === m) close(); };
  b.querySelectorAll("[data-close]").forEach(x => x.onclick = close);
  mount?.(b, close);
  return close;
}
export const closeModal = () => $("#modal").classList.remove("on");
export function showCard(c, extra = "") {
  modal(`<div class="row" style="align-items:flex-start;flex-wrap:nowrap;gap:12px"><div class="cd" style="width:52%;flex:none;background:none">${pic(c)}</div>
    <div class="ctext sm" style="flex:1">${cardHTML(c)}<p class="sub">${E(SET_NAME[c.set] ?? c.set)} ${E(c.no)} ${c.r ? E(RNAME[c.r] ?? c.r) : ""}</p></div></div>${extra}
    <div class="btns"><button data-close>とじる</button></div>`);
}

// ── 下の メニュー ──
const ICON = {
  home: '<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z" fill="currentColor"/>',
  pack: '<rect x="5" y="2" width="14" height="20" rx="2" fill="currentColor"/><path d="M5 6h14M5 18h14" stroke="#0b5f9e" stroke-width="2"/>',
  battle: '<path d="M4 4l7 7-2 2-7-7zM20 4l-7 7 2 2 7-7zM8 14l2 2-5 5-2-2zM16 14l-2 2 5 5 2-2z" fill="currentColor"/>',
  deck: '<rect x="3" y="6" width="13" height="16" rx="2" fill="currentColor" opacity=".55"/><rect x="8" y="2" width="13" height="16" rx="2" fill="currentColor"/>',
  album: '<rect x="3" y="3" width="8" height="8" rx="1.5" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="1.5" fill="currentColor"/><rect x="3" y="13" width="8" height="8" rx="1.5" fill="currentColor"/><rect x="13" y="13" width="8" height="8" rx="1.5" fill="currentColor"/>',
};
const TABS = [["home", "ホーム"], ["pack", "パック"], ["battle", "対戦"], ["deck", "デッキ"], ["album", "アルバム"]];
let tab = "home";
function nav() {
  $("#nav").innerHTML = TABS.map(([k, n]) => `<button data-t="${k}" ${k === tab ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24">${ICON[k]}</svg>${n}</button>`).join("");
  $("#nav").querySelectorAll("button").forEach(b => b.onclick = () => go(b.dataset.t));
}
export function go(t) { tab = t; nav(); window.scrollTo(0, 0); ({ home, pack: packs, battle: battleMenu, deck: decks, album }[t])(); }
function tk() { $("#tkn").textContent = S.tickets; }

// ── ホーム ──
const fmt = ms => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}時間${m % 60}分` : `${m}分`; };
function home() {
  const f = freeState();
  const kinds = Object.keys(S.owned).length, total = Object.values(S.owned).reduce((a, b) => a + b, 0);
  const all = CARDS.filter(c => c.kind !== "E").length || 1;
  const badges = RIVALS.filter(r => S.wins[r.name]).length;
  // 自慢の 3枚(持っている 中で レアな もの)。まだ なければ パックの 絵
  const best = Object.keys(S.owned).map(id => BY_ID.get(id)).filter(Boolean).sort((a, b) => tier(b) - tier(a) || (b.hp ?? 0) - (a.hp ?? 0)).slice(0, 3);
  const show = best.length >= 3 ? [best[1], best[0], best[2]].map(c => pic(c)) : ["MS1a", "MS7", "MS3"].map(k => `<img src="img/p/${k}.webp" alt="">`);
  const pct = f.ready ? 100 : Math.max(0, Math.min(100, 100 - f.wait / FREE_EVERY * 100));
  const R = 26, L = 2 * Math.PI * R;
  view.innerHTML = `
  <style>
  .hm-hero{position:relative;margin:-14px -14px 0;padding:18px 14px 26px;overflow:hidden;background:radial-gradient(120% 90% at 50% 0%,#9be2ff 0%,#2fa6e6 55%,transparent 80%)}
  .hm-hero::before{content:"";position:absolute;inset:0;background:repeating-conic-gradient(from 0deg at 50% 62%,rgba(255,255,255,.07) 0 6deg,transparent 6deg 18deg);animation:spin 40s linear infinite;pointer-events:none}
  @keyframes spin{to{transform:rotate(360deg)}}
  .hm-logo{position:relative;text-align:center}
  .hm-logo small{display:block;font-size:12px;letter-spacing:.3em;color:var(--soft)}
  .hm-logo b{display:block;font-size:34px;line-height:1;letter-spacing:.02em;color:#fff;text-shadow:0 3px 0 #0b5f9e,0 0 18px rgba(255,210,63,.55);-webkit-text-stroke:1px #0b5f9e}
  .hm-logo b span{color:var(--acc)}
  .hm-show{position:relative;display:flex;justify-content:center;height:190px;margin-top:14px}
  .hm-show>*{position:absolute;top:0;width:118px;border-radius:9px;box-shadow:0 10px 24px #0009;overflow:hidden}
  .hm-show>*:nth-child(1){transform:translateX(-78px) rotate(-12deg) translateY(16px)}
  .hm-show>*:nth-child(3){transform:translateX(78px) rotate(12deg) translateY(16px)}
  .hm-show>*:nth-child(2){z-index:2;width:128px;animation:float 3.2s ease-in-out infinite}
  .hm-show>*:nth-child(2)::after{content:"";position:absolute;inset:0;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.55) 48%,rgba(160,220,255,.35) 52%,transparent 65%);background-size:250% 100%;animation:sheen 3.5s ease-in-out infinite;mix-blend-mode:screen}
  @keyframes float{50%{transform:translateY(-6px)}}
  @keyframes sheen{0%{background-position:120% 0}60%,100%{background-position:-120% 0}}
  .hm-show img{width:100%}
  .hm-free{display:flex;align-items:center;gap:14px;background:linear-gradient(135deg,#3cb2ef,#1580c8);border:1px solid rgba(255,255,255,.18);border-radius:20px;padding:14px;margin-top:-8px;position:relative;box-shadow:0 8px 24px #0005}
  .hm-ring{flex:none;position:relative;width:64px;height:64px}
  .hm-ring svg{width:64px;height:64px;transform:rotate(-90deg)}
  .hm-ring b{position:absolute;inset:0;display:grid;place-items:center;font-size:22px;color:var(--acc)}
  .hm-free .t{flex:1}
  .hm-free h2{font-size:18px}
  .hm-free p{margin:2px 0 0;font-size:13px;color:var(--soft)}
  .hm-tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
  .hm-tiles button{position:relative;overflow:hidden;min-height:96px;border-radius:18px;padding:12px;text-align:left;display:flex;flex-direction:column;justify-content:flex-end;font-weight:800;font-size:17px;box-shadow:0 6px 16px #0005;text-shadow:0 2px 4px #0008}
  .hm-tiles button small{font-weight:500;font-size:12px;opacity:.9}
  .hm-tiles button svg{position:absolute;right:-6px;top:-6px;width:70px;height:70px;opacity:.28}
  .hm-tiles .t1{background:linear-gradient(135deg,#ffb238,#ff6b2c)}
  .hm-tiles .t2{background:linear-gradient(135deg,#ff5b8a,#c2266b)}
  .hm-tiles .t3{background:linear-gradient(135deg,#29c9a0,#0e7f74)}
  .hm-tiles .t4{background:linear-gradient(135deg,#8f6bff,#4a33c9)}
  .hm-box{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:14px;margin-top:12px}
  .hm-box h3{font-size:15px;display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}
  .hm-box h3 span{font-size:13px;color:var(--soft);font-weight:500}
  .hm-bar{height:10px;border-radius:99px;background:rgba(0,0,0,.3);overflow:hidden}
  .hm-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ffd23f,#ff9f1c)}
  .hm-med{display:flex;align-items:center;gap:10px}
  .hm-med .coin{width:40px;height:40px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6c2,#ffd23f 40%,#c98a00);display:grid;place-items:center;color:#7a4b00;font-weight:800;box-shadow:inset 0 -3px 0 #a06c00,0 3px 6px #0006}
  .hm-med b{font-size:24px;color:var(--acc)}
  .hm-bd{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;justify-items:center}
  .hm-bd .face{width:38px;height:38px}
  .hm-bd .face.off{filter:grayscale(1) brightness(.45);box-shadow:0 0 0 2px rgba(255,255,255,.25)}
  .hm-bd .face.on{box-shadow:0 0 0 2px var(--acc),0 0 10px rgba(255,210,63,.7)}
  </style>
  <section class="hm-hero">
    <div class="hm-logo"><small>モンスター使いの冒険</small><b>モンスター<span>カード</span></b></div>
    <div class="hm-show">${show.join("")}</div>
  </section>
  <div class="hm-free">
    <div class="hm-ring"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="${R}" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="7"/><circle cx="32" cy="32" r="${R}" fill="none" stroke="#ffd23f" stroke-width="7" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - pct / 100)}"/></svg><b>${S.tickets}</b></div>
    <div class="t"><h2>引ける パック</h2><p>${f.ready ? `無料の ${FREE_N}パックが 届いてるよ!` : `つぎの ${FREE_N}パックまで ${fmt(f.wait)}`}</p></div>
    ${f.ready ? `<button class="go" id="claim">受け取る</button>` : `<button class="go" id="toPack2">開ける</button>`}
  </div>
  <div class="hm-tiles">
    <button class="t1" id="toPack"><svg viewBox="0 0 24 24">${ICON.pack}</svg>パックを 開ける<small>のこり ${S.tickets}パック</small></button>
    <button class="t2" id="toBattle"><svg viewBox="0 0 24 24">${ICON.battle}</svg>CPUと 対戦<small>パック +2・勝てば +4</small></button>
    <button class="t3" id="toFriend"><svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="4" fill="currentColor"/><circle cx="17" cy="9" r="3" fill="currentColor"/><path d="M1 21c0-4 3-7 7-7s7 3 7 7zM14 21c0-2 0-4-1-5 4-1 9 1 9 5z" fill="currentColor"/></svg>友達と 対戦<small>合言葉で つながる</small></button>
    <button class="t4" id="toDeck"><svg viewBox="0 0 24 24">${ICON.deck}</svg>デッキを 作る<small>${S.decks.length}個 持っている</small></button>
  </div>
  <div class="hm-box">
    <h3>コレクション <span>${kinds} / ${all}種類 ・ ${total}枚</span></h3>
    <div class="hm-bar"><i style="width:${Math.min(100, kinds / all * 100).toFixed(1)}%"></i></div>
  </div>
  <div class="hm-box hm-med">
    <span class="coin">M</span><div style="flex:1"><b>${S.medals}</b> <span class="note">メダル(10枚で デッキ 1つ)</span></div><button class="go" id="toEx">交換</button>
  </div>
  <div class="hm-box">
    <h3>勝った 相手 <span>${badges} / ${RIVALS.length}</span></h3>
    <div class="hm-bd">${RIVALS.map(r => face(r.face, S.wins[r.name] ? "on" : "off")).join("")}</div>
  </div>
  <p class="note" style="margin-top:14px;text-align:center">${saveStatus() === "cloud" ? "持っている カードは アカウントに 保存されます。" : "持っている カードは この ブラウザに 保存されます。"}</p>`;
  $("#claim") && ($("#claim").onclick = () => { if (claimFree()) { play("coins"); toast(`${FREE_N}パック もらった!`); tk(); home(); } });
  $("#toPack2") && ($("#toPack2").onclick = () => go("pack"));
  $("#toEx").onclick = exchange;
  $("#toPack").onclick = () => go("pack"); $("#toBattle").onclick = () => go("battle"); $("#toDeck").onclick = () => go("deck");
  $("#toFriend").onclick = () => friendMenu();
}

// ── デッキを もらう(スターターの プレゼント・メダル交換)──
function giveDeck(key) {
  const d = RENTAL.find(r => r.key === key); if (!d) return;
  for (const [id, n] of d.cards) { const c = BY_ID.get(id); if (c.kind !== "E") S.owned[id] = (S.owned[id] ?? 0) + n; }
  S.decks.push({ name: d.name.slice(0, 20), reg: d.half ? "half" : "standard", cards: d.cards.map(x => [...x]) });
  S.got[key] = (S.got[key] ?? 0) + 1;
}
function starterGift(after) {
  const ss = RENTAL.filter(r => r.key.startsWith("SD1"));
  modal(`<h2>スターターデッキを 1つ プレゼント!</h2><p class="note">御三家から 1つ 選んでね(1回だけ)。カードは 自分の ものに なり、デッキも できます。</p>
    <div class="btns">${ss.map(r => `<button data-k="${r.key}" style="text-align:left"><b>${E(r.name)}</b></button>`).join("")}</div>`,
    b => { b.closest("#modal").onclick = null; b.querySelectorAll("[data-k]").forEach(x => x.onclick = () => { giveDeck(x.dataset.k); S.starter = true; save(); closeModal(); toast("スターターデッキを もらった!"); after?.(); }); });
}
const EX_COST = 10;
function exchange() {
  const list = RENTAL.filter(r => !r.key.startsWith("SD1"));
  modal(`<h2>メダルで デッキと 交換</h2><p class="note">デッキ 1つ = メダル ${EX_COST}枚(いま ${S.medals}枚)。カードは 自分の ものに なり、デッキも できます。同じ デッキを 何回 交換しても いいです。</p>
    <div class="btns">${list.map(r => `<button data-k="${r.key}" ${S.medals < EX_COST ? "disabled" : ""} style="text-align:left"><b>${E(r.name)}</b><br><span class="note">${r.half ? "VSデッキ 30枚" : "構築済みデッキ 60枚"}${S.got[r.key] ? ` ・ 交換ずみ ${S.got[r.key]}回` : ""}</span></button>`).join("")}<button data-close>とじる</button></div>`,
    b => b.querySelectorAll("[data-k]").forEach(x => x.onclick = () => {
      if (S.medals < EX_COST) return;
      const r = RENTAL.find(q => q.key === x.dataset.k);
      modal(`<h2>「${E(r.name)}」と 交換しますか?</h2><p class="note">メダル ${EX_COST}枚 → のこり ${S.medals - EX_COST}枚</p><div class="btns"><button class="go" id="ok">交換する</button><button data-close>やめる</button></div>`, b2 => b2.querySelector("#ok").onclick = () => { S.medals -= EX_COST; giveDeck(r.key); save(); closeModal(); toast(`${r.name}を もらった!`); go(tab); });
    }));
}

// ── パック ──
function packs() {
  view.innerHTML = `<style>.pk{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.pk button{padding:0;background:none;display:grid;gap:6px;text-align:center}.pk img{width:100%;border-radius:10px;box-shadow:0 8px 20px #0008}</style>
  <h2 class="sec">パックを 選ぶ <small class="note">(のこり ${S.tickets}パック)</small></h2>
  <div class="pk">${PACK_CODES.map(k => `<button data-k="${k}"><img src="img/p/${k}.webp" alt="" loading="lazy"><span>${E(PACK_NAME[k])}</span></button>`).join("")}</div>`;
  view.querySelectorAll("[data-k]").forEach(b => b.onclick = () => packMenu(b.dataset.k));
}
function packMenu(k) {
  if (S.tickets < 1) { const f = freeState(); modal(`<h2>パックが ありません</h2><p>${f.ready ? "無料パックを 受け取れます!" : `つぎの ${FREE_N}パックまで ${fmt(f.wait)}`}</p><div class="btns">${f.ready ? `<button class="go" id="cl">${FREE_N}パック 受け取る</button>` : ""}<button data-close>とじる</button></div>`, b => { b.querySelector("#cl") && (b.querySelector("#cl").onclick = () => { claimFree(); tk(); closeModal(); packMenu(k); }); }); return; }
  const opts = [1, 5, 10, S.tickets].filter((n, i, a) => n <= S.tickets && a.indexOf(n) === i);
  modal(`<h2>${E(PACK_NAME[k])}</h2><p class="note">何パック 開けますか?(のこり ${S.tickets}パック)</p>
    <div class="btns">${opts.map(n => `<button class="${n === 1 ? "go" : ""}" data-n="${n}">${n === S.tickets && n > 10 ? `全部(${n}パック)` : `${n}パック`}</button>`).join("")}<button data-close>やめる</button></div>`,
    b => b.querySelectorAll("[data-n]").forEach(x => x.onclick = () => { closeModal(); openPacks(k, Number(x.dataset.n)); }));
}

// 開封の 演出(1枚ずつ めくる。まとめて 開ける ときは スキップで 一覧へ)
const OPEN_CSS = `<style>
#open{position:fixed;inset:0;z-index:15;background:radial-gradient(circle at 50% 40%,#2d4fd6,#0a1450 70%);overflow:auto}
#open .oc{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px}
#open .pack{width:min(52vw,250px);border-radius:12px;box-shadow:0 14px 40px #000a;transition:transform .45s,opacity .45s}
#open .pack.tear{transform:translateY(-40vh) rotate(-8deg);opacity:0}
#open .stage{position:relative;width:min(64vw,290px);aspect-ratio:256/358}
#open .stage .cd{position:absolute;inset:0;transition:transform .4s,opacity .3s;box-shadow:0 10px 30px #000a;overflow:visible;background:none}
#open .flip{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .45s}
#open .flip img,#open .flip .pic{position:absolute;inset:0;width:100%;height:100%;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:8px}
#open .flip .f{transform:rotateY(180deg)}
#open .cd.up .flip{transform:rotateY(180deg)}
#open .cd.out{transform:translateX(-130%) rotate(-12deg);opacity:0}
#open .t1.up{box-shadow:0 0 0 3px #fff8,0 0 30px #fff8}
#open .t2.up{box-shadow:0 0 0 3px var(--acc),0 0 44px var(--acc)}
#open .t3.up{box-shadow:0 0 0 3px #fff,0 0 50px #ff6bd6,0 0 90px #6bdcff;animation:rb 1.4s linear infinite}
@keyframes rb{to{filter:hue-rotate(360deg)}}
#open .lab{min-height:28px;font-weight:800;font-size:18px;text-align:center}
#open .sum{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;width:100%;max-width:560px}
#open .row{justify-content:center}
</style>`;
async function openPacks(k, n) {
  const all = [];
  for (let i = 0; i < n; i++) { if (S.tickets < 1) break; S.tickets--; const cards = rollPack(k); const news = addCards(cards); S.opened++; all.push({ cards, news }); }
  save(); tk();
  const ov = document.createElement("div"); ov.id = "open"; ov.innerHTML = OPEN_CSS + '<div class="oc"></div>'; document.body.append(ov);
  const oc = ov.querySelector(".oc");
  let skip = false;
  const wait = ms => new Promise(r => setTimeout(r, skip ? 0 : ms));
  const tap = el => new Promise(r => { if (skip) return r(); const f = () => { el.removeEventListener("click", f); r(); }; el.addEventListener("click", f); ov._skip = () => { el.removeEventListener("click", f); r(); }; });
  const doSkip = () => { skip = true; ov._skip?.(); };
  oc.innerHTML = `<div class="lab">${E(PACK_NAME[k])}${all.length > 1 ? ` ×${all.length}` : ""}</div><img class="pack" src="img/p/${k}.webp" alt=""><div class="row"><button class="go" id="ogo">開ける</button><button id="oskip">${all.length > 1 ? "まとめて 見る" : "すぐに 見る"}</button></div>`;
  oc.querySelector("#oskip").onclick = doSkip;
  await tap(oc.querySelector("#ogo")); play("open");
  for (let pi = 0; pi < all.length && !skip; pi++) {
    const { cards, news } = all[pi];
    oc.innerHTML = `<div class="lab">${E(PACK_NAME[k])} ${all.length > 1 ? `${pi + 1}/${all.length}` : ""}</div><img class="pack" src="img/p/${k}.webp" alt="">`;
    await wait(250); if (!skip) play("tear"); oc.querySelector(".pack").classList.add("tear"); await wait(420);
    oc.innerHTML = `<div class="lab"></div><div class="stage">${cards.map((c, i) => `<div class="cd t${tier(c)}" style="z-index:${10 - i}"><div class="flip"><img src="${BACK}" alt="">${pic(c, "f")}</div></div>`).join("")}</div><p class="note">タップで めくる</p><button id="osk">${all.length > 1 ? "まとめて 見る" : "スキップ"}</button>`;
    const lab = oc.querySelector(".lab"), st = oc.querySelector(".stage"), els = [...st.children];
    oc.querySelector("#osk").onclick = doSkip;
    for (let i = 0; i < els.length && !skip; i++) {
      const c = cards[i], el = els[i];
      await tap(st); if (skip) break;
      if (tier(c) >= 2) { lab.textContent = "…!?"; play("tension"); await wait(550); }
      play("flip"); el.classList.add("up"); setTimeout(() => play("r" + tier(c)), 220);
      lab.innerHTML = `${E(c.name)} ${c.r ? `<span style="color:var(--acc)">${E(c.r)}</span>` : ""}${news.includes(c.id) ? ' <span style="background:var(--hot);border-radius:6px;padding:0 6px;font-size:13px">NEW</span>' : ""}`;
      await wait(tier(c) >= 2 ? 800 : 300);
      if (i < els.length - 1) { await tap(st); if (skip) break; play("slide"); el.classList.add("out"); lab.textContent = ""; await wait(180); }
    }
    if (!skip && pi < all.length - 1) await tap(st);
  }
  const allNew = new Set(all.flatMap(x => x.news));
  { const top = Math.max(0, ...all.flatMap(x => x.cards).map(tier)); play(skip && top >= 2 ? "r" + top : "done"); }
  const sorted = all.flatMap(x => x.cards).sort((a, b) => tier(b) - tier(a));
  oc.innerHTML = `<div class="lab">${all.length}パック 開けた!${allNew.size ? ` NEW ${allNew.size}種類` : ""}</div>
    <div class="sum">${sorted.map(c => `<button class="cd" style="padding:0" data-id="${E(c.id)}">${pic(c)}${allNew.has(c.id) ? '<span class="new">NEW</span>' : ""}${c.r && !["C", "U", "R"].includes(c.r) ? `<span class="n">${E(c.r)}</span>` : ""}</button>`).join("")}</div>
    <div class="row">${S.tickets ? `<button class="go" id="oag">もう1パック</button>` : ""}<button id="ocl">とじる</button></div>`;
  oc.querySelectorAll("[data-id]").forEach(x => x.onclick = () => showCard(BY_ID.get(x.dataset.id)));
  oc.querySelector("#ocl").onclick = () => { ov.remove(); go(tab); };
  oc.querySelector("#oag") && (oc.querySelector("#oag").onclick = () => { ov.remove(); openPacks(k, 1); });
}

// ── アルバム ──
const SETS = ["SD1", ...PACK_CODES, "SD2", "SD3", "VS1", "VS2", "PR"];
let albSet = "MS1a";
function album() {
  const inSet = CARDS.filter(c => c.set === albSet && c.kind !== "E");
  const have = inSet.filter(c => ownedN(c.id)).length;
  view.innerHTML = `<h2 class="sec">アルバム</h2>
  <div class="row" id="albSets" style="overflow-x:auto;flex-wrap:nowrap;padding-bottom:6px;scrollbar-width:none">${SETS.map(k => `<button class="chip" data-s="${k}" aria-pressed="${k === albSet}">${E(SET_NAME[k] ?? k)}</button>`).join("")}</div>
  <p class="note">${have} / ${inSet.length}種類 持っている</p>
  <div class="grid">${inSet.map(c => { const n = ownedN(c.id); return `<button class="cd ${n ? "" : "no"}" style="padding:0" data-id="${E(c.id)}">${pic(c)}${n ? `<span class="n">×${n}</span>` : ""}</button>`; }).join("")}</div>`;
  view.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { const x = $("#albSets").scrollLeft; albSet = b.dataset.s; album(); $("#albSets").scrollLeft = x; });
  view.querySelectorAll("[data-id]").forEach(b => b.onclick = () => { const c = BY_ID.get(b.dataset.id); showCard(c, `<p class="note">持っている: ${ownedN(c.id)}枚</p>`); });
}

// ── デッキ ──
const REG_N = { standard: 60, half: 30 };
const REG_NAME = { standard: "大会ルール 60枚", half: "ハーフデッキ 30枚" };
export const deckTotal = d => d.cards.reduce((a, [, n]) => a + n, 0);
// 持っていない 枚数(デッキは 持っている カードを 共有して 使う)
function lacking(d) { const out = []; for (const [id, n] of d.cards) { const c = BY_ID.get(id); if (c.kind !== "E" && ownedN(id) < n) out.push(`${c.name} ${ownedN(id)}/${n}`); } return out; }
export function deckErrors(d) { return [...checkDeck(d.cards, BY_ID, d.reg), ...lacking(d).map(x => `持っていない: ${x}`)]; }
function decks() {
  view.innerHTML = `<h2 class="sec">デッキ</h2>
  <p class="note">足りない 分は 対戦の ときに 基本エネルギーが 自動で 入ります。同じ カードを いくつの デッキに 入れても かまいません。</p>
  <div class="btns">${S.decks.map((d, i) => { const er = deckErrors(d); return `<button style="text-align:left;display:flex;gap:10px;align-items:center" data-i="${i}"><span style="flex:1"><b>${E(d.name)}</b><br><span class="note">${REG_NAME[d.reg]} ・ ${deckTotal(d)}枚 ${er.length ? "・ ⚠ 直す ところ あり" : ""}</span></span>›</button>`; }).join("")}
  <button class="go" id="nd">新しい デッキ</button></div>`;
  view.querySelectorAll("[data-i]").forEach(b => b.onclick = () => editDeck(Number(b.dataset.i)));
  $("#nd").onclick = newDeck;
}
function newDeck() {
  modal(`<h2>新しい デッキ</h2><div class="btns">
    <button class="go" data-m="auto">おすすめで 自動で 組む</button><button data-m="recipe">環境デッキの レシピで 組む</button><button data-m="empty">空の デッキから 組む</button><button data-close>やめる</button></div>`,
    b => b.querySelectorAll("[data-m]").forEach(x => x.onclick = () => pickReg(x.dataset.m)));
}
function pickReg(m) {
  modal(`<h2>ルール</h2><div class="btns"><button class="go" data-r="standard">大会ルール(60枚・サイド6枚)</button><button data-r="half">ハーフデッキ(30枚・サイド3枚)</button><button data-close>やめる</button></div>`,
    b => b.querySelectorAll("[data-r]").forEach(x => x.onclick = () => { const reg = x.dataset.r; if (m === "auto") autoPick(reg); else if (m === "recipe") recipePick(reg); else { S.decks.push({ name: `デッキ${S.decks.length + 1}`, reg, cards: [] }); save(); closeModal(); editDeck(S.decks.length - 1); } }));
}
function autoPick(reg) {
  const own = ownedMap(), types = bestTypes(own, BY_ID);
  if (!types.length) { modal(`<h2>まだ モンスターが いません</h2><p>パックを 開けて カードを 集めよう!</p><div class="btns"><button data-close>とじる</button></div>`); return; }
  modal(`<h2>どの タイプで 組む?</h2><div class="btns">${types.slice(0, 9).map(t => `<button data-t="${t}" style="display:flex;gap:8px;align-items:center;justify-content:center"><img class="ti" src="${tok(t)}" alt="">${E(TYPE_JP[t])}タイプ</button>`).join("")}<button data-close>やめる</button></div>`,
    b => b.querySelectorAll("[data-t]").forEach(x => x.onclick = () => {
      const r = buildOwnedDeck(own, BY_ID, { reg, type: x.dataset.t });
      if (!r.list.length) { toast(r.err ?? "組めませんでした"); return; }
      S.decks.push({ name: `${TYPE_JP[x.dataset.t]}の デッキ`, reg, cards: r.list }); save(); closeModal(); editDeck(S.decks.length - 1);
    }));
}
function recipePick(reg) {
  const byName = new Map(); for (const [id, n] of Object.entries(S.owned)) { const c = BY_ID.get(id); if (c) byName.set(c.name, (byName.get(c.name) ?? 0) + n); }
  const R = Object.entries(RECIPES).map(([k, r]) => { let have = 0, need = 0; for (const [id, n] of r.cards) { need += n; have += Math.min(n, byName.get(BY_ID.get(id).name) ?? 0); } return { k, r, have, need }; }).sort((a, b) => b.have / b.need - a.have / a.need);
  modal(`<h2>環境デッキの レシピ</h2><p class="note">本家で 流行った デッキの 形を まねた レシピです。持っている カードで 組みます。</p><div class="btns">${R.map((x, i) => `<button data-i="${i}" style="text-align:left"><b>${E(x.r.name)}</b><br><span class="note">${E(PACK_NAME[x.r.pack] ?? x.r.pack)} ・ ${x.have}/${x.need}枚 持っている</span></button>`).join("")}<button data-close>やめる</button></div>`,
    b => b.querySelectorAll("[data-i]").forEach(x => x.onclick = () => {
      const { r } = R[Number(x.dataset.i)]; const cards = [];
      for (const [id, n] of r.cards) {      // 同じ 名前の 別の 番号でも よい
        let left = n; const nm = BY_ID.get(id).name;
        for (const [oid, m] of Object.entries(S.owned)) { if (left <= 0) break; if (BY_ID.get(oid)?.name !== nm) continue; const k = Math.min(m, left); cards.push([oid, k]); left -= k; }
      }
      let list = cards;
      if (reg === "half") { list = []; let t = 0; for (const [id, n] of cards) { const k = Math.max(1, Math.ceil(n / 2)); if (t + k > 30) break; list.push([id, k]); t += k; } }
      S.decks.push({ name: r.name.slice(0, 20), reg, cards: list }); save(); closeModal(); editDeck(S.decks.length - 1);
    }));
}
let edF = "M";
function editDeck(i) {
  const d = S.decks[i]; if (!d) return decks();
  const inDeck = id => d.cards.find(x => x[0] === id)?.[1] ?? 0;
  const er = deckErrors(d);
  const list = [...d.cards].map(([id, n]) => [BY_ID.get(id), n]).sort((a, b) => "MISTDXE".indexOf(a[0].kind) - "MISTDXE".indexOf(b[0].kind) || a[0].name.localeCompare(b[0].name, "ja"));
  const pool = edF === "E" ? ENERGY : CARDS.filter(c => ownedN(c.id) && (edF === "M" ? c.kind === "M" : edF === "T" ? ["I", "S", "T", "D"].includes(c.kind) : c.kind === "X"));
  view.innerHTML = `<div class="row" style="margin:6px 0"><button id="back">‹ もどる</button><h2 style="flex:1;font-size:19px">${E(d.name)}</h2><button id="ren">名前</button></div>
  <p class="note">${REG_NAME[d.reg]} ・ <b style="color:var(--acc)">${deckTotal(d)}</b>/${REG_N[d.reg]}枚(足りない 分は 基本エネルギー)</p>
  ${er.length ? `<div class="panel" style="background:#ff5b4f33">${er.map(e => `<p style="margin:2px 0;font-size:14px">⚠ ${E(e)}</p>`).join("")}</div>` : `<p style="color:var(--acc);font-weight:800">このデッキで 対戦できます!</p>`}
  <h3 class="sec" style="font-size:17px">中身(タップで 1枚 ぬく)</h3>
  <div class="grid">${list.map(([c, n]) => `<button class="cd" style="padding:0" data-rm="${E(c.id)}">${pic(c)}<span class="n">×${n}</span></button>`).join("") || '<p class="note">まだ 何も 入っていません</p>'}</div>
  <h3 class="sec" style="font-size:17px">カードを 入れる(タップで 1枚 たす・長く おすと くわしく)</h3>
  <div class="row">${[["M", "モンスター"], ["T", "トレーナーズ"], ["X", "特殊エネルギー"], ["E", "基本エネルギー"]].map(([k, n]) => `<button class="chip" data-f="${k}" aria-pressed="${k === edF}">${n}</button>`).join("")}</div>
  <div class="grid" style="margin-top:8px">${pool.map(c => { const hv = c.kind === "E" ? "∞" : ownedN(c.id), k = inDeck(c.id); return `<button class="cd" style="padding:0" data-add="${E(c.id)}">${pic(c)}<span class="n">${k}/${hv}</span></button>`; }).join("") || '<p class="note">持っていません</p>'}</div>
  <div class="btns" style="margin-top:18px"><button class="hot" id="del">この デッキを 消す</button></div>`;
  $("#back").onclick = decks;
  $("#ren").onclick = () => modal(`<h2>デッキの 名前</h2><input id="dn" maxlength="20" value="${E(d.name)}" style="width:100%;font:inherit;font-size:16px;padding:10px;border-radius:12px;border:0"><div class="btns"><button class="go" id="ok">きめる</button><button data-close>やめる</button></div>`, b => b.querySelector("#ok").onclick = () => { const v = b.querySelector("#dn").value.trim(); if (v) { d.name = v.slice(0, 20); save(); } closeModal(); editDeck(i); });
  $("#del").onclick = () => modal(`<h2>「${E(d.name)}」を 消しますか?</h2><p class="note">カードは なくなりません。</p><div class="btns"><button class="hot" id="ok">消す</button><button data-close>やめる</button></div>`, b => b.querySelector("#ok").onclick = () => { S.decks.splice(i, 1); save(); closeModal(); decks(); });
  view.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { edF = b.dataset.f; editDeck(i); });
  const y = () => window.scrollY;
  view.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { const e = d.cards.find(x => x[0] === b.dataset.rm); if (!e) return; e[1]--; if (e[1] <= 0) d.cards.splice(d.cards.indexOf(e), 1); save(); const sy = y(); editDeck(i); window.scrollTo(0, sy); });
  view.querySelectorAll("[data-add]").forEach(b => {
    let t = 0, long = false;
    b.onpointerdown = () => { long = false; t = setTimeout(() => { long = true; showCard(BY_ID.get(b.dataset.add)); }, 500); };
    b.onpointerup = b.onpointerleave = () => clearTimeout(t);
    b.oncontextmenu = e => e.preventDefault();
    b.onclick = () => {
      if (long) return;
      const c = BY_ID.get(b.dataset.add), k = inDeck(c.id);
      if (c.kind !== "E" && k >= ownedN(c.id)) { toast("これ以上 持っていません"); return; }
      if (deckTotal(d) >= REG_N[d.reg]) { toast(`${REG_N[d.reg]}枚で いっぱいです`); return; }
      const sameName = d.cards.filter(([id]) => BY_ID.get(id).name === c.name).reduce((a, [, n]) => a + n, 0);
      if (c.kind !== "E" && sameName >= 4) { toast("同じ 名前の カードは 4枚までです"); return; }
      const e = d.cards.find(x => x[0] === c.id); if (e) e[1]++; else d.cards.push([c.id, 1]);
      save(); const sy = y(); editDeck(i); window.scrollTo(0, sy);
    };
  });
}

// ── 対戦の 準備 ──
function battleMenu() {
  const lv = ["やさしい", "ふつう", "つよい"];
  view.innerHTML = `<style>
  .bm-fr{position:relative;overflow:hidden;border-radius:20px;padding:16px;background:linear-gradient(135deg,#29c9a0,#0e7f74);box-shadow:0 8px 20px #0005}
  .bm-fr h2{font-size:20px}.bm-fr p{margin:4px 0 10px;font-size:13px;opacity:.9}
  .bm-list{display:grid;gap:8px}
  .bm-list button{display:flex;align-items:center;gap:12px;text-align:left;padding:10px 12px;border-radius:16px;background:linear-gradient(90deg,rgba(255,255,255,.13),rgba(255,255,255,.05));border:1px solid rgba(255,255,255,.1)}
  .bm-list button .face{width:52px;height:52px}
  .bm-list .nm{font-weight:800;display:block}
  .bm-list .ln{font-size:12px;color:var(--soft);display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bm-list .st{font-size:12px;color:#ffe680;letter-spacing:.05em;text-shadow:0 1px 2px rgba(0,50,100,.6)}
  .bm-list .won{margin-left:auto;flex:none;font-size:12px;font-weight:800;color:#1b1b1b;background:var(--acc);border-radius:99px;padding:2px 8px}
  .bm-list .lv2{background:linear-gradient(90deg,rgba(255,91,79,.28),rgba(255,255,255,.05))}
  .bm-list .champ{background:linear-gradient(90deg,rgba(255,210,63,.4),rgba(160,90,255,.25));border-color:rgba(255,210,63,.6)}
  </style>
  <div class="bm-fr"><h2>友達と 対戦(オンライン)</h2><p>2人で 同じ 合言葉を 入れると 対戦が 始まります。</p><button class="go" id="fr" style="width:100%">友達と 対戦する</button></div>
  <h2 class="sec">CPUと 対戦</h2>
  <div class="bm-list">${RIVALS.map((r, i) => `<button data-i="${i}" class="${r.champion ? "champ" : r.level === 2 ? "lv2" : ""}">${face(r.face)}<span style="flex:1;min-width:0"><span class="nm">${E(r.name)}</span><span class="st">${"★".repeat(r.level + 1)}<span style="opacity:.3">${"★".repeat(2 - r.level)}</span> ${lv[r.level]}</span><span class="ln">${E(r.line)}</span></span>${S.wins[r.name] ? '<span class="won">勝った</span>' : ""}</button>`).join("")}</div>
`;
  $("#fr").onclick = friendMenu;
  view.querySelectorAll("[data-i]").forEach(b => b.onclick = () => pickDeck(RIVALS[Number(b.dataset.i)]));
}
function pickDeck(rival) {
  const mine = S.decks.map((d, i) => ({ d, i, er: deckErrors(d) }));
  modal(`<h2>使う デッキ</h2>
    <div class="btns">${mine.map(x => `<button data-my="${x.i}" ${x.er.length ? "disabled" : ""} style="text-align:left"><b>${E(x.d.name)}</b><br><span class="note">${REG_NAME[x.d.reg]}${x.er.length ? " ・ 直す ところ あり" : ""}</span></button>`).join("") || '<p class="note">自分の デッキが まだ ありません</p>'}</div>
    <h3 class="sec" style="font-size:16px">借りる デッキ(構築済み・VS)</h3>
    <div class="btns">${RENTAL.map((r, i) => `<button data-rt="${i}" style="text-align:left"><b>${E(r.name)}</b><br><span class="note">${r.half ? "ハーフデッキ 30枚" : "大会ルール 60枚"}</span></button>`).join("")}<button data-close>やめる</button></div>`,
    b => {
      b.querySelectorAll("[data-my]").forEach(x => x.onclick = () => { const d = S.decks[Number(x.dataset.my)]; closeModal(); begin(rival, d.cards, d.reg); });
      b.querySelectorAll("[data-rt]").forEach(x => x.onclick = () => { const r = RENTAL[Number(x.dataset.rt)]; closeModal(); begin(rival, r.cards, r.half ? "half" : "standard"); });
    });
}
// ── 友達と 対戦 ──
function deckChoices() {
  const mine = S.decks.map((d, i) => ({ d, i, er: deckErrors(d) }));
  return `${mine.map(x => `<button data-my="${x.i}" ${x.er.length ? "disabled" : ""} style="text-align:left"><b>${E(x.d.name)}</b><br><span class="note">${REG_NAME[x.d.reg]}${x.er.length ? " ・ 直す ところ あり" : ""}</span></button>`).join("")}
    <h3 class="sec" style="font-size:16px">借りる デッキ</h3>${RENTAL.map((r, i) => `<button data-rt="${i}" style="text-align:left"><b>${E(r.name)}</b><br><span class="note">${r.half ? "ハーフデッキ 30枚" : "大会ルール 60枚"}</span></button>`).join("")}`;
}
async function friendMenu() {
  modal(`<h2>友達と 対戦</h2>
    <label class="note" for="nk">あなたの 名前(相手に 見えます)</label><input id="nk" maxlength="12" value="${E(S.nick ?? "")}" style="width:100%;font:inherit;font-size:16px;padding:10px;border-radius:12px;border:0;margin:4px 0 10px">
    <label class="note" for="cd">合言葉(英数字 3〜20文字・2人で 同じに する)</label><input id="cd" maxlength="20" autocapitalize="off" autocomplete="off" value="${E(S.room ?? "")}" style="width:100%;font:inherit;font-size:16px;padding:10px;border-radius:12px;border:0;margin:4px 0 6px">
    <p class="note">ルールは 先に 部屋を 作った ほうではなく、2人の うち 決まった ほう(どちらか)の デッキの ルールに なります。同じ ルールの デッキを 選ぶと 確実です。</p>
    <h3 class="sec" style="font-size:16px">使う デッキ</h3><div class="btns">${deckChoices()}<button data-close>やめる</button></div>`, b => {
    const pick = (cards, reg) => {
      const nick = b.querySelector("#nk").value.trim() || "プレイヤー";
      const code = b.querySelector("#cd").value.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "");
      if (code.length < 3) { toast("合言葉は 英数字 3文字 以上に してね"); return; }
      S.nick = nick; S.room = code; save(); closeModal(); friendBegin(code, nick, cards, reg);
    };
    b.querySelectorAll("[data-my]").forEach(x => x.onclick = () => { const d = S.decks[Number(x.dataset.my)]; pick(d.cards, d.reg); });
    b.querySelectorAll("[data-rt]").forEach(x => x.onclick = () => { const r = RENTAL[Number(x.dataset.rt)]; pick(r.cards, r.half ? "half" : "standard"); });
  });
}
async function friendBegin(code, nick, cards, reg) {
  let ab = false;
  modal(`<h2>合言葉「${E(code)}」</h2><p id="fs">部屋に 入っています…</p><div class="btns"><button id="fc">やめる</button></div>`, b => { b.closest("#modal").onclick = null; b.querySelector("#fc").onclick = () => { ab = true; closeModal(); }; });
  const st = t => { const el = document.getElementById("fs"); if (el) el.textContent = t; };
  try {
    const w = await playFriend({ code, nick, cards, reg, onStatus: t => { st(t); if (/準備中/.test(t)) setTimeout(closeModal, 600); }, aborted: () => ab });
    closeModal();
    if (w === -2 && !ab) toast("対戦が 始まりませんでした");
    if (w === 0) { S.pvpWins = (S.pvpWins ?? 0) + 1; save(); }
    tk();
  } catch (e) { console.warn(e); modal(`<h2>つながりませんでした</h2><p>${E(e?.message ?? String(e))}</p><p class="note">もう一度 ためすか、別の 合言葉に してね。</p><div class="btns"><button data-close>とじる</button></div>`); }
  go("battle");
}
async function begin(rival, cards, reg) {
  const res = await startBattle({ rival, myCards: cards, reg });
  if (res === 0) { S.wins[rival.name] = (S.wins[rival.name] ?? 0) + 1; S.medals = (S.medals ?? 0) + 1; save(); toast("勝った! メダル +1"); }
  tk();
  go("battle");
}

// ── はじまり ──
loadLocal();
nav(); tk();
{ const sb = document.createElement("button"); sb.id = "snd"; sb.setAttribute("aria-label", "音"); const draw = () => { sb.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${soundOn ? '<path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>' : '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'}</svg>`; sb.setAttribute("aria-pressed", soundOn ? "true" : "false"); };
  draw(); sb.onclick = () => { setSound(!soundOn); draw(); toast(soundOn ? "効果音 オン" : "効果音 オフ"); }; $("#top").insertBefore(sb, $("#tk"));
  const mb = document.createElement("button"); mb.id = "mus"; mb.setAttribute("aria-label", "BGM"); const drawM = () => { mb.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20"><path d="M9 17V5l11-2v12" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="6.5" cy="17.5" r="2.8" fill="currentColor"/><circle cx="17.5" cy="15.5" r="2.8" fill="currentColor"/>${bgmOn ? "" : '<path d="M3 3l18 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'}</svg>`; mb.setAttribute("aria-pressed", bgmOn ? "true" : "false"); };
  drawM(); mb.onclick = () => { setBgm(!bgmOn); drawM(); toast(bgmOn ? "BGM オン" : "BGM オフ"); }; $("#top").insertBefore(mb, sb); }
bgm("menu");
document.addEventListener("click", e => { if (e.target.closest("button") && !e.target.closest("#snd") && !e.target.closest("#mus")) play("tap"); }, true);
const welcome = () => modal(`<h2>ようこそ!</h2><p>はじめての プレゼントで <b style="color:var(--acc)">好きな パックを 50パック</b> 引けます。<br>そのあとは 2時間ごとに 5パック 引けます。対戦すると パック +2(勝てば +4)。CPUに 勝つと メダルも もらえて、デッキと 交換できます。</p><div class="btns"><button class="go" id="w">パックを 開ける</button></div>`, b => b.querySelector("#w").onclick = () => { closeModal(); go("pack"); });
if (S.first) { save(); setTimeout(() => starterGift(welcome), 300); }
else if (!S.starter) setTimeout(() => starterGift(() => go(tab)), 300);
go("home");
setInterval(() => { if (tab === "home" && !$("#open") && $("#battle").hidden) home(); }, 60000);
connectCloud(() => { tk(); if (tab !== "battle" || $("#battle").hidden) go(tab); });
