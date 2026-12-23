// CPU の 考え方(本家の 基本的な 回し方を まねる)
import { isMon, isBasicMon, isEvo, isEnergy, isBasicEnergy, isRule, baseName, prizeValue } from "./util.js?v=1797993906";

export class CpuAgent {
  constructor(level = 1) { this.level = level; }   // 0=やさしい 1=ふつう 2=つよい

  // ── 行動を 1つ 選ぶ ──
  action(g, me, list) {
    const o = g.opp(me);
    let best = null, bestScore = 0;
    for (const a of list) {
      if (a.t === "end" || a.t === "attack") continue;
      let sc = this.scoreAction(g, me, o, a);
      if (this.level === 0) sc *= 0.6 + g.rng() * 0.8;
      if (sc > bestScore) { bestScore = sc; best = a; }
    }
    if (best) return best;
    // 最後に ワザ
    const atks = list.filter(a => a.t === "attack");
    if (atks.length) {
      let ba = null, bs = -1e9;
      for (const a of atks) { const sc = this.scoreAttack(g, me, o, a.i); if (sc > bs) { bs = sc; ba = a; } }
      if (ba && bs > -300) return ba;
    }
    return { t: "end" };
  }

  // ワザの ダメージの 見こみ
  expectDamage(g, me, s, d, atk) {
    if (!d) return 0;
    let base = atk.dmg, plus = 0, mult = null;
    for (const f of atk.fx ?? []) {
      if (f.op === "dmgPlus") { try { if (this.condOK(g, me, s, d, f.cond)) plus += f.v; } catch { } }
      if (f.op === "dmgPerCounter") { const t = f.who === "self" ? s : d; const n = Math.floor(t.dmg / 10); if (f.v < 0) base = Math.max(0, base + n * f.v); else plus += n * f.v; }
      if (f.op === "dmgCoins") mult = f.n * 0.5 * f.v;
      if (f.op === "dmgPerAlly") mult = g.slots(me).length * f.v;
      if (f.op === "dmgPerAllyEnergy") mult = g.slots(me).reduce((a, x) => a + g.countType(x, f.t), 0) * f.v;
      if (f.op === "failUnless") { try { if (!this.condOK(g, me, s, d, f.cond)) return -1; } catch { } }
      if (f.op === "dmgPerHand") plus += me.hand.length * f.v;
      if (f.op === "dmgPerHandMult") mult = me.hand.length * f.v;
      if (f.op === "dmgPerSelfEnergy") mult = g.totalUnits(s) * f.v;
      if (f.op === "dmgPerOppPrize") { const o = g.opp(me); plus += (g.R.points ? o.points : Math.max(0, g.R.prizes - o.prizes.length)) * f.v; }
      if (f.op === "discardFieldEnergyMult") { const n = g.slots(me).reduce((a, x) => a + x.energy.filter(e => isBasicEnergy(e) && !e.zone).length, 0); mult = Math.min(n, this.energyNeeded(g, me, s, d, f.v, n)) * f.v; }
      if (f.op === "discardHandEnergyMult") { const n = me.hand.filter(isBasicEnergy).length; mult = Math.min(n, this.energyNeeded(g, me, s, d, f.v, n)) * f.v; }
    }
    const raw = (mult ?? base) + plus;
    if (raw <= 0) return 0;
    return g.calcDamage(me, s, d, raw);
  }
  // 倒すのに 何枚 トラッシュ すれば よいか(倒せないなら 全部)
  energyNeeded(g, me, s, d, v, max) {
    if (!d) return 0;
    for (let k = 1; k <= max; k++) if (g.calcDamage(me, s, d, k * v) >= g.hpLeft(d)) return k;
    return max;
  }
  condOK(g, me, s, d, c) {
    if (c === "movedToActiveThisTurn") return s.movedTurn === g.turn;
    if (c === "selfJustPlayed") return s.playedTurn === g.turn || s.evolvedTurn === g.turn;
    if (c === "allyKOLastTurn") return !!me.koLastTurn;
    if (c === "defenderPoisoned") return !!d.st.poison;
    if (c === "defenderBurned") return !!d.st.burn;
    if (c?.selfEnergyAtLeast) return g.countType(s, c.selfEnergyAtLeast[0]) >= c.selfEnergyAtLeast[1];
    if (c?.allyNamed) return g.slots(me).some(x => g.top(x).name === c.allyNamed);
    return false;
  }
  scoreAttack(g, me, o, i) {
    const s = me.active, d = o.active, atk = g.top(s).attacks[i];
    const dmg = this.expectDamage(g, me, s, d, atk);
    if (dmg < 0) return -1000;
    let sc = dmg;
    if (d && dmg >= g.hpLeft(d)) sc += 400 * prizeValue(g.top(d));
    for (const f of atk.fx ?? []) {
      if (f.op === "status") sc += d?.st[f.s] ? 2 : 25;
      if (f.op === "coin") sc += 10;
      if (f.op === "selfDmg") { if (g.hpLeft(s) <= f.v) sc -= 500; else sc -= f.v / 3; }
      if (f.op === "discardSelfEnergy") sc -= (d && dmg >= g.hpLeft(d)) ? 3 : 12 * Math.min(f.n, 3);
      if (f.op === "benchDmg" || f.op === "benchDmgAll") sc += o.bench.length ? f.v * (f.op === "benchDmgAll" ? o.bench.length : 1) * 0.6 : 0;
      if (f.op === "benchCountersAll") sc += o.bench.length * 6;
      if (f.op === "healSelf") sc += Math.min(f.v, s.dmg) / 2;
      if (f.op === "healAll") sc += g.slots(me).reduce((a, x) => a + Math.min(f.v, x.dmg), 0) / 2;
      if (["attachFromDeck", "attachFromTrash"].includes(f.op)) sc += 30;
      if (f.op === "benchFromDeck") sc += me.bench.length < g.R.bench ? 35 : 0;
      if (f.op === "selfCantAttack") sc -= 10;
      if (["selfGuard", "defenderWeaken", "defenderNoRetreat", "defenderCantAttack", "selfImmuneType"].includes(f.op)) sc += 10;
      if (f.op === "switchSelf") sc += me.bench.length ? 5 : 0;
      if (f.op === "countersSpread") { let k = 0; for (const b of o.bench) if (g.hpLeft(b) <= 60) k += 300 * prizeValue(g.top(b)); sc += o.bench.length ? 30 + Math.min(k, 500) * 0.5 : 0; }
      if (f.op === "oppItemLockNext") sc += 25;
      if (f.op === "oppShuffleDraw") sc += o.hand.length >= 5 ? 30 : 5;
      if (f.op === "snipeAny") { let b = 0; for (const t of g.slots(o)) if (g.hpLeft(t) <= f.v) b = Math.max(b, 400 * prizeValue(g.top(t))); sc += b || f.v * 0.7; }
      if (f.op === "discardFieldEnergyMult") sc -= 6 * this.energyNeeded(g, me, s, d, f.v, 99);
    }
    return sc;
  }

