// デッキの チェックと 自動づくり(CPU用・ポケポケ用)
import { isBasicMon, isEvo, isBasicEnergy, isMon, baseName, makeRng } from "./util.js?v=1797993906";
import { REG } from "./game.js?v=1797993906";

// list = [[printId, 枚数], ...]   byId = Map(id → card)
export function checkDeck(list, byId, reg = "standard") {
  const R = REG[reg]; const errs = [];
  const total = list.reduce((a, [, n]) => a + n, 0);
  if (!R.energyZone) { if (total > R.deck) errs.push(`デッキは ${R.deck}枚までです(今 ${total}枚)。空いた 分は 基本エネルギーが 自動で 入ります`); }
  else if (total !== R.deck) errs.push(`デッキは ${R.deck}枚 ちょうどに してください(今 ${total}枚)`);
  const names = new Map(); let ace = 0, basics = 0;
  for (const [id, n] of list) {
    const c = byId.get(id); if (!c) { errs.push(`知らない カード: ${id}`); continue; }
    if (reg === "pokepoke" && (c.kind === "E" || c.kind === "X")) errs.push(`ポケポケレギュレーションでは エネルギーカードは 入れられません(${c.name})`);
    if (c.kind !== "E") names.set(c.name, (names.get(c.name) ?? 0) + n);
    if (c.ace) ace += n;
    if (isBasicMon(c)) basics += n;
  }
  for (const [nm, n] of names) if (n > R.copies) errs.push(`「${nm}」は ${R.copies}枚までです(${n}枚)`);
  if (ace > 1) errs.push(`ACE SPEC は デッキに 1枚までです(${ace}枚)`);
  if (basics === 0) errs.push("たねモンスターが 1枚も ありません");
  return errs;
}

// 大会ルール: 60枚に 足りない 分を 基本エネルギーで うめる(エネルギーは カードを 持っていなくても 使える)
// タイプは デッキの モンスターの ワザに 必要な エネルギー(多い 順に 2タイプまで、数に 合わせて 分ける)
export function energyTypesOf(list, byId) {
  const cnt = new Map();
  for (const [id, n] of list) { const c = byId.get(id); if (!c || !isMon(c)) continue; for (const a of c.attacks ?? []) for (const t of a.cost) if (t !== "none") cnt.set(t, (cnt.get(t) ?? 0) + n); }
  if (!cnt.size) for (const [id, n] of list) { const c = byId.get(id); if (c && isMon(c) && c.type !== "none" && c.type !== "dragon") cnt.set(c.type, (cnt.get(c.type) ?? 0) + n); }
  const top = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 2);
  return top.length ? top : [["fight", 1]];
}
export function fillEnergy(list, byId, target = 60) {
  const total = list.reduce((a, [, n]) => a + n, 0);
  const need = target - total; if (need <= 0) return list;
  const basic = new Map(); for (const c of byId.values()) if (isBasicEnergy(c) && !basic.has(c.etype)) basic.set(c.etype, c.id);
  const tops = energyTypesOf(list, byId).filter(([t]) => basic.has(t));
  if (!tops.length) tops.push([basic.keys().next().value, 1]);
  const sum = tops.reduce((a, [, k]) => a + k, 0);
  const out = list.map(x => [...x]); let left = need;
  tops.forEach(([t, k], i) => { const n = i === tops.length - 1 ? left : Math.round(need * k / sum); if (n > 0) out.push([basic.get(t), n]); left -= n; });
  return out;
}
// 60枚の デッキを ハーフデッキルール(30枚)用に 半分に する(モンスターは 多めに 残す)
export function toHalf(list, byId) {
  const total = list.reduce((a, [, n]) => a + n, 0);
  if (total <= 30) return fillEnergy(list, byId, 30);
  const out = [];
  for (const [id, n] of list) { const c = byId.get(id); if (!c || isBasicEnergy(c)) continue; const k = isMon(c) ? Math.ceil(n / 2) : Math.floor(n / 2); if (k > 0) out.push([id, k]); }
  let t = out.reduce((a, [, n]) => a + n, 0);
  for (let i = out.length - 1; t > 24 && i >= 0; i--) { const c = byId.get(out[i][0]); if (!isMon(c) && out[i][1] > 1) { out[i][1]--; t--; i++; } }
  return fillEnergy(out, byId, 30);
}
export function freeSlots(list) { return Math.max(0, 60 - list.reduce((a, [, n]) => a + n, 0)); }

export function expand(list, byId) { const out = []; for (const [id, n] of list) for (let i = 0; i < n; i++) out.push({ ...byId.get(id) }); return out; }

