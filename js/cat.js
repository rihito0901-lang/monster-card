// カードの 一覧・パックの 中身・対戦相手(マイクラ版と 同じ データ)
import { CARDS, DECKS, PACKS, RECIPES } from "./data/cards.js?v=1797993906";
import { setCatalog } from "./engine/game.js?v=1797993906";
import { fillEnergy, buildDeck } from "./engine/deck.js?v=1797993906";
import { TYPES, TYPE_JP, KIND_JP } from "./engine/util.js?v=1797993906";
export { CARDS, DECKS, PACKS, RECIPES, TYPES, TYPE_JP, KIND_JP };

setCatalog(CARDS);
export const BY_ID = new Map(CARDS.map(c => [c.id, c]));
export const img = c => `img/s/${Math.floor(c.tex / 16)}.webp`;
// カードの 絵(16枚ずつ まとめた 画像から 切り出して 見せる)
export const pic = (c, cls = "") => { const i = c.tex % 16; return `<i class="pic ${cls}" role="img" aria-label="${esc(c.name)}" style="background-image:url(img/s/${Math.floor(c.tex / 16)}.webp);background-position:${(i % 4) * 100 / 3}% ${Math.floor(i / 4) * 100 / 3}%"></i>`; };
export const BACK = "img/back.webp";
export const tok = t => `img/t${TYPES.indexOf(t) < 0 ? 9 : TYPES.indexOf(t)}.png`;
export const ENERGY = CARDS.filter(c => c.kind === "E");

export const PACK_NAME = { MS1a: "スターウィング", MS1b: "ミルキーハープ", MS2: "ポーラーナイト", MS3: "スプリングフレア", MS4: "フロストエッジ", MS5: "エイトピークス", MS6: "ガイディングライト", MS7: "サンダーアウェイク" };
export const PACK_CODES = Object.keys(PACK_NAME);
export const SET_NAME = { ...PACK_NAME, SD1: "スターターセット", SD2: "構築済みデッキ 第2弾", SD3: "構築済みデッキ 第3弾", VS1: "赤VS青", VS2: "迅雷対灼熱", PR: "プロモ" };
export const RNAME = { C: "コモン", U: "アンコモン", R: "レア", RR: "ダブルレア", AR: "アートレア", SR: "スーパーレア", SAR: "スペシャルアートレア", UR: "ウルトラレア", MUR: "覚星ウルトラレア", ACE: "ACE SPEC", PR: "プロモ" };
// レアの 見せ方: 0 ふつう / 1 RR / 2 金(AR・SR・ACE) / 3 虹(SAR・UR・MUR)
export const tier = c => ({ RR: 1, AR: 2, SR: 2, ACE: 2, SAR: 3, UR: 3, MUR: 3 })[c.r] ?? 0;

const RARE = [["MUR", 0.000333], ["UR", 0.000667], ["SAR", 0.00556], ["SR", 0.0333], ["AR", 0.1], ["RR", 0.1333]];   // のこりは R
export function rollPack(code, rng = Math.random) {
  const pool = PACKS[code].map(id => BY_ID.get(id));
  const of = r => pool.filter(c => c.r === r);
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const out = [];
  for (let i = 0; i < 3; i++) out.push(pick(of("C")));
  const ace = of("ACE");
  out.push(ace.length && rng() < 0.1 ? pick(ace) : pick(of("U")));
  let x = rng(), r = "R";
  for (const [k, p] of RARE) { if (x < p) { r = k; break; } x -= p; }
  out.push(pick(of(r)) ?? pick(of("R")));
  return out;
}