  // 一番 強い ワザの ダメージ(今 払えるもの)
  bestDamageNow(g, me, s, d) {
    let m = 0;
    for (const a of g.top(s).attacks) if (g.canPay(s, a.cost)) m = Math.max(m, this.expectDamage(g, me, s, d, a));
    return m;
  }
  // この モンスターの 主な ワザ(一番 強い もの)の コスト
  mainCost(g, s) {
    const at = g.top(s).attacks; if (!at.length) return [];
    let best = at[0]; for (const a of at) if (a.dmg >= best.dmg) best = a;
    return best.cost;
  }
  attackerValue(g, s) {
    const c = g.top(s);
    const dm = Math.max(0, ...c.attacks.map(a => a.dmg));
    return dm + (isRule(c) ? 60 : 0) + (c.stage === "2進化" ? 40 : c.stage === "1進化" ? 20 : 0) + g.hpLeft(s) / 5;
  }

  scoreAction(g, me, o, a) {
    switch (a.t) {
      case "bench": {
        const c = me.hand.find(x => x.uid === a.uid);
        const room = g.R.bench - me.bench.length;
        let sc = me.bench.length < 2 ? 70 : me.bench.length < 4 ? 45 : 18;
        if (c.ability?.kind === "onBench") sc += 20;
        if (this.hasEvolutionFor(g, me, c)) sc += 10;
        if (room <= 1 && !this.hasEvolutionFor(g, me, c) && me.bench.length >= 3) sc = 5;
        return sc;
      }
      case "evolve": { const c = me.hand.find(x => x.uid === a.uid); return 85 + (c.mega ? 25 : c.ex ? 15 : 0) + (g.findSlot(a.to) === me.active ? 5 : 0); }
      case "attach": return this.scoreAttach(g, me, o, a, me.hand.find(x => x.uid === a.uid));
      case "zone": return this.scoreAttach(g, me, o, a, { kind: "E", etype: me.zoneCur });
      case "tool": {
        const c = me.hand.find(x => x.uid === a.uid), s = g.findSlot(a.to), t = c.tool ?? {};
        if (t.retreatMinus) return s === me.active && g.top(s).retreat >= 2 ? 25 : 8;
        if (t.focusSash) return s === me.active && s.dmg === 0 ? 30 : 6;
        return (s === me.active ? 28 : 14) + (isRule(g.top(s)) ? 5 : 0);
      }
      case "stadium": { const c = me.hand.find(x => x.uid === a.uid); return !g.stadium ? 22 : g.stadium.owner !== me.idx ? 30 : 0; }
      case "item": case "supporter": return this.scoreTrainer(g, me, o, me.hand.find(x => x.uid === a.uid), a.t);
      case "ability": return this.scoreFx(g, me, o, g.ability(g.findSlot(a.from)).fx, g.findSlot(a.from), true) + 5;
      case "stadiumAct": return this.scoreFx(g, me, o, [g.stadium.card.stadium.act], me.active, true) - 10;
      case "retreat": return this.scoreRetreat(g, me, o, g.findSlot(a.to));
    }
    return 0;
  }
  hasEvolutionFor(g, me, c) { const n = baseName(c.name); return [...me.hand, ...me.deck].some(x => isEvo(x) && x.from_ === n); }

