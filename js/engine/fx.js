// カードの 効果(fx)を 実行する
import { isMon, isBasicMon, isEvo, isBasicEnergy, isRule, baseName, TYPE_JP } from "./util.js?v=1797994318";

const BEFORE = new Set(["dmgPlus", "dmgPerCounter", "dmgCoins", "dmgPerAlly", "dmgPerAllyEnergy", "failUnless", "dmgPerHand", "dmgPerOppPrize", "dmgPerHandMult", "dmgPerSelfEnergy", "discardFieldEnergyMult", "discardHandEnergyMult"]);

// カードを 選ばせる(min〜max 枚)。おかしな 答えは 直す
export async function chooseCards(g, p, cards, min, max, title, tag, extra = {}) {
  max = Math.min(max, cards.length); min = Math.min(min, max);
  if (max <= 0) return [];
  if (min === max && cards.length === min && !extra.always) return [...cards];
  let r = await g.agents[p.idx].choose(g, p, { kind: "cards", cards, min, max, title, tag, ...extra });
  r = [...new Set((r ?? []).filter(i => Number.isInteger(i) && i >= 0 && i < cards.length))].slice(0, max);
  for (let i = 0; r.length < min && i < cards.length; i++) if (!r.includes(i)) r.push(i);
  return r.map(i => cards[i]);
}
export async function chooseSlots(g, p, slots, min, max, title, tag, extra = {}) {
  max = Math.min(max, slots.length); min = Math.min(min, max);
  if (max <= 0) return [];
  if (slots.length === 1 && min === 1) return [slots[0]];
  let r = await g.agents[p.idx].choose(g, p, { kind: "slots", slots, min, max, title, tag, ...extra });
  r = [...new Set((r ?? []).filter(i => Number.isInteger(i) && i >= 0 && i < slots.length))].slice(0, max);
  for (let i = 0; r.length < min && i < slots.length; i++) if (!r.includes(i)) r.push(i);
  return r.map(i => slots[i]);
}

function cond(g, c, ctx) {
  const { p, src: s, def: d } = ctx;
  if (typeof c === "string") {
    switch (c) {
      case "movedToActiveThisTurn": return s.movedTurn === g.turn;
      case "selfJustPlayed": return s.playedTurn === g.turn || s.evolvedTurn === g.turn;
      case "allyKOLastTurn": return !!p.koLastTurn;
      case "defenderPoisoned": return !!d?.st.poison;
      case "defenderBurned": return !!d?.st.burn;
      case "defenderEx": return !!(d && g.top(d)?.ex);
    }
    throw new Error("条件が わからない: " + c);
  }
  if (c.selfEnergyAtLeast) return g.countType(s, c.selfEnergyAtLeast[0]) >= c.selfEnergyAtLeast[1];
  if (c.allyNamed) return g.slots(p).some(x => g.top(x).name === c.allyNamed);
  throw new Error("条件が わからない: " + JSON.stringify(c));
}

function matches(c, f) {
  if (!f || f === "any") return true;
  const [k, v] = f.split(":");
  switch (k) {
    case "supporter": return c.kind === "S";
    case "item": return c.kind === "I";
    case "trainer": return ["I", "S", "T", "D"].includes(c.kind);
    case "monster": return isMon(c);
    case "basic": return isBasicMon(c);
    case "mega": return isMon(c) && c.mega;
    case "evolution": return isEvo(c);
    case "type": return isMon(c) && v.split("|").includes(c.type);
    case "basicEnergy": return isBasicEnergy(c) && (!v || c.etype === v);
    case "monsterOrBasicEnergy": return isMon(c) || isBasicEnergy(c);
  }
  throw new Error("しぼりこみが わからない: " + f);
}
const FILTER_JP = { basic: "たねモンスター", supporter: "サポート", item: "グッズ", monster: "モンスター", mega: "覚星ex", evolution: "進化モンスター", basicEnergy: "基本エネルギー", any: "カード", monsterOrBasicEnergy: "モンスターか 基本エネルギー" };
const fj = f => { const [k, v] = (f ?? "any").split(":"); return k === "type" ? v.split("|").map(t => TYPE_JP[t]).join("か") + "モンスター" : k === "basicEnergy" && v ? `基本${TYPE_JP[v]}エネルギー` : FILTER_JP[k] ?? "カード"; };

