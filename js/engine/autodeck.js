// おすすめデッキ: 持っている カードだけで ルールに 合う デッキを 組む(基本エネルギーは 何枚でも 使える)
import { isMon, isBasicMon, isBasicEnergy } from "./util.js?v=1797993906";
import { REG } from "./game.js?v=1797993906";
import { checkDeck } from "./deck.js?v=1797993906";

const baseOf = c => c.base ?? c.name;
const maxDmg = c => Math.max(0, ...(c.attacks ?? []).map(a => parseInt(a.dmg) || 0));
const monScore = c => (c.hp ?? 0) * 0.5 + maxDmg(c) + (c.ex ? 80 : 0) + (c.mega ? 60 : 0) + (c.ability ? 30 : 0);
// トレーナーズの 使いやすさ(山札を 引く・探す ものを 優先)
function trScore(c) {
  const t = c.text ?? ""; let s = c.kind === "S" ? 50 : c.kind === "I" ? 40 : c.kind === "T" ? 20 : 10;
  if (/引く/.test(t)) s += 30;
  if (/山札から.*(モンスター|たね)/.test(t)) s += 28;
  if (/ふしぎ|進化させる/.test(t) || /アメ/.test(c.name)) s += 20;
  if (/入れ替える/.test(t)) s += 18;
  if (/回復/.test(t)) s += 6;
  return s;
}