  scoreAttach(g, me, o, a, e) {
    const s = g.findSlot(a.to); if (!s) return 0;
    const u = e.kind === "E" ? [e.etype] : (e.senergy?.provides ?? ["none"]);
    const cost = this.mainCost(g, s);
    if (!cost.length) return 1;
    const miss = g.missingFor(s, cost);
    if (miss === 0) return s === me.active ? 6 : 3;          // もう 足りている
    // その エネルギーで 本当に 近づくか
    const after = (() => { const save = s.energy; s.energy = [...save, { kind: e.kind, etype: e.etype, senergy: e.senergy }]; const m = g.missingFor(s, cost); s.energy = save; return m; })();
    if (after >= miss) return 4;
    let sc = 40 + this.attackerValue(g, s) / 6;
    if (s === me.active) sc += 15;
    if (after === 0) sc += 30;
    if (e.senergy?.noRetreat && s !== me.active) sc -= 20;
    if (e.senergy?.onAttachBenchSwitch && s !== me.active) sc += 10;
    return sc;
  }
  scoreRetreat(g, me, o, to) {
    const s = me.active;
    const cost = g.retreatCost(s);
    const nowCan = g.canAttack(me) && g.top(s).attacks.some(x => g.canPay(s, x.cost));
    const toCan = g.top(to).attacks.some(x => g.canPay(to, x.cost));
    const danger = o.active ? this.bestDamageNow(g, o, o.active, s) >= g.hpLeft(s) : false;
    let sc = 0;
    if (!nowCan && toCan) sc += 55;
    if (danger && !nowCan && g.hpLeft(to) > g.hpLeft(s)) sc += 20;
    if (s.st.poison || s.st.burn || s.st.confusion) sc += 15;
    if (nowCan && !danger) sc -= 40;
    sc -= cost * 12;
    if (toCan && o.active && this.bestDamageNow(g, me, to, o.active) >= g.hpLeft(o.active)) sc += 40;
    return sc;
  }