async function damageBench(g, ctx, slot, v) {
  const q = g.P[slot.owner];
  if (g.slots(q).some(o => g.ability(o)?.benchShield) && q.bench.includes(slot)) { await g.say(`${g.top(slot).name}は ダメージを 受けない(王の盾)`); return; }
  slot.dmg += v; slot.koByAttack = true;
  await g.ev({ k: "damage", slot, v, bench: true });
  await g.say(`${g.top(slot).name}に ${v}ダメージ!`, { snd: "hit" });
}
async function attachEnergy(g, p, slot, e, fromHand = false) { slot.energy.push(e); await g.ev({ k: "attach", slot, card: e }); await g.say(`${g.top(slot).name}に ${e.name}を つけた`, { snd: "energy" }); await g.onAttach(p, slot, fromHand); }
async function putCounters(g, t, n, bench) { t.dmg += 10 * n; await g.ev({ k: "damage", slot: t, v: 10 * n, bench }); await g.say(`${g.top(t).name}に ダメカンを ${n}個`, { snd: "hit" }); }
async function healSlot(g, s, v, cure) {
  const h = Math.min(v, s.dmg); s.dmg -= h;
  if (cure) s.st = {};
  await g.ev({ k: "heal", slot: s, v: h });
  await g.say(`${g.top(s).name}の HPが ${h} 回復した${cure ? "(特殊状態も 回復)" : ""}`, { snd: "heal" });
}
function mist(s) { return s?.energy.some(e => e.senergy?.mist); }

export async function runFx(g, list, ctx, phase) {
  for (const f of list ?? []) {
    if (g.over) return;
    if (phase === "before" && !BEFORE.has(f.op)) continue;
    if (phase === "after" && BEFORE.has(f.op)) continue;
    await op(g, f, ctx);
  }
}