// 効果の 文(HTML。カードの 文は こちらで 書いた もの なので そのまま 入れる)
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]);
export const E = esc;
const ic = t => `<img class="ti" src="${tok(t)}" alt="${esc(TYPE_JP[t] ?? t)}">`;
const fx = s => esc(s).replace(/\{(\w+)\}/g, (_, t) => ic(t));
export const costHTML = cost => cost.map(ic).join("");
export function cardHTML(c) {
  if (c.kind === "M") {
    const L = [`<h3>${esc(c.name)} <small>${esc(c.stage)} ・ ${ic(c.type)} HP ${c.hp}</small></h3>`];
    if (c.from_) L.push(`<p class="sub">${esc(c.from_)}から 進化</p>`);
    if (c.ability) L.push(`<p><b class="ab">特性 ${esc(c.ability.name)}</b><br>${fx(c.ability.text)}</p>`);
    for (const a of c.attacks) L.push(`<p><span class="cost">${costHTML(a.cost)}</span> <b>${esc(a.name)}</b> <b class="dm">${a.dmg ? esc(a.dmg + (a.mod ?? "")) : ""}</b>${a.text ? `<br>${fx(a.text)}` : ""}</p>`);
    L.push(`<p class="sub">弱点 ${c.weak ? ic(c.weak) + "×2" : "なし"} ・ 抵抗力 ${c.resist ? ic(c.resist) + "-30" : "なし"} ・ にげる ${c.retreat}</p>`);
    if (c.mega) L.push(`<p class="rule">覚星exが きぜつしたとき、相手は サイドを 3枚 とる。</p>`);
    else if (c.ex) L.push(`<p class="rule">exが きぜつしたとき、相手は サイドを 2枚 とる。</p>`);
    return L.join("");
  }
  return `<h3>${esc(c.name)} <small>${esc(KIND_JP[c.kind])}${c.ace ? " ・ ACE SPEC" : ""}</small></h3><p>${fx(c.text)}</p>`;
}

// ── 対戦相手(マイクラ版の カード会館と 同じ)──
export const RIVALS = [
  { name: "クヌギ博士", types: ["grass"], seed: 81, level: 0, line: "ほっほっ、まずは 楽しく 遊ぼうかの。" },
  { name: "ライバル カイト", deck: "SD1_1", level: 1, line: "カード勝負だ! 今日こそ 負けないぞ!" },
  { name: "ジムリーダー ゴウエン", deck: "SD1_0", level: 1, line: "炎の デッキで 燃えつくして やる!" },
  { name: "ジムリーダー サツキ", deck: "SD1_2", level: 1, line: "草花の 力、見せて あげる。" },
  { name: "ジムリーダー トドロキ", deck: "SD2_1", level: 1, line: "しびれる 勝負を しようぜ!" },
  { name: "ジムリーダー ナギサ", recipe: "MS3_エネルギー大量型", level: 1, line: "波に のって 勝つよ!" },
  { name: "ジムリーダー ツムジ", recipe: "MS2_ベンチ型", level: 1, line: "風の ように 軽やかに いくよ!" },
  { name: "ジムリーダー タガネ", deck: "SD2_2", level: 2, line: "鍛えぬいた 拳の デッキだ。" },
  { name: "ジムリーダー ホオズキ", recipe: "MS6_ばらまき型", level: 2, line: "ふふ… 魂の 声が 聞こえる?" },
  { name: "ジムリーダー ミゾレ", recipe: "MS4_手札エネルギー型", level: 2, line: "冷たく 静かに 決めるわ。" },
  { name: "クロヤミ団幹部 クチナワ", deck: "SD2_0", level: 2, line: "フフ… 毒が まわるまで 待てるかな?" },
  { name: "ボス ヨイヤミ", recipe: "MS5_手札エネルギー型", level: 2, line: "このデッキに 勝てる者は いない。" },
  { name: "チャンピオン アマネ", recipe: "MS7_ばらまき型", level: 2, champion: true, line: "バッジを 集めた 君の 全力、受け止めて あげる!" },
];
for (const r of RIVALS) r.face = CARDS.find(c => c.name === r.name && c.kind === "T") ?? CARDS.find(c => c.name === r.name);
// 顔アイコン(カードの 絵の 上の ほうを 丸く 切りぬく)
export const face = (c, cls = "") => c ? `<span class="face ${cls}">${pic(c)}</span>` : `<span class="face ${cls}"></span>`;
const POOL = PACK_CODES.flatMap(k => PACKS[k]).map(id => BY_ID.get(id)).filter(c => !["AR", "SR", "SAR", "UR", "MUR"].includes(c.r));
export function rivalDeck(r) {
  if (r.deck) return DECKS[r.deck].cards;
  if (r.recipe && RECIPES[r.recipe]) return fillEnergy(RECIPES[r.recipe].cards, BY_ID, 60);
  return buildDeck([...POOL, ...ENERGY], BY_ID, { seed: r.seed, types: r.types });
}
// 借りられる デッキ(構築済み・VS)
export const RENTAL = Object.entries(DECKS).map(([k, d]) => ({ key: k, name: d.name, cards: d.cards, half: k.startsWith("VS") }));