  scoreTrainer(g, me, o, c, kind) {
    if (c.cost?.discardHand && me.hand.length < 5) return 0;
    let sc = this.scoreFx(g, me, o, c.fx ?? [], me.active, false);
    if (kind === "supporter") sc -= 5;
    return sc;
  }
  scoreFx(g, me, o, fx, src) {
    let sc = 0;
    const hand = me.hand.length;
    for (const f of fx ?? []) {
      switch (f.op) {
        case "draw": sc += me.deck.length > 8 ? 30 + Math.max(0, 6 - hand) * 4 : 5; break;
        case "drawTo": sc += Math.max(0, f.n - hand) * 11; break;
        case "discardHandDraw": sc += hand <= 3 ? 60 : hand <= 5 ? 30 : 5; break;
        case "shuffleHandDraw": sc += hand <= 4 ? 55 : 20; break;
        case "bothShuffleDraw": sc += hand <= 3 ? 45 : o.hand.length >= 6 ? 30 : 5; break;
        case "oppShuffleDraw": sc += o.hand.length >= 6 ? 35 : 8; break;
        case "searchDeck": case "lookTopPick": case "lookTopPickKinds": sc += me.deck.length ? 32 : 0; break;
        case "benchFromDeck": sc += g.R.bench - me.bench.length >= 1 ? 42 : 0; break;
        case "benchFromTrash": sc += 30; break;
        case "gust": {
          const s = me.active; let b = 0;
          if (s && g.canAttack(me)) for (const t of o.bench) { const d = this.bestDamageNow(g, me, s, t); if (d >= g.hpLeft(t)) b = Math.max(b, 60 + 30 * prizeValue(g.top(t))); }
          sc += b; break;
        }
        case "healOne": { const m = Math.max(0, ...g.slots(me).filter(x => !f.t || g.top(x).type === f.t).map(x => x.dmg)); sc += m >= 40 ? 40 : m >= 20 ? 15 : 0; break; }
        case "switchSelf": case "maySwitchSelf": {
          const s = me.active; if (!s || !me.bench.length) break;
          const nowCan = g.top(s).attacks.some(x => g.canPay(s, x.cost)) && !s.st.sleep && !s.st.paralysis;
          const benchCan = me.bench.some(b => g.top(b).attacks.some(x => g.canPay(b, x.cost)));
          if (!nowCan && benchCan) sc += 45; else if (f.op === "switchSelf") sc -= 5;
          break;
        }
        case "switchBoth": sc += 5; break;
        case "attachFromTrash": case "attachFromDeck": sc += 48; break;
        case "attachFromHand": {
          const need = g.slots(me).some(x => { const c = this.mainCost(g, x); return c.length && g.missingFor(x, c) > 0 && (!f.targetCounters || g.hpLeft(x) > f.targetCounters * 10 + 30); });
          sc += need ? (f.to === "self" ? 40 : 48) : (f.to === "self" ? 15 : 0); break;
        }
        case "turnBoost": case "turnBoostEx": sc += g.canAttack(me) && me.active && g.top(me.active).attacks.some(x => g.canPay(me.active, x.cost)) ? 25 : 0; break;
        case "rareCandy": sc += 90; break;
        case "oppEnergyToHand": sc += 32; break;
        case "recoverTrash": sc += 22; break;
        case "freeRetreatTurn": sc += 0; break;
        case "countersOnOppPoisoned": case "countersOnOppBench": sc += 35; break;
        case "countersOnOpp": { let b = 25; for (const t of g.slots(o)) if (g.hpLeft(t) <= f.n * 10) b = Math.max(b, 300 * prizeValue(g.top(t))); sc += b; break; }
        case "moveCountersToOpp": { const m = Math.max(0, ...g.slots(me).map(x => x.dmg)); sc += m >= 30 ? 45 : m > 0 ? 20 : 0; break; }
        case "selfKOCounters": {
          const s = src; if (!s) break;
          if (me.active === s && !me.bench.length) { sc -= 1000; break; }
          let b = -100;
          for (const t of g.slots(o)) if (g.hpLeft(t) <= f.n * 10) b = Math.max(b, 140 * (prizeValue(g.top(t)) - prizeValue(g.top(s))) + (prizeValue(g.top(t)) > prizeValue(g.top(s)) ? 40 : 0) + (me.active === s && prizeValue(g.top(t)) >= prizeValue(g.top(s)) && o.prizes.length > 1 ? 5 : 0) - 1);
          if (me.prizes.length <= prizeValue(g.top(s))) b = -1000;     // 相手が 勝って しまう ときは 使わない
          sc += b; break;
        }
        case "healAll": sc += g.slots(me).reduce((a, x) => a + Math.min(f.v, x.dmg), 0) / 2; break;
        case "drawTo": sc += Math.max(0, f.n - hand) * 11; break;
        case "selfToActive": { const s = src; if (s && me.active && this.attackerValue(g, s) > this.attackerValue(g, me.active) + 20 && g.top(s).attacks.some(x => g.canPay(s, x.cost))) sc += 40; break; }
        case "discardToRecoverMon": sc += me.hand.some(c => this.cardValue(g, me, c) < 20) ? 20 : 0; break;
        case "discardEnergyDraw": sc += me.hand.filter(c => isBasicEnergy(c) && c.etype === f.t).length >= 2 ? 25 : 0; break;
        default: sc += 10;
      }
    }
    return sc;
  }