async function op(g, f, ctx) {
  const { p } = ctx; const o = g.opp(p);
  const s = ctx.src, d = ctx.def ?? o.active;
  switch (f.op) {
    // ── ダメージの 計算 ──
    case "dmgPlus": if (cond(g, f.cond, ctx)) ctx.plus += f.v; return;
    case "dmgPerCounter": { const t = f.who === "self" ? s : d; const n = Math.floor((t?.dmg ?? 0) / 10); if (f.v < 0) ctx.base = Math.max(0, ctx.base + n * f.v); else ctx.plus += n * f.v; return; }
    case "dmgCoins": { let h = 0; for (let i = 0; i < f.n; i++) if (await g.coin(`${i + 1}回目`)) h++; ctx.mult = h * f.v; await g.say(`オモテ ${h}回!`); return; }
    case "dmgPerHand": ctx.plus += p.hand.length * f.v; return;
    case "dmgPerHandMult": ctx.mult = p.hand.length * f.v; return;
    case "dmgPerSelfEnergy": ctx.mult = g.totalUnits(s) * f.v; return;
    case "dmgPerOppPrize": ctx.plus += (g.R.points ? o.points : Math.max(0, g.R.prizes - o.prizes.length)) * f.v; return;
    case "discardFieldEnergyMult": {
      const list = g.slots(p).flatMap(x => x.energy.filter(e => isBasicEnergy(e) && !e.zone).map(e => ({ e, x })));
      const pick = await chooseCards(g, p, list.map(y => y.e), 0, list.length, `トラッシュする 基本エネルギーを 選んでください(1枚 ${f.v}ダメージ)`, "multEnergy", { v: f.v, src: "field" });
      for (const e of pick) { const y = list.find(z => z.e === e); y.x.energy.splice(y.x.energy.indexOf(e), 1); p.discard.push(e); await g.ev({ k: "detach", slot: y.x, cards: [e] }); }
      ctx.mult = pick.length * f.v; await g.say(`基本エネルギーを ${pick.length}枚 トラッシュした`); return;
    }
    case "discardHandEnergyMult": {
      const list = p.hand.filter(isBasicEnergy);
      const pick = await chooseCards(g, p, list, 0, list.length, `トラッシュする 手札の 基本エネルギーを 選んでください(1枚 ${f.v}ダメージ)`, "multEnergy", { v: f.v, src: "hand" });
      for (const e of pick) { p.hand.splice(p.hand.indexOf(e), 1); p.discard.push(e); }
      ctx.mult = pick.length * f.v; await g.say(`手札の 基本エネルギーを ${pick.length}枚 トラッシュした`); return;
    }
    case "dmgPerAlly": ctx.mult = g.slots(p).length * f.v; return;
    case "dmgPerAllyEnergy": ctx.mult = g.slots(p).reduce((a, x) => a + g.countType(x, f.t), 0) * f.v; return;
    case "failUnless": if (!cond(g, f.cond, ctx)) ctx.fail = true; return;
    // ── ダメージの あと ──
    case "discardSelfEnergy": {
      const n = Math.min(f.n, s.energy.length); if (!n) return;
      const pick = n >= s.energy.length ? [...s.energy] : await chooseCards(g, p, s.energy, n, n, `トラッシュする エネルギーを ${n}個 選んでください`, "discardSelfEnergy");
      for (const e of pick) { s.energy.splice(s.energy.indexOf(e), 1); if (!e.zone) p.discard.push(e); }
      await g.ev({ k: "detach", slot: s, cards: pick });
      await g.say(`エネルギーを ${pick.length}個 トラッシュした`); return;
    }
    case "selfDmg": s.dmg += f.v; await g.ev({ k: "damage", slot: s, v: f.v, self: true }); await g.say(`${g.top(s).name}も ${f.v}ダメージを 受けた`, { snd: "hit" }); return;
    case "healSelf": if (s.dmg > 0) await healSlot(g, s, f.v); return;
    case "healAll": for (const x of g.slots(p)) if (x.dmg > 0) await healSlot(g, x, f.v); return;
    case "switchSelf": {
      if (!p.bench.length) return;
      const t = (await chooseSlots(g, p, p.bench, 1, 1, "バトル場に 出す ベンチモンスターを 選んでください", "switchSelf"))[0];
      await g.switchActive(p, t); await g.say(`${g.top(t).name}が バトル場に 出た`); return;
    }
    case "maySwitchSelf": {
      if (!p.bench.length) return;
      const y = await g.ask(p, { kind: "yesno", title: "バトルモンスターを ベンチと 入れ替えますか?", tag: "maySwitch" });
      if (y[0] === 0) await op(g, { op: "switchSelf" }, ctx); return;
    }
    case "coin": { if (await g.coin()) { for (const h of f.heads) await op(g, h, ctx); } else await g.say("ウラ… 効果なし"); return; }
    case "status": if (d && !mist(d)) await g.addStatus(d, f.s, { n: f.n }); else if (d) await g.say(`${g.top(d).name}は ワザの 効果を 受けない(霧隠れ)`); return;
    case "defenderCantAttack": if (d && !mist(d)) { d.f.cantAttackTurn = g.turn + 1; await g.say(`次の 番、${g.top(d).name}は ワザが 使えない`); } return;
    case "selfCantAttack": s.f.cantAttackTurn = g.turn + 2; return;
    case "selfGuard": s.f.guardTurn = g.turn + 1; s.f.guardV = f.v; await g.say(`${g.top(s).name}は 身を 守っている(-${f.v})`); return;
    case "selfImmuneType": s.f.immuneTurn = g.turn + 1; s.f.immuneType = f.t; return;
    case "defenderWeaken": if (d && !mist(d)) { d.f.weakenTurn = g.turn + 1; d.f.weakenV = f.v; await g.say(`${g.top(d).name}の ワザの ダメージが 下がった(-${f.v})`); } return;
    case "defenderNoRetreat": if (d && !mist(d)) { d.f.noRetreatTurn = g.turn + 1; await g.say(`${g.top(d).name}は にげられなく なった`); } return;
    case "benchDmg": {
      if (!o.bench.length) return;
      const t = (await chooseSlots(g, p, o.bench, 1, 1, `${f.v}ダメージを 与える 相手の ベンチモンスターを 選んでください`, "benchDmg", { dmg: f.v }))[0];
      await damageBench(g, ctx, t, f.v); return;
    }
    case "benchDmgAll": for (const t of [...o.bench]) await damageBench(g, ctx, t, f.v); return;
    case "benchCountersAll": for (const t of o.bench) { t.dmg += 10 * f.n; await g.ev({ k: "damage", slot: t, v: 10 * f.n, bench: true }); } if (o.bench.length) await g.say(`相手の ベンチ全員に ダメカンを ${f.n}個`); return;
    case "if": if (cond(g, f.cond, ctx)) for (const x of f.then) await op(g, x, ctx); return;
    case "discardOppHandItem": {
      await g.ev({ k: "reveal_hand", p: o.idx });
      const items = o.hand.filter(c => c.kind === "I");
      if (!items.length) { await g.say("相手の 手札に グッズは なかった"); return; }
      const c = (await chooseCards(g, p, items, 1, 1, "トラッシュする 相手の グッズを 選んでください", "oppItem"))[0];
      o.hand.splice(o.hand.indexOf(c), 1); o.discard.push(c); await g.say(`相手の ${c.name}を トラッシュした`); return;
    }
    case "attachFromTrash": case "attachFromDeck": {
      const fromDeck = f.op === "attachFromDeck";
      const src = fromDeck ? p.deck : p.discard;
      const cands = src.filter(c => isBasicEnergy(c) && (!f.t || c.etype === f.t));
      let targets = attachTargets(g, p, s, f);
      if (!targets.length || !cands.length) { if (fromDeck) g.shuffle(p); await g.say("つけられる エネルギーが なかった"); return; }
      const pick = await chooseCards(g, p, cands, 0, f.n, `${fromDeck ? "山札" : "トラッシュ"}から つける エネルギーを ${f.n}枚まで 選んでください`, "energyPick", { always: fromDeck });
      let one = null;
      for (const e of pick) {
        let t;
        if (f.to === "self") t = s;
        else if ((f.to === "one" || f.to === "oneType") && one) t = one;
        else t = (await chooseSlots(g, p, targets, 1, 1, `${e.name}を つける モンスターを 選んでください`, "energyTarget", { card: e }))[0];
        one = t;
        src.splice(src.indexOf(e), 1); await attachEnergy(g, p, t, e);
      }
      if (fromDeck) g.shuffle(p);
      return;
    }
    case "attachFromHand": {
      const cands = p.hand.filter(c => isBasicEnergy(c) && c.etype === f.t);
      const targets = f.to === "bench" ? p.bench : f.to === "self" ? (s ? [s] : []) : g.slots(p);
      if (!cands.length || !targets.length) return;
      const e = cands[0];
      const t = (await chooseSlots(g, p, targets, 1, 1, `${e.name}を つける モンスターを 選んでください`, "energyTarget", { card: e, counters: f.targetCounters ?? 0 }))[0];
      p.hand.splice(p.hand.indexOf(e), 1); await attachEnergy(g, p, t, e, true);
      if (f.selfCounters && s) { s.dmg += 10 * f.selfCounters; await g.ev({ k: "damage", slot: s, v: 10 * f.selfCounters, self: true }); }
      if (f.targetCounters) await putCounters(g, t, f.targetCounters);
      return;
    }
    case "benchFromDeck": {
      const space = g.R.bench - p.bench.length;
      const cands = p.deck.filter(c => isBasicMon(c) && (!f.maxHp || c.hp <= f.maxHp) && (!f.exclude || c.name !== f.exclude));
      if (space <= 0 || !cands.length) { g.shuffle(p); await g.say("出せる モンスターが いなかった"); return; }
      const pick = await chooseCards(g, p, cands, 0, Math.min(f.n, space), "ベンチに 出す たねモンスターを 選んでください", "benchFromDeck", { always: true });
      for (const c of pick) { p.deck.splice(p.deck.indexOf(c), 1); const sl = g.newSlot(c, p); p.bench.push(sl); await g.ev({ k: "bench", slot: sl, p: p.idx }); await g.say(`${c.name}を ベンチに 出した`, { snd: "place" }); }
      g.shuffle(p); return;
    }
    case "benchFromTrash": {
      if (p.bench.length >= g.R.bench) return;
      const cands = p.discard.filter(isBasicMon); if (!cands.length) return;
      const c = (await chooseCards(g, p, cands, 1, 1, "ベンチに 出す たねモンスターを 選んでください", "benchFromTrash"))[0];
      p.discard.splice(p.discard.indexOf(c), 1); const sl = g.newSlot(c, p); p.bench.push(sl);
      await g.ev({ k: "bench", slot: sl, p: p.idx }); await g.say(`${c.name}を ベンチに 出した`, { snd: "place" }); return;
    }
    case "searchDeck": {
      const cands = p.deck.filter(c => matches(c, f.filter));
      const pick = await chooseCards(g, p, cands, 0, f.n, `山札から ${fj(f.filter)}を ${f.n}枚まで 選んでください`, "search", { always: true, filter: f.filter });
      for (const c of pick) { p.deck.splice(p.deck.indexOf(c), 1); p.hand.push(c); }
      g.shuffle(p);
      await g.ev({ k: "to_hand", p: p.idx, cards: pick });
      await g.say(pick.length ? `${pick.map(c => c.name).join("・")}を 手札に 加えた` : "見つからなかった", { snd: "draw" }); return;
    }
    case "lookTopPick": {
      const top = p.deck.slice(0, f.n);
      const cands = top.filter(c => matches(c, f.filter));
      const pick = await chooseCards(g, p, cands, 0, f.pick, `山札の 上から ${f.n}枚: ${fj(f.filter)}を 選んでください`, "search", { always: true, filter: f.filter, shown: top });
      for (const c of pick) { p.deck.splice(p.deck.indexOf(c), 1); p.hand.push(c); }
      g.shuffle(p); await g.ev({ k: "to_hand", p: p.idx, cards: pick });
      await g.say(pick.length ? `${pick.map(c => c.name).join("・")}を 手札に 加えた` : "何も 加えなかった", { snd: "draw" }); return;
    }
    case "lookTopPickKinds": {
      const top = p.deck.slice(0, f.n); const got = [];
      const m = top.filter(isMon); const t = top.filter(c => ["I", "S", "T", "D"].includes(c.kind));
      got.push(...await chooseCards(g, p, m, 0, 1, "山札の 上から 7枚: モンスターを 1枚 選んでください", "search", { always: true, shown: top }));
      got.push(...await chooseCards(g, p, t, 0, 1, "山札の 上から 7枚: トレーナーズを 1枚 選んでください", "search", { always: true, shown: top }));
      for (const c of got) { p.deck.splice(p.deck.indexOf(c), 1); p.hand.push(c); }
      g.shuffle(p); await g.ev({ k: "to_hand", p: p.idx, cards: got });
      await g.say(got.length ? `${got.map(c => c.name).join("・")}を 手札に 加えた` : "何も 加えなかった", { snd: "draw" }); return;
    }
    case "recoverTrash": {
      const cands = p.discard.filter(c => matches(c, f.filter));
      if (!cands.length) return;
      const pick = await chooseCards(g, p, cands, 1, f.n, `トラッシュから ${fj(f.filter)}を ${f.n}枚まで 選んでください`, "recover");
      for (const c of pick) { p.discard.splice(p.discard.indexOf(c), 1); p.hand.push(c); }
      await g.ev({ k: "to_hand", p: p.idx, cards: pick });
      await g.say(`${pick.map(c => c.name).join("・")}を 手札に もどした`, { snd: "draw" }); return;
    }
    case "draw": { const n = Math.min(f.n, p.deck.length); const c = p.deck.splice(0, n); p.hand.push(...c); await g.ev({ k: "draw", p: p.idx, n, cards: c }); await g.say(`${p.name}は ${n}枚 引いた`, { snd: "draw" }); return; }
    case "drawTo": {
      const goal = (g.turn <= 2 && f.nFirstTurn) ? f.nFirstTurn : f.n;
      const n = Math.max(0, Math.min(goal - p.hand.length, p.deck.length));
      const c = p.deck.splice(0, n); p.hand.push(...c); await g.ev({ k: "draw", p: p.idx, n, cards: c }); await g.say(`${p.name}は ${n}枚 引いた`, { snd: "draw" }); return;
    }
    case "discardHandDraw": {
      p.discard.push(...p.hand); p.hand = [];
      const c = p.deck.splice(0, Math.min(f.n, p.deck.length)); p.hand.push(...c);
      await g.ev({ k: "draw", p: p.idx, n: c.length, cards: c }); await g.say(`手札を すべて トラッシュして ${c.length}枚 引いた`, { snd: "draw" }); return;
    }
    case "shuffleHandDraw": {
      p.deck.push(...p.hand); p.hand = []; g.shuffle(p);
      const goal = (f.nIfPrizesLE4 && p.prizes.length && p.prizes.length <= 4) ? f.nIfPrizesLE4 : f.n;
      const c = p.deck.splice(0, Math.min(goal, p.deck.length)); p.hand.push(...c);
      await g.ev({ k: "draw", p: p.idx, n: c.length, cards: c }); await g.say(`手札を 山札に もどして ${c.length}枚 引いた`, { snd: "shuffle" }); return;
    }
    case "bothShuffleDraw": {
      for (const [q, n] of [[p, f.me], [o, f.opp]]) { q.deck.push(...q.hand); q.hand = []; g.shuffle(q); const c = q.deck.splice(0, Math.min(n, q.deck.length)); q.hand.push(...c); await g.ev({ k: "draw", p: q.idx, n: c.length, cards: c }); }
      await g.say(`おたがい 手札を もどした(自分 ${f.me}枚・相手 ${f.opp}枚 引いた)`, { snd: "shuffle" }); return;
    }
    case "oppShuffleDraw": { o.deck.push(...o.hand); o.hand = []; g.shuffle(o); const c = o.deck.splice(0, Math.min(f.n, o.deck.length)); o.hand.push(...c); await g.ev({ k: "draw", p: o.idx, n: c.length, cards: c }); await g.say(`相手は 手札を もどして ${c.length}枚 引いた`, { snd: "shuffle" }); return; }
    case "healOne": {
      const cands = g.slots(p).filter(x => (x.dmg > 0 || (f.cure && Object.keys(x.st).length)) && (!f.t || g.top(x).type === f.t));
      if (!cands.length) return;
      const t = (await chooseSlots(g, p, cands, 1, 1, `回復する モンスターを 選んでください`, "heal", { v: f.v }))[0];
      await healSlot(g, t, f.v, f.cure); return;
    }
    case "countersOnOppPoisoned": {
      const cands = g.slots(o).filter(x => x.st.poison); if (!cands.length) return;
      const t = (await chooseSlots(g, p, cands, 1, 1, "ダメカンを のせる モンスター", "counters", { v: f.n * 10 }))[0];
      t.dmg += 10 * f.n; await g.ev({ k: "damage", slot: t, v: 10 * f.n }); await g.say(`${g.top(t).name}に ダメカンを ${f.n}個`, { snd: "hit" }); return;
    }
    case "countersOnOpp": {
      const t = (await chooseSlots(g, p, g.slots(o), 1, 1, "ダメカンを のせる 相手の モンスター", "counters", { v: f.n * 10 }))[0];
      if (t) await putCounters(g, t, f.n, o.bench.includes(t)); return;
    }
    case "moveCountersToOpp": {
      const from = g.slots(p).filter(x => x.dmg > 0); if (!from.length) return;
      const a1 = (await chooseSlots(g, p, from, 1, 1, "ダメカンを 移す 自分の モンスター", "moveFrom"))[0];
      const n = Math.min(f.n, Math.floor(a1.dmg / 10));
      const t = (await chooseSlots(g, p, g.slots(o), 1, 1, `ダメカンを ${n}個 のせる 相手の モンスター`, "counters", { v: n * 10 }))[0];
      a1.dmg -= 10 * n; await g.ev({ k: "heal", slot: a1, v: 10 * n }); await putCounters(g, t, n, o.bench.includes(t)); return;
    }
    case "selfKOCounters": {
      const t = (await chooseSlots(g, p, g.slots(o), 1, 1, `ダメカンを ${f.n}個 のせる 相手の モンスター`, "selfKO", { v: f.n * 10 }))[0];
      if (t) await putCounters(g, t, f.n, o.bench.includes(t));
      if (s) { s.dmg = Math.max(s.dmg, g.maxHp(s)); await g.ev({ k: "damage", slot: s, v: 0, self: true }); await g.say(`${g.top(s).name}は 力を 使いはたした`); }
      return;
    }
    case "countersSpread": {
      for (let i = 0; i < f.n && o.bench.length; i++) {
        const t = (await chooseSlots(g, p, o.bench, 1, 1, `ダメカンを のせる ベンチモンスター(${i + 1}/${f.n}個目)`, "spread", { v: 10, left: f.n - i }))[0];
        t.dmg += 10; await g.ev({ k: "damage", slot: t, v: 10, bench: true });
      }
      if (o.bench.length) await g.say(`相手の ベンチに ダメカンを ${f.n}個 のせた`, { snd: "hit" }); return;
    }
    case "snipeAny": {
      const t = (await chooseSlots(g, p, g.slots(o), 1, 1, `${f.v}ダメージを 与える 相手の モンスター`, "benchDmg", { dmg: f.v }))[0];
      if (!t) return;
      if (o.bench.includes(t)) await damageBench(g, ctx, t, f.v);
      else { t.dmg += f.v; t.koByAttack = true; await g.ev({ k: "damage", slot: t, v: f.v }); await g.say(`${g.top(t).name}に ${f.v}ダメージ!`, { snd: "hit" }); }
      return;
    }
    case "oppItemLockNext": o.itemLockTurn = g.turn + 1; await g.say("次の 相手の 番、相手は グッズを 使えない!", { snd: "ability" }); return;
    case "countersOnOppBench": {
      if (!o.bench.length) return;
      const t = (await chooseSlots(g, p, o.bench, 1, 1, "ダメカンを のせる ベンチモンスター", "counters", { v: f.n * 10 }))[0];
      t.dmg += 10 * f.n; await g.ev({ k: "damage", slot: t, v: 10 * f.n, bench: true }); await g.say(`${g.top(t).name}に ダメカンを ${f.n}個`, { snd: "hit" }); return;
    }
    case "selfToActive": if (s && p.bench.includes(s)) { await g.switchActive(p, s); await g.say(`${g.top(s).name}が バトル場に 出た`); } return;
    case "freeRetreatTurn": p.t.freeRetreat = true; await g.say("この番、にげるための エネルギーが なくなった"); return;
    case "switchBoth": {
      for (const q of [o, p]) if (q.bench.length) {
        const t = (await chooseSlots(g, q, q.bench, 1, 1, "バトル場に 出す ベンチモンスターを 選んでください", "switchSelf"))[0];
        await g.switchActive(q, t);
      }
      await g.say("おたがい バトルモンスターを 入れ替えた"); return;
    }
    case "gust": {
      if (!o.bench.length) return;
      const t = (await chooseSlots(g, p, o.bench, 1, 1, "バトル場に 呼び出す 相手の ベンチモンスターを 選んでください", "gust"))[0];
      await g.switchActive(o, t); await g.say(`相手の ${g.top(t).name}を バトル場に 呼び出した!`, { snd: "gust" }); return;
    }
    case "rareCandy": {
      const evs = p.hand.filter(h => h.kind === "M" && h.stage === "2進化" && g.slots(p).some(x => g.candyOK(p, x, h)));
      if (!evs.length) return;
      const c = (await chooseCards(g, p, evs, 1, 1, "進化させる 2進化カードを 選んでください", "candyCard"))[0];
      const tg = g.slots(p).filter(x => g.candyOK(p, x, c));
      const t = (await chooseSlots(g, p, tg, 1, 1, "進化させる たねモンスターを 選んでください", "candyTarget"))[0];
      const before = g.top(t).name;
      p.hand.splice(p.hand.indexOf(c), 1); t.cards.push(c); t.evolvedTurn = g.turn; t.st = {};
      await g.ev({ k: "evolve", slot: t, from: before, card: c, mega: c.mega });
      await g.say(`${before}は ${c.name}に ${c.mega ? "覚星" : "進化"}した!`, { snd: c.mega ? "mega" : "evolve" });
      await g.onEvolve(p, t); return;
    }
    case "oppEnergyToHand": {
      const t = o.active; if (!t?.energy.length) return;
      const e = (await chooseCards(g, p, t.energy, 1, 1, "相手の 手札に もどす エネルギーを 選んでください", "oppEnergy"))[0];
      t.energy.splice(t.energy.indexOf(e), 1); if (!e.zone) o.hand.push(e);
      await g.ev({ k: "detach", slot: t, cards: [e] }); await g.say(`相手の ${e.name}を 手札に もどした`); return;
    }
    case "turnBoost": p.t.boost.push({ t: f.t, v: f.v }); await g.say(`この番、${TYPE_JP[f.t]}モンスターの ワザの ダメージ +${f.v}`); return;
    case "turnBoostEx": p.t.boost.push({ ex: true, v: f.v }); await g.say(`この番、相手の exへの ダメージ +${f.v}`); return;
    case "discardToRecoverMon": {
      if (!p.hand.length || !p.discard.some(isMon)) return;
      const d1 = (await chooseCards(g, p, p.hand, 1, 1, "トラッシュする 手札を 選んでください", "discardCost"))[0];
      p.hand.splice(p.hand.indexOf(d1), 1); p.discard.push(d1);
      await op(g, { op: "recoverTrash", filter: "monster", n: 1 }, ctx); return;
    }
    case "teamGuardNext": p.guardTurn = g.turn + 1; p.guardV = f.v; await g.say(`次の 相手の 番、自分の モンスター全員が 受ける ダメージ -${f.v}`, { snd: "ability" }); return;
    case "noMoreAttach": p.t.energy = true; return;
    case "discardNDraw": {
      if (p.hand.length < f.d) return;
      const d1 = await chooseCards(g, p, p.hand, f.d, f.d, `トラッシュする 手札を ${f.d}枚 選んでください`, "discardCost");
      for (const x of d1) { p.hand.splice(p.hand.indexOf(x), 1); p.discard.push(x); }
      await op(g, { op: "draw", n: f.n }, ctx); return;
    }
    case "discardEnergyDraw": {
      const e = p.hand.find(c => isBasicEnergy(c) && c.etype === f.t); if (!e) return;
      p.hand.splice(p.hand.indexOf(e), 1); p.discard.push(e);
      await op(g, { op: "draw", n: f.n }, ctx); return;
    }
  }
  throw new Error("効果が わからない: " + f.op);
}

function attachTargets(g, p, s, f) {
  switch (f.to) {
    case "self": return s ? [s] : [];
    case "active": return p.active ? [p.active] : [];
    case "benchType": return p.bench.filter(x => g.top(x).type === f.t);
    case "oneType": return g.slots(p).filter(x => g.top(x).type === f.t);
    case "bench": return p.bench;
    default: return g.slots(p);
  }
}