// ポケポケ用: 60枚デッキから 20枚を 作る(同じ 名前 2枚まで・エネルギーなし)
export function toPokePoke(list, byId) {
  const mons = [], trs = [];
  const seen = new Map();
  const add = (arr, id, want) => { const c = byId.get(id); const k = c.name; const have = seen.get(k) ?? 0; const n = Math.min(want, 2 - have); if (n > 0) { arr.push([id, n]); seen.set(k, have + n); } };
  for (const [id, n] of list) { const c = byId.get(id); if (isMon(c)) add(mons, id, Math.min(n, 2)); }
  let mc = mons.reduce((a, [, n]) => a + n, 0);
  while (mc > 12) { const last = mons[mons.length - 1]; if (last[1] > 1) last[1]--; else mons.pop(); mc--; }
  for (const [id, n] of list) { const c = byId.get(id); if (["I", "S", "T", "D"].includes(c.kind) && !c.ace) add(trs, id, Math.min(n, 2)); }
  const out = [...mons]; let total = mc;
  for (const [id, n] of trs) { if (total >= 20) break; const k = Math.min(n, 20 - total); out.push([id, k]); total += k; }
  // 足りなければ たねを 足す
  for (const [id, n] of mons) { if (total >= 20) break; const c = byId.get(id); const have = seen.get(c.name) ?? 0; }
  return out;
}
export function zoneTypesOf(list, byId) {
  const cnt = new Map();
  for (const [id, n] of list) { const c = byId.get(id); if (!isMon(c)) continue; for (const a of c.attacks) for (const t of a.cost) if (t !== "none") cnt.set(t, (cnt.get(t) ?? 0) + n); }
  const t = [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
  return t.length ? t : ["fight"];
}

// CPU用: カードの 山から 1〜2タイプの デッキを 自動で 作る
export function buildDeck(pool, byId, { seed, types } = {}) {
  const rng = makeRng(seed ?? 7);
  const mons = pool.filter(isMon);
  const tlist = types ?? [rng.pick(["grass", "fire", "water", "thunder", "mind", "fight", "dark", "steel", "none"])];
  // 進化の 系統を 作る
  const lines = [];
  const byBase = new Map(); for (const c of mons) { const k = baseName(c.name); if (!byBase.has(k)) byBase.set(k, []); byBase.get(k).push(c); }
  for (const c of mons) {
    if (!isBasicMon(c) || !tlist.includes(c.type) && !(c.type === "none" || c.type === "dragon")) continue;
    if (!tlist.includes(c.type)) continue;
    const line = [c];
    const s1 = mons.filter(x => x.stage === "1進化" && x.from_ === baseName(c.name));
    const pick1 = s1.length ? s1[rng.int(s1.length)] : null;
    if (pick1) { line.push(pick1); const s2 = mons.filter(x => x.stage === "2進化" && x.from_ === baseName(pick1.name)); if (s2.length) line.push(s2[rng.int(s2.length)]); }
    lines.push(line);
  }
  rng.shuffle(lines);
  lines.sort((a, b) => b.length - a.length + (rng() - 0.5));
  const list = []; const used = new Map(); let monN = 0;
  const add = (c, n) => { const k = c.name; const have = used.get(k) ?? 0; n = Math.min(n, 4 - have); if (n <= 0) return 0; list.push([c.id, n]); used.set(k, have + n); return n; };
  for (const L of lines) {
    if (monN >= 18) break;
    const plan = L.length === 3 ? [4, 3, 3] : L.length === 2 ? [4, 3] : [2];
    L.forEach((c, i) => { monN += add(c, plan[i]); });
  }
  // トレーナーズ(よく 使う もの)
  const tr = pool.filter(c => ["I", "S", "T", "D"].includes(c.kind) && !c.ace);
  const pref = c => (c.kind === "S" ? 3 : c.kind === "I" ? 2.5 : 1) + rng();
  tr.sort((a, b) => pref(b) - pref(a));
  let trN = 0;
  for (const c of tr) { if (trN >= 26) break; trN += add(c, c.kind === "S" || c.kind === "I" ? (rng() < 0.6 ? 4 : 2) : 2); }
  // エネルギー
  const en = pool.filter(isBasicEnergy);
  const need = 60 - monN - trN;
  const types2 = tlist.filter(t => en.some(e => e.etype === t));
  if (!types2.length) types2.push(en[0].etype);
  let left = need;
  types2.forEach((t, i) => { const e = en.find(x => x.etype === t); const n = i === types2.length - 1 ? left : Math.floor(need / types2.length); list.push([e.id, n]); left -= n; });
  return list;
}