// owned: Map(カードID → 持っている 枚数)
export function bestTypes(owned, byId) {
  const sc = new Map();
  for (const [id, n] of owned) { const c = byId.get(id); if (!c || !isMon(c) || c.type === "none") continue; sc.set(c.type, (sc.get(c.type) ?? 0) + n * (1 + monScore(c) / 300)); }
  return [...sc.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

export function buildOwnedDeck(owned, byId, { reg = "standard", type = null } = {}) {
  const R = REG[reg], pp = reg === "pokepoke", maxSame = pp ? 2 : 4, total = R.deck;
  const types = type ? [type] : bestTypes(owned, byId).slice(0, 1);
  if (!types.length) return { list: [], err: "モンスターの カードを 持っていません" };
  const left = new Map(owned);                                  // まだ 使える 枚数(カードID)
  const byName = new Map();                                     // 名前ごとの 使った 枚数(同じ 名前は 4枚まで)
  const list = new Map();
  const take = (c, n) => {
    const can = Math.min(n, left.get(c.id) ?? 0, maxSame - (byName.get(c.name) ?? 0));
    if (can <= 0) return 0;
    left.set(c.id, left.get(c.id) - can); byName.set(c.name, (byName.get(c.name) ?? 0) + can); list.set(c.id, (list.get(c.id) ?? 0) + can);
    return can;
  };
  const cardsOwned = pred => [...owned.keys()].map(id => byId.get(id)).filter(c => c && pred(c));
  // 名前で まとめて 強い 順に 取る
  const takeName = (name, n, filter = () => true) => {
    let got = 0;
    for (const c of cardsOwned(x => x.name === name && filter(x)).sort((a, b) => monScore(b) - monScore(a))) { if (got >= n) break; got += take(c, n - got); }
    return got;
  };
  const okType = c => types.includes(c.type) || c.type === "none";
  // ── モンスター(進化の 系統ごと)──
  const basics = cardsOwned(c => isBasicMon(c) && okType(c));
  const names = [...new Set(basics.map(c => c.name))];
  const lines = [];
  for (const b of names) {
    const s1 = cardsOwned(c => c.stage === "1進化" && c.from_ === baseOf(basics.find(x => x.name === b)) && okType(c));
    const s1n = [...new Set(s1.map(c => c.name))].sort((x, y) => Math.max(...s1.filter(c => c.name === y).map(monScore)) - Math.max(...s1.filter(c => c.name === x).map(monScore)))[0];
    const s2 = s1n ? cardsOwned(c => c.stage === "2進化" && c.from_ === s1n && okType(c)) : [];
    const s2n = [...new Set(s2.map(c => c.name))].sort((x, y) => Math.max(...s2.filter(c => c.name === y).map(monScore)) - Math.max(...s2.filter(c => c.name === x).map(monScore)))[0];
    const top = [b, s1n, s2n].filter(Boolean);
    const best = Math.max(...cardsOwned(c => top.includes(c.name)).map(monScore));
    const typed = basics.some(c => c.name === b && types.includes(c.type));
    lines.push({ names: top, score: best + (typed ? 40 : 0) + top.length * 15 });
  }
  lines.sort((a, b) => b.score - a.score);
  const monTarget = pp ? 10 : 16;
  let monN = 0;
  for (const L of lines) {
    if (monN >= monTarget) break;
    const plan = pp ? [2, 2, 2] : L.names.length === 3 ? [4, 3, 2] : L.names.length === 2 ? [4, 3] : [3];
    let prev = 99;
    L.names.forEach((nm, i) => { if (prev <= 0) return; const got = takeName(nm, Math.min(plan[i], prev + (i ? 0 : 99))); prev = got; monN += got; });
  }
  if (![...list.keys()].some(id => isBasicMon(byId.get(id)))) return { list: [], err: `${types.map(t => t).join("・")}の たねモンスターを 持っていません` };
  // ── トレーナーズ ──
  const trTarget = pp ? total - monN : total - monN - 12;
  let trN = 0;
  const tr = cardsOwned(c => ["S", "I", "T", "D"].includes(c.kind) && !c.ace).sort((a, b) => trScore(b) - trScore(a));
  const per = pp ? [2] : [4, 3, 2];
  for (const c of tr) {
    if (trN >= trTarget) break;
    if (c.kind === "D" && [...list.keys()].some(id => byId.get(id).kind === "D")) continue;      // スタジアムは 1種類
    trN += take(c, Math.min(trTarget - trN, c.kind === "S" || c.kind === "I" ? per[0] : (per[2] ?? 2)));
  }
  if (!pp) { const ace = cardsOwned(c => c.ace).sort((a, b) => trScore(b) - trScore(a))[0]; if (ace && trN < trTarget + 1) { trN += take(ace, 1); } }
  // ── エネルギー(大会ルールだけ)──
  const freeE = [];
  if (!pp) {
    let need = total - monN - trN;
    const cost = new Map();
    for (const [id, n] of list) { const c = byId.get(id); if (!isMon(c)) continue; for (const a of c.attacks ?? []) for (const t of a.cost) if (t !== "none") cost.set(t, (cost.get(t) ?? 0) + n); }
    const ets = [...cost.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
    if (!ets.length) ets.push([types[0] === "none" ? "fight" : types[0], 1]);
    const sum = ets.reduce((a, [, n]) => a + n, 0);
    const energies = [...byId.values()].filter(isBasicEnergy);
    ets.forEach(([t, n], i) => {
      const e = energies.find(x => x.etype === t) ?? energies[0];
      const k = i === ets.length - 1 ? need : Math.round(need * n / sum);
      if (k > 0) { freeE.push([e.id, k]); need -= k; }
    });
  } else if (monN + trN < total) {
    // 足りない ときは 別の タイプの たねモンスターでも うめる
    for (const c of cardsOwned(isBasicMon).sort((a, b) => monScore(b) - monScore(a))) { if (monN + trN >= total) break; monN += take(c, Math.min(2, total - monN - trN)); }
  }
  const out = [...list.entries()];
  const all = [...out];
  for (const [id, n] of freeE) { const i = all.findIndex(x => x[0] === id); if (i >= 0) all[i] = [id, all[i][1] + n]; else all.push([id, n]); }
  const errs = checkDeck(all, byId, reg);
  return { list: all, fromOwned: out, freeEnergy: freeE, types, err: errs.length ? errs[0] : null, mons: monN, trainers: trN };
}