  // 手札・山札の カードの 価値(探す・捨てる 判断)
  cardValue(g, me, c) {
    if (!c) return 0;
    if (isEvo(c)) { const onField = g.slots(me).some(s => baseName(g.top(s).name) === c.from_); return onField ? 85 + (c.mega ? 10 : 0) : 30; }
    if (isBasicMon(c)) return me.bench.length < g.R.bench ? 50 + (this.hasEvolutionFor(g, me, c) ? 10 : 0) : 10;
    if (isEnergy(c)) {
      const need = g.slots(me).some(s => { const cost = this.mainCost(g, s); return g.missingFor(s, cost) > 0 && (c.kind === "X" || cost.includes(c.etype) || cost.includes("none")); });
      return need ? 42 : 12;
    }
    if (c.kind === "S") return 45;
    if (c.kind === "I") return 34;
    if (c.kind === "T") return 24;
    if (c.kind === "D") return 18;
    return 10;
  }
  slotValue(g, s) { return this.attackerValue(g, s); }

  // ── 選ぶ ──
  choose(g, me, req) {
    const o = g.opp(me);
    const idx = (arr, key, n) => arr.map((x, i) => [key(x), i]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
    if (req.kind === "yesno") {
      if (req.tag === "maySwitch") { const s = me.active; const can = s && g.top(s).attacks.some(x => g.canPay(s, x.cost)); return [can ? 1 : 0]; }
      return [0];
    }
    if (req.kind === "cards") {
      const C = req.cards;
      switch (req.tag) {
        case "setupActive": return idx(C, c => c.hp + (c.ability?.kind === "onBench" ? -60 : 0) + Math.max(0, ...c.attacks.map(a => a.cost.length <= 1 ? 30 : 0)), 1);
        case "setupBench": return idx(C, c => 1, req.max);
        case "payEnergy": {
          // 主な ワザに いらない エネルギーから
          const s = me.active; const cost = this.mainCost(g, s);
          const score = e => (cost.includes(e.etype) ? 10 : 0) + (e.kind === "X" ? 5 : 0);
          const order = C.map((e, i) => [score(e), i]).sort((a, b) => a[0] - b[0]);
          const out = []; let sum = 0;
          for (const [, i] of order) { if (sum >= req.cost) break; out.push(i); sum += req.units?.[i] ?? 1; }
          return out;
        }
        case "discardSelfEnergy": { const s = me.active; const cost = this.mainCost(g, s); return C.map((e, i) => [cost.includes(e.etype) ? 1 : 0, i]).sort((a, b) => a[0] - b[0]).slice(0, req.max).map(x => x[1]); }
        case "discardCost": return C.map((c, i) => [this.cardValue(g, me, c), i]).sort((a, b) => a[0] - b[0]).slice(0, req.min).map(x => x[1]);
        case "multEnergy": {
          const s = me.active, d = o.active; const k = this.energyNeeded(g, me, s, d, req.v, C.length);
          // 場の エネルギーは ベンチの 弱い モンスターから
          const val = e => { for (const x of g.slots(me)) if (x.energy.includes(e)) return (x === s ? 50 : 0) + this.attackerValue(g, x) / 10; return 0; };
          return C.map((e, i) => [val(e), i]).sort((a, b) => a[0] - b[0]).slice(0, k).map(x => x[1]);
        }
        case "oppItem": case "oppEnergy": return [0];
        default: return idx(C, c => this.cardValue(g, me, c) + g.rng() * 2, req.max);
      }
    }
    if (req.kind === "slots") {
      const S = req.slots;
      switch (req.tag) {
        case "promote": case "switchSelf": return idx(S, s => this.attackerValue(g, s) + (g.top(s).attacks.some(x => g.canPay(s, x.cost)) ? 80 : 0), 1);
        case "benchDmg": case "counters": return idx(S, s => (g.hpLeft(s) <= (req.dmg ?? req.v ?? 0) ? 500 * prizeValue(g.top(s)) : 0) - g.hpLeft(s) / 10, 1);
        case "gust": {
          const a = me.active;
          return idx(S, s => { const d = a ? this.bestDamageNow(g, me, a, s) : 0; return (d >= g.hpLeft(s) ? 500 * prizeValue(g.top(s)) : 0) - g.hpLeft(s) / 10 + (g.top(s).retreat ?? 0) * 5; }, 1);
        }
        case "heal": return idx(S, s => s.dmg, 1);
        case "spread": { const v = S.map(s => g.hpLeft(s)); return idx(S, s => (g.hpLeft(s) <= 10 * (req.left ?? 1) ? 200 * prizeValue(g.top(s)) - g.hpLeft(s) : -g.hpLeft(s) / 10), 1); }
        case "selfKO": return idx(S, s => (g.hpLeft(s) <= (req.v ?? 0) ? 500 * prizeValue(g.top(s)) : 0) + s.dmg / 10, 1);
        case "moveFrom": return idx(S, s => s.dmg, 1);
        case "energyTarget": {
          const e = req.card;
          return idx(S, s => { const cost = this.mainCost(g, s); const miss = g.missingFor(s, cost); return (miss > 0 ? 50 : 0) + (cost.includes(e?.etype) ? 20 : 0) + this.attackerValue(g, s) / 10 + (s === me.active ? 5 : 0) - (req.counters && g.hpLeft(s) <= req.counters * 10 + 20 ? 1000 : 0); }, 1);
        }
        case "candyTarget": return [0];
        case "expShareTo": return idx(S, s => this.attackerValue(g, s), 1);
        default: return idx(S, s => this.attackerValue(g, s), req.max);
      }
    }
    return [0];
  }
}
