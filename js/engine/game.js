// 対戦エンジン本体(本家ルール準拠)… マイクラに 依存しない ので Node でも 動く
//   agent: { action(game, me, list) → 行動, choose(game, me, req) → 選んだ 番号の 配列 }
//   view : { ev(game, e) → (演出を 待つ Promise でも よい) }
import { makeRng, isMon, isBasicMon, isEvo, isEnergy, isBasicEnergy, isRule, baseName, prizeValue, TYPE_JP, STATUS_JP } from "./util.js?v=1797994318";
import { runFx, chooseCards, chooseSlots } from "./fx.js?v=1797994318";

export const REG = {
  standard: { name: "大会レギュレーション", deck: 60, copies: 4, hand: 7, prizes: 6, bench: 5, energyZone: false, points: 0, firstSupporter: false },
  half: { name: "ハーフデッキルール", deck: 30, copies: 4, hand: 7, prizes: 3, bench: 5, energyZone: false, points: 0, firstSupporter: false },
  pokepoke: { name: "ポケポケレギュレーション", deck: 20, copies: 2, hand: 5, prizes: 0, bench: 3, energyZone: true, points: 3, firstSupporter: true },
};

let UID = 1;
export class Game {
  constructor({ decks, agents, view, reg = "standard", seed, names, zoneTypes }) {
    this.R = REG[reg]; this.reg = reg;
    this.rng = makeRng(seed ?? (Date.now() & 0x7fffffff));
    this.view = view ?? { ev() { } };
    this.agents = agents;
    this.turn = 0; this.cur = 0; this.winner = -1; this.over = false; this.reason = "";
    this.stadium = null;     // { card, owner }
    this.log = [];
    this.P = [0, 1].map(i => ({
      idx: i, name: names?.[i] ?? `プレイヤー${i + 1}`,
      deck: decks[i].map(c => ({ ...c, uid: UID++ })), hand: [], discard: [], prizes: [], lostZone: [],
      active: null, bench: [], points: 0,
      zone: zoneTypes?.[i] ?? null, zoneNext: null, zoneCur: null,
      t: {}, koLastTurn: false, koThisTurn: false, prizeMinusUsed: false, mulligans: 0,
    }));
  }
  get me() { return this.P[this.cur]; }
  opp(p) { return this.P[1 - p.idx]; }
  slots(p) { return [p.active, ...p.bench].filter(Boolean); }
  say(text, extra) { this.log.push(text); return this.view.ev(this, { k: "log", text, ...extra }); }
  ev(e) { return this.view.ev(this, e); }
  flip() { return this.rng() < 0.5; }
  async coin(label = "") { const h = this.flip(); await this.ev({ k: "coin", heads: h, label }); return h; }
  shuffle(p) { this.rng.shuffle(p.deck); }

  // ── 盤面の 計算 ──
  newSlot(card, p) { return { uid: UID++, owner: p.idx, cards: [card], energy: [], tool: null, dmg: 0, st: {}, playedTurn: this.turn, evolvedTurn: -1, movedTurn: -1, f: {} }; }
  top(s) { return s.cards[s.cards.length - 1]; }
  ability(s) { const c = this.top(s); return c.ability && !this.abilityBlocked(s) ? c.ability : null; }
  abilityBlocked() { return false; }
  maxHp(s) {
    const c = this.top(s); let hp = c.hp;
    const p = this.P[s.owner];
    for (const o of this.slots(p)) { const a = this.ability(o); if (a?.teamHp && c.type === a.teamHp.t) hp += a.teamHp.v; }
    const st = this.stadium?.card.stadium;
    if (st?.hpType && [].concat(st.hpType.t).includes(c.type)) hp += st.hpType.v;
    const tl = s.tool?.tool;
    if (tl?.hpPlus && (!tl.hpType || tl.hpType === c.type)) hp += tl.hpPlus;
    return hp;
  }
  hpLeft(s) { return Math.max(0, this.maxHp(s) - s.dmg); }
  // つけている エネルギーが 出す エネルギー(1枚ずつ の 配列)
  units(s, e) {
    if (e.kind === "E") return [e.etype];
    const x = e.senergy ?? {};
    if (x.reversal) {
      const p = this.P[s.owner], o = this.opp(p);
      const myLeft = this.R.points ? (this.R.points - p.points) : p.prizes.length;
      const opLeft = this.R.points ? (this.R.points - o.points) : o.prizes.length;
      if (myLeft > opLeft && isEvo(this.top(s)) && !isRule(this.top(s))) return ["any", "any", "any"];
    }
    if (x.anyOnType && this.top(s).type === x.anyOnType) return ["any"];
    if (x.doubleOnType && this.top(s).type === x.doubleOnType) return [x.doubleOnType, x.doubleOnType];
    return x.provides ?? ["none"];
  }
  energyList(s) { return s.energy.map(e => ({ e, u: this.units(s, e) })); }
  countType(s, t) { let n = 0; for (const { u } of this.energyList(s)) for (const x of u) if (x === t || x === "any") n++; return n; }
  totalUnits(s) { return this.energyList(s).reduce((a, b) => a + b.u.length, 0); }
  // コストを 払えるか(色つきを 先に 合わせる)
  canPay(s, cost, extraUnits = []) {
    const pool = [...this.energyList(s).flatMap(x => x.u), ...extraUnits];
    const need = [...cost].sort((a, b) => (a === "none") - (b === "none"));
    const used = new Array(pool.length).fill(false);
    for (const t of need) {
      if (t === "none") continue;
      let i = pool.findIndex((u, k) => !used[k] && u === t);
      if (i < 0) i = pool.findIndex((u, k) => !used[k] && u === "any");
      if (i < 0) return false;
      used[i] = true;
    }
    const left = used.filter(x => !x).length;
    return left >= need.filter(t => t === "none").length;
  }
  // あと 何個 足りないか(AIの 目安)
  missingFor(s, cost) {
    for (let k = 0; k <= cost.length; k++) if (this.canPay(s, cost, new Array(k).fill("any"))) return k;
    return cost.length;
  }
  retreatCost(s) {
    const c = this.top(s); const p = this.P[s.owner];
    let n = c.retreat ?? 0;
    const st = this.stadium?.card.stadium;
    const a = this.ability(s);
    if (a?.freeRetreat || p.t.freeRetreat) return 0;
    if (c.stage === "たね" && this.slots(p).some(x => this.ability(x)?.teamFreeRetreatBasic)) return 0;     // 追い風
    const oa = this.opp(p).active && this.ability(this.opp(p).active);
    if (oa?.oppRetreatPlus && p.active === s) n += oa.oppRetreatPlus;                                      // 通せんぼ
    if (st?.retreatOneFree && n === 1) n = 0;
    if (st?.retreatMinusType && c.type === st.retreatMinusType.t) n -= st.retreatMinusType.v;
    if (st?.retreatPlusActive && p.active === s) n += st.retreatPlusActive;
    if (s.tool?.tool?.retreatMinus) n -= s.tool.tool.retreatMinus;
    for (const x of [p.active, ...p.bench]) { const b = x && this.ability(x); if (b?.teamRetreatMinus) n -= b.teamRetreatMinus; }     // ヤタガミ「導きの朝日」
    return Math.max(0, n);
  }
  canRetreat(p) {
    const s = p.active; if (!s || !p.bench.length || p.t.retreated) return false;
    if (s.st.sleep || s.st.paralysis) return false;
    if (s.f.noRetreatTurn === this.turn) return false;
    if (s.energy.some(e => e.senergy?.noRetreat)) return false;
    const o = this.opp(p);
    if (s.st.poison && o.active && this.ability(o.active)?.poisonLock) return false;
    return this.totalUnits(s) >= this.retreatCost(s);
  }
  isFirstTurn() { return this.turn <= 2; }   // おたがい 最初の 番
  canEvolveInto(s, card, p) {
    if (!isEvo(card)) return false;
    if (this.isFirstTurn()) return false;
    if (s.playedTurn === this.turn || s.evolvedTurn === this.turn) return false;
    return baseName(this.top(s).name) === card.from_ || this.top(s).name === card.from_;
  }
  attackUsable(s, a) {
    if (!this.canPay(s, a.cost)) return false;
    return true;
  }
  canAttack(p) {
    const s = p.active; if (!s) return false;
    if (this.turn === 1) return false;                         // 先攻の 最初の 番は ワザが 使えない
    if (s.st.sleep || s.st.paralysis) return false;
    if (s.f.cantAttackTurn === this.turn) return false;
    return true;
  }

  // ── 準備 ──
  async setup() {
    await this.ev({ k: "start" });
    for (const p of this.P) this.shuffle(p);
    // マリガン
    for (const p of this.P) {
      for (let guard = 0; guard < 50; guard++) {
        if (this.R.energyZone) {    // ポケポケ: 最初の 手札に かならず たねを 1枚
          const bi = p.deck.findIndex(isBasicMon);
          if (bi < 0) break;
          const b = p.deck.splice(bi, 1)[0]; this.shuffle(p);
          p.hand = [b, ...p.deck.splice(0, this.R.hand - 1)];
          break;
        }
        p.hand = p.deck.splice(0, this.R.hand);
        if (p.hand.some(isBasicMon)) break;
        p.mulligans++;
        await this.say(`${p.name}の 手札に たねモンスターが いない! 引きなおし(マリガン)`, { snd: "shuffle" });
        p.deck.push(...p.hand); p.hand = []; this.shuffle(p);
      }
      if (!p.hand.some(isBasicMon)) throw new Error("デッキに たねモンスターが ありません");
    }
    for (const p of this.P) {     // 相手の マリガンの 分だけ 引いて よい
      const o = this.opp(p);
      if (o.mulligans > 0 && !this.R.energyZone) {
        const yes = await this.ask(p, { kind: "yesno", title: `相手が ${o.mulligans}回 マリガンしました。カードを ${o.mulligans}枚 引きますか?` });
        if (yes[0] === 0) { const n = Math.min(o.mulligans, p.deck.length); p.hand.push(...p.deck.splice(0, n)); await this.say(`${p.name}は ${n}枚 引いた`); }
      }
    }
    // バトル場と ベンチ
    for (const p of this.P) {
      const basics = p.hand.filter(isBasicMon);
      const a = await chooseCards(this, p, basics, 1, 1, "バトル場に 出す たねモンスターを 選んでください", "setupActive");
      const card = a[0];
      p.hand.splice(p.hand.indexOf(card), 1);
      p.active = this.newSlot(card, p); p.active.playedTurn = 0;
      const rest = p.hand.filter(isBasicMon);
      if (rest.length) {
        const b = await chooseCards(this, p, rest, 0, Math.min(this.R.bench, rest.length), "ベンチに 出す たねモンスターを 選んでください(出さなくても よい)", "setupBench");
        for (const c of b) { p.hand.splice(p.hand.indexOf(c), 1); const s = this.newSlot(c, p); s.playedTurn = 0; p.bench.push(s); }
      }
    }
    for (const p of this.P) if (this.R.prizes) p.prizes = p.deck.splice(0, this.R.prizes);
    // 先攻・後攻
    const h = await this.coin("先攻・後攻");
    this.cur = h ? 0 : 1;
    await this.ev({ k: "reveal" });
    await this.say(`${this.P[this.cur].name}の 先攻!`, { snd: "turn" });
    for (const p of this.P) if (p.zone) { p.zoneNext = this.rng.pick(p.zone); }
  }

  ask(p, req) { return this.agents[p.idx].choose(this, p, req); }

  // ── 対戦の 進行 ──
  async play() {
    await this.setup();
    let firstTurn = true;
    for (let guard = 0; guard < 400 && !this.over; guard++) {
      await this.takeTurn(firstTurn);
      firstTurn = false;
      if (this.over) break;
      await this.betweenTurns();
      if (this.over) break;
      this.cur = 1 - this.cur;
    }
    if (!this.over) this.end(-1, "長すぎるので 引き分け");
    await this.ev({ k: "end", winner: this.winner, reason: this.reason });
    return this.winner;
  }

  end(w, reason) { if (this.over) return; this.over = true; this.winner = w; this.reason = reason; }

  async takeTurn() {
    this.turn++;
    const p = this.me, o = this.opp(p);
    p.t = { supporter: false, energy: false, retreated: false, stadium: false, abilityUsed: {}, stadiumAct: false, boost: [], freeRetreat: false };
    p.koLastTurn = p.koThisTurn; p.koThisTurn = false;
    await this.ev({ k: "turn", p: p.idx, turn: this.turn });
    await this.say(`${p.name}の 番(${this.turn}ターン目)`, { snd: "turn" });
    // 山札を 引く
    if (p.deck.length === 0) {
      if (!this.R.energyZone) { await this.say(`${p.name}は 山札が なくて 引けない!`); this.end(o.idx, `${p.name}の 山札切れ`); return; }
    } else {
      const c = p.deck.shift(); p.hand.push(c);
      await this.ev({ k: "draw", p: p.idx, n: 1, cards: [c] });
    }
    if (this.R.energyZone && p.hand.length > 10) { /* ポケポケ: 手札は 上限なし扱い */ }
    // ポケポケ: エネルギーゾーン
    if (this.R.energyZone) {
      if (this.turn > 1) { p.zoneCur = p.zoneNext; p.zoneNext = this.rng.pick(p.zone); }
      else p.zoneCur = null;
    }
    for (let n = 0; n < 120 && !this.over; n++) {
      const list = this.legalActions(p);
      const act = await this.agents[p.idx].action(this, p, list);
      if (!act || act.t === "end") break;
      if (!list.some(a => sameAction(a, act))) { await this.say("その 行動は できません"); continue; }
      const done = await this.doAction(p, act);
      if (this.over) return;
      await this.checkKO();
      if (this.over) return;
      if (done === "attacked") break;
    }
    // 自分の 番の 終わり
    for (const b of p.bench) {
      const v = this.ability(b)?.benchEndHealActive; const s = p.active;
      if (v && s && s.dmg > 0) { const h = Math.min(v, s.dmg); s.dmg -= h; await this.ev({ k: "heal", slot: s, v: h }); await this.say(`${this.top(b).name}の 見守り: ${this.top(s).name}の HPが ${h} 回復`); }
    }
    for (const s of this.slots(p)) {
      const h = (this.ability(s)?.endHeal ?? 0) + (s.tool?.tool?.endHeal ?? 0);
      if (h && s.dmg > 0) { const v = Math.min(h, s.dmg); s.dmg -= v; await this.ev({ k: "heal", slot: s, v }); await this.say(`${this.top(s).name}の HPが ${v} 回復`); }
    }
  }

  // ── モンスターチェック ──
  async betweenTurns() {
    for (const q of this.P) for (const s of this.slots(q)) s.koByAttack = false;
    for (const p of [this.me, this.opp(this.me)]) {
      const s = p.active; if (!s) continue;
      const nm = this.top(s).name;
      if (s.st.poison) { const v = 10 * s.st.poison; s.dmg += v; await this.ev({ k: "status_tick", slot: s, s: "poison", v }); await this.say(`${nm}は どくの ダメージを 受けた(${v})`, { snd: "poison" }); }
      if (s.st.burn) {
        s.dmg += 20; await this.ev({ k: "status_tick", slot: s, s: "burn", v: 20 }); await this.say(`${nm}は やけどの ダメージを 受けた(20)`, { snd: "burn" });
        if (await this.coin("やけど")) { delete s.st.burn; await this.say(`${nm}の やけどが 治った`); await this.ev({ k: "status", slot: s }); }
      }
      if (s.st.sleep) { if (await this.coin("ねむり")) { delete s.st.sleep; await this.say(`${nm}は 目を さました`); await this.ev({ k: "status", slot: s }); } else await this.say(`${nm}は ぐうぐう ねむっている`); }
      if (s.st.paralysis && this.turn >= s.st.paralysis) { delete s.st.paralysis; await this.say(`${nm}の マヒが 治った`); await this.ev({ k: "status", slot: s }); }
    }
    await this.checkKO();
  }

  // ── きぜつの 確認 ──
  async checkKO(attackerSlot) {
    for (let loop = 0; loop < 6 && !this.over; loop++) {
      const dead = [];
      for (const p of this.P) for (const s of this.slots(p)) if (s.dmg >= this.maxHp(s)) dead.push(s);
      if (!dead.length) break;
      for (const s of dead) await this.knockOut(s, attackerSlot);
      // 勝ち負け
      const res = this.P.map(p => this.R.points ? p.points >= this.R.points : (this.R.prizes && p.prizes.length === 0 && p.tookAny));
      const empty = this.P.map(p => !p.active && p.bench.length === 0);
      const win = [0, 1].map(i => res[i] || empty[1 - i]);
      if (win[0] && win[1]) { this.end(-1, "同時に 勝利条件(引き分け)"); return; }
      if (win[0] || win[1]) { const w = win[0] ? 0 : 1; this.end(w, res[w] ? (this.R.points ? "ポイントを 集めきった" : "サイドを すべて とった") : "相手の 場に モンスターが いなくなった"); return; }
      // 新しい バトル場(相手 → 自分の 順)
      for (const p of [this.opp(this.me), this.me]) {
        if (!p.active && p.bench.length) {
          const pick = await chooseSlots(this, p, p.bench, 1, 1, "バトル場に 出す モンスターを 選んでください", "promote");
          const s = pick[0]; p.bench.splice(p.bench.indexOf(s), 1); p.active = s; s.movedTurn = this.turn;
          await this.ev({ k: "promote", slot: s, p: p.idx });
          await this.say(`${p.name}は ${this.top(s).name}を バトル場に 出した`);
        }
      }
    }
  }
  async knockOut(s, attackerSlot) {
    const p = this.P[s.owner], o = this.opp(p);
    if (!this.slots(p).includes(s)) return;
    const top = this.top(s);
    await this.ev({ k: "ko", slot: s });
    await this.say(`${top.name}は きぜつした!`, { snd: "ko" });
    let prizes = prizeValue(top);
    if (s.energy.some(e => e.senergy?.prizeMinus) && !p.prizeMinusUsed && s.koByAttack) { prizes -= 1; p.prizeMinusUsed = true; await this.say("残光エネルギーの 力で 相手が とる 数が 1少なくなった"); }
    // 学びの腕章
    if (s.tool?.tool?.expShare && p.bench.filter(b => b !== s).length) {
      const be = s.energy.filter(isBasicEnergy);
      if (be.length) {
        const e = (await chooseCards(this, p, be, 1, 1, "つけ替える 基本エネルギー", "expShareE"))[0];
        const to = (await chooseSlots(this, p, p.bench.filter(b => b !== s), 1, 1, "つけ替える ベンチモンスター", "expShareTo"))[0];
        s.energy.splice(s.energy.indexOf(e), 1); to.energy.push(e); await this.ev({ k: "attach", slot: to, card: e });
      }
    }
    const drawTo = s.energy.find(e => e.senergy?.onKODrawTo && s.koByAttack);
    // 場から 取りのぞく
    if (p.active === s) p.active = null; else p.bench.splice(p.bench.indexOf(s), 1);
    p.discard.push(...s.cards, ...s.energy.filter(e => !e.zone), ...(s.tool ? [s.tool] : []));
    if (this.turn >= 1) { if (s.owner !== this.cur) p.koThisTurn = true; }
    // 置き土産エネルギー
    if (drawTo) { const n = Math.max(0, drawTo.senergy.onKODrawTo - p.hand.length); const d = p.deck.splice(0, n); p.hand.push(...d); if (d.length) await this.say(`置き土産エネルギー: ${p.name}は ${d.length}枚 引いた`); }
    // 相手が とる
    if (prizes > 0) await this.takePrize(o, prizes);
  }
  async takePrize(p, n) {
    if (this.R.points) { p.points += n; await this.ev({ k: "points", p: p.idx, n }); await this.say(`${p.name}は ${n}ポイント 獲得!(${p.points}/${this.R.points})`, { snd: "prize" }); return; }
    n = Math.min(n, p.prizes.length);
    if (!n) return;
    const got = p.prizes.splice(0, n); p.hand.push(...got); p.tookAny = true;
    await this.ev({ k: "prize", p: p.idx, n, cards: got });
    await this.say(`${p.name}は サイドを ${n}枚 とった(のこり ${p.prizes.length})`, { snd: "prize" });
  }

  // ── できる 行動の 一覧 ──
  legalActions(p) {
    const L = [];
    const o = this.opp(p);
    const benchMax = this.R.bench;
    const firstPlayerFirst = this.turn === 1;
    const seen = new Set();
    for (const c of p.hand) {
      const key = c.id; const dup = seen.has(key); seen.add(key);
      if (dup) continue;    // 同じ カードは 1つに まとめる
      if (isBasicMon(c) && p.bench.length < benchMax) L.push({ t: "bench", uid: c.uid });
      if (isEvo(c)) for (const s of this.slots(p)) if (this.canEvolveInto(s, c, p)) L.push({ t: "evolve", uid: c.uid, to: s.uid });
      if (isEnergy(c) && !p.t.energy && !this.R.energyZone) for (const s of this.slots(p)) L.push({ t: "attach", uid: c.uid, to: s.uid });
      if (c.kind === "I" && this.trainerOK(p, c)) L.push({ t: "item", uid: c.uid });
      if (c.kind === "S" && !p.t.supporter && !(firstPlayerFirst && !this.R.firstSupporter) && this.trainerOK(p, c)) L.push({ t: "supporter", uid: c.uid });
      if (c.kind === "T") for (const s of this.slots(p)) if (!s.tool) L.push({ t: "tool", uid: c.uid, to: s.uid });
      if (c.kind === "D" && !p.t.stadium && this.stadium?.card.name !== c.name) L.push({ t: "stadium", uid: c.uid });
    }
    if (this.R.energyZone && !p.t.energy && p.zoneCur) for (const s of this.slots(p)) L.push({ t: "zone", to: s.uid });
    for (const s of this.slots(p)) {
      const a = this.ability(s);
      if (a?.kind === "once" && !p.t.abilityUsed[s.uid] && this.needOK(p, a.need, s)) L.push({ t: "ability", from: s.uid });
      if (a?.kind === "multi" && (p.t.multi ?? 0) < 12 && this.needOK(p, a.need, s)) L.push({ t: "ability", from: s.uid });
    }
    const sa = this.stadium?.card.stadium;
    if (sa?.act && !p.t.stadiumAct && this.needOK(p, sa.actNeed, null)) L.push({ t: "stadiumAct" });
    if (this.canRetreat(p)) for (const b of p.bench) L.push({ t: "retreat", to: b.uid });
    if (this.canAttack(p)) this.top(p.active).attacks.forEach((a, i) => { if (this.attackUsable(p.active, a)) L.push({ t: "attack", i }); });
    L.push({ t: "end" });
    return L;
  }
  trainerOK(p, c) {
    if (c.cost?.discardHand && p.hand.length - 1 < c.cost.discardHand) return false;
    if (c.kind === "I" && p.itemLockTurn === this.turn) return false;      // グッズロック
    return this.needOK(p, c.need, null, c);
  }
  needOK(p, need, src, card) {
    if (!need) return true;
    const o = this.opp(p);
    for (const n of String(need).split(",")) {
      const [k, v] = n.split(":");
      const ok = {
        deck: () => p.deck.length > 0,
        damaged: () => this.slots(p).some(s => s.dmg > 0),
        damagedOrStatus: () => this.slots(p).some(s => s.dmg > 0 || Object.keys(s.st).length),
        [`damagedType`]: () => this.slots(p).some(s => s.dmg > 0 && this.top(s).type === v),
        benchSpace: () => p.bench.length < this.R.bench && p.deck.length > 0,
        oneType: () => this.slots(p).some(s => this.top(s).type === v),
        bench: () => p.bench.length > 0,
        anyBench: () => p.bench.length > 0 || o.bench.length > 0,
        oppBench: () => o.bench.length > 0,
        oppPoisoned: () => this.slots(o).some(s => s.st.poison),
        handLE4: () => p.hand.length <= 4,
        hand1: () => p.hand.length >= 1,
        hand2: () => p.hand.length >= 2,
        trashAnyEnergy: () => p.discard.some(c => isBasicEnergy(c)),
        trashBasic: () => p.bench.length < this.R.bench && p.discard.some(isBasicMon),
        trashMon: () => p.discard.some(isMon),
        trashMonOrEnergy: () => p.discard.some(c => isMon(c) || isBasicEnergy(c)),
        rareCandy: () => !this.isFirstTurn() && p.hand.some(h => h.kind === "M" && h.stage === "2進化" && this.slots(p).some(s => this.candyOK(p, s, h))),
        oppActiveEnergy: () => !!o.active && o.active.energy.length > 0,
        onBench: () => !!src && p.bench.includes(src),
        benchType: () => p.bench.some(s => this.top(s).type === v),
        handEnergy: () => p.hand.some(c => isBasicEnergy(c) && c.etype === v),
        allyKOLastTurn: () => !!p.koLastTurn,
        selfEnergy: () => !!src && this.countType(src, v) > 0,
        allyDamaged: () => this.slots(p).some(s => s.dmg > 0),
        trashEnergy: () => p.discard.some(c => isBasicEnergy(c) && c.etype === v),
      }[k];
      if (!ok) throw new Error("need が わからない: " + k);
      if (!ok()) return false;
    }
    return true;
  }
  // 成長のアメ: たねから 2進化へ(1進化の 名前を 山札の データから たどる)
  candyOK(p, s, card) {
    const t = this.top(s);
    if (!isBasicMon(t) || s.playedTurn === this.turn) return false;
    const mid = this.stage1Of(card);
    return !!mid && mid.from_ === baseName(t.name);
  }
  stage1Of(card) { return CATALOG_BY_NAME.get(card.from_) ?? null; }

  findSlot(uid) { for (const p of this.P) for (const s of this.slots(p)) if (s.uid === uid) return s; return null; }
  takeFromHand(p, uid) { const i = p.hand.findIndex(c => c.uid === uid); return i < 0 ? null : p.hand.splice(i, 1)[0]; }

  // ── 行動の 実行 ──
  async doAction(p, a) {
    const o = this.opp(p);
    switch (a.t) {
      case "bench": {
        const c = this.takeFromHand(p, a.uid); const s = this.newSlot(c, p); p.bench.push(s);
        await this.ev({ k: "bench", slot: s, p: p.idx });
        await this.say(`${p.name}は ${c.name}を ベンチに 出した`, { snd: "place" });
        const ab = this.ability(s);
        if (ab?.kind === "onBench") {
          const y = await this.ask(p, { kind: "yesno", title: `特性「${ab.name}」を 使いますか?`, tag: "onBench" });
          if (y[0] === 0) { await this.ev({ k: "ability", slot: s, name: ab.name }); await this.say(`特性「${ab.name}」!`, { snd: "ability" }); await runFx(this, ab.fx, { p, src: s }); }
        }
        return;
      }
      case "evolve": {
        const s = this.findSlot(a.to); const c = this.takeFromHand(p, a.uid);
        const before = this.top(s).name;
        s.cards.push(c); s.evolvedTurn = this.turn; s.st = {};
        await this.ev({ k: "evolve", slot: s, from: before, card: c, mega: c.mega });
        await this.say(`${before}は ${c.name}に ${c.mega ? "覚星" : "進化"}した!`, { snd: c.mega ? "mega" : "evolve" });
        await this.onEvolve(p, s);
        return;
      }
      case "attach": {
        const s = this.findSlot(a.to); const c = this.takeFromHand(p, a.uid);
        s.energy.push(c); p.t.energy = true;
        await this.ev({ k: "attach", slot: s, card: c });
        await this.say(`${this.top(s).name}に ${c.name}を つけた`, { snd: "energy" });
        if (c.senergy?.onAttachBenchSwitch && p.bench.includes(s)) {
          const y = await this.ask(p, { kind: "yesno", title: `流れ星エネルギー: ${this.top(s).name}を バトル場に 出しますか?`, tag: "starSwitch" });
          if (y[0] === 0) await this.switchActive(p, s);
        }
        await this.onAttach(p, s, true);
        if (c.senergy?.onAttachHeal && (s.dmg > 0 || Object.keys(s.st).length)) {
          const h = Math.min(c.senergy.onAttachHeal, s.dmg); s.dmg -= h; s.st = {};
          await this.ev({ k: "heal", slot: s, v: h });
          await this.say(`${c.name}: ${this.top(s).name}の HPが ${h} 回復した`, { snd: "heal" });
        }
        return;
      }
      case "zone": {
        const s = this.findSlot(a.to); const t = p.zoneCur;
        const e = { uid: UID++, id: `ZONE-${t}`, kind: "E", name: `${TYPE_JP[t]}エネルギー`, etype: t, zone: true };
        s.energy.push(e); p.t.energy = true; p.zoneCur = null;
        await this.ev({ k: "attach", slot: s, card: e });
        await this.say(`${this.top(s).name}に ${TYPE_JP[t]}エネルギーを つけた`, { snd: "energy" });
        return;
      }
      case "item": case "supporter": {
        const c = this.takeFromHand(p, a.uid);
        if (c.cost?.discardHand) {
          const d = await chooseCards(this, p, p.hand, c.cost.discardHand, c.cost.discardHand, `トラッシュする 手札を ${c.cost.discardHand}枚 選んでください`, "discardCost");
          for (const x of d) { p.hand.splice(p.hand.indexOf(x), 1); p.discard.push(x); }
        }
        if (a.t === "supporter") p.t.supporter = true;
        await this.ev({ k: "trainer", card: c, p: p.idx });
        await this.say(`${p.name}は ${c.name}を 使った`, { snd: a.t === "supporter" ? "supporter" : "item" });
        await runFx(this, c.fx ?? [], { p, card: c, src: p.active });
        p.discard.push(c);
        return;
      }
      case "tool": {
        const s = this.findSlot(a.to); const c = this.takeFromHand(p, a.uid);
        s.tool = c; await this.ev({ k: "tool", slot: s, card: c });
        await this.say(`${this.top(s).name}に ${c.name}を つけた`, { snd: "item" });
        return;
      }
      case "stadium": {
        const c = this.takeFromHand(p, a.uid);
        if (this.stadium) { this.P[this.stadium.owner].discard.push(this.stadium.card); }
        this.stadium = { card: c, owner: p.idx }; p.t.stadium = true;
        await this.ev({ k: "stadium", card: c, p: p.idx });
        await this.say(`スタジアム「${c.name}」を 出した`, { snd: "stadium" });
        return;
      }
      case "ability": {
        const s = this.findSlot(a.from); const ab = this.ability(s);
        if (ab.kind === "multi") p.t.multi = (p.t.multi ?? 0) + 1; else p.t.abilityUsed[s.uid] = true;
        await this.ev({ k: "ability", slot: s, name: ab.name });
        await this.say(`${this.top(s).name}の 特性「${ab.name}」!`, { snd: "ability" });
        await runFx(this, ab.fx, { p, src: s });
        return;
      }
      case "stadiumAct": {
        p.t.stadiumAct = true;
        const sa = this.stadium.card.stadium;
        await this.say(`スタジアム「${this.stadium.card.name}」の 効果を 使った`, { snd: "ability" });
        await runFx(this, [sa.act], { p, src: p.active });
        return;
      }
      case "retreat": {
        const s = p.active; const to = this.findSlot(a.to);
        const cost = this.retreatCost(s);
        if (cost > 0) {
          const pay = await this.payEnergy(p, s, cost, "にげるために トラッシュする エネルギーを 選んでください");
          for (const e of pay) { s.energy.splice(s.energy.indexOf(e), 1); if (!e.zone) p.discard.push(e); }
        }
        p.t.retreated = true;
        await this.say(`${this.top(s).name}は にげた`, { snd: "retreat" });
        await this.switchActive(p, to);
        return;
      }
      case "attack": return await this.attack(p, a.i);
    }
  }
  // コストの 数だけ エネルギーを 選ぶ(多すぎない ように)
  async payEnergy(p, s, cost, title) {
    const list = this.energyList(s);
    if (list.reduce((a, b) => a + b.u.length, 0) <= cost) return list.map(x => x.e);
    for (let tries = 0; tries < 5; tries++) {
      const pick = await chooseCards(this, p, list.map(x => x.e), 1, list.length, `${title}(${cost}個ぶん)`, "payEnergy", { cost, units: list.map(x => x.u.length) });
      const sum = pick.reduce((a, e) => a + this.units(s, e).length, 0);
      if (sum >= cost) return pick;
    }
    // 足りない 選び方が 続いたら 自動で 選ぶ
    const out = []; let sum = 0;
    for (const x of [...list].sort((a, b) => a.u.length - b.u.length)) { if (sum >= cost) break; out.push(x.e); sum += x.u.length; }
    return out;
  }
  async switchActive(p, toSlot) {
    const old = p.active;
    if (!old || !toSlot || old === toSlot) return;
    p.bench.splice(p.bench.indexOf(toSlot), 1);
    p.bench.push(old); old.st = {};
    p.active = toSlot; toSlot.movedTurn = this.turn;
    await this.ev({ k: "switch", p: p.idx, active: toSlot, bench: old });
  }

  // 進化したときの 特性
  async onEvolve(p, s) {
    const ab = this.ability(s);
    if (ab?.kind !== "onEvolve") return;
    const y = await this.ask(p, { kind: "yesno", title: `特性「${ab.name}」を 使いますか?`, tag: "onEvolve" });
    if (y[0] !== 0) return;
    await this.ev({ k: "ability", slot: s, name: ab.name }); await this.say(`${this.top(s).name}の 特性「${ab.name}」!`, { snd: "ability" });
    await runFx(this, ab.fx, { p, src: s });
    await this.checkKO();
  }
  // エネルギーが ついたときの 特性(fromHand = 手札から つけた)
  async onAttach(p, s, fromHand) {
    const x = this.ability(s)?.onAttachEnergy; if (!x) return;
    const o = this.opp(p);
    if (x.counters && fromHand && o.active && this.cur === p.idx) {
      o.active.dmg += 10 * x.counters; await this.ev({ k: "damage", slot: o.active, v: 10 * x.counters });
      await this.say(`${this.ability(s).name}! ${this.top(o.active).name}に ダメカンを ${x.counters}個`, { snd: "hit" });
    }
    if (x.heal && s.dmg > 0) { const h = Math.min(x.heal, s.dmg); s.dmg -= h; await this.ev({ k: "heal", slot: s, v: h }); await this.say(`${this.ability(s).name}: ${this.top(s).name}の HPが ${h} 回復`, { snd: "heal" }); }
  }
  // ── ワザ ──
  async attack(p, i) {
    const o = this.opp(p);
    const s = p.active, d = o.active;
    const a = this.top(s).attacks[i];
    const nm = this.top(s).name;
    await this.ev({ k: "attack_start", slot: s, atk: a, target: d });
    await this.say(`${nm}の ${a.name}!`, { snd: "attack" });
    if (s.st.confusion) {
      if (!(await this.coin("こんらん"))) {
        s.dmg += 30; await this.ev({ k: "damage", slot: s, v: 30, self: true });
        await this.say(`${nm}は こんらんして 自分を 攻撃した(30)`, { snd: "hit" });
        return "attacked";
      }
    }
    const ctx = { p, o, src: s, def: d, atk: a, base: a.dmg, plus: 0, fail: false, mult: null, after: [] };
    // ダメージ前の 効果(追加ダメージ・コイン・失敗)
    await runFx(this, a.fx, ctx, "before");
    if (ctx.fail) { await this.say("しかし うまく いかなかった!"); return "attacked"; }
    let dmg = (ctx.mult ?? ctx.base) + ctx.plus;
    const hasDamage = a.dmg > 0 || ctx.plus > 0 || ctx.mult !== null;
    if (hasDamage && d) {
      const v = this.calcDamage(p, s, d, dmg);
      await this.dealAttackDamage(p, s, d, v);
    }
    // ダメージ後の 効果
    await runFx(this, a.fx, ctx, "after");
    await this.checkKO(s);
    return "attacked";
  }
  // バトル場への ワザの ダメージ計算(弱点・抵抗力・増減)
  calcDamage(p, s, d, dmg, opts = {}) {
    const atk = this.top(s), def = this.top(d);
    const ab = this.ability(s);
    if (dmg <= 0) return 0;
    if (ab?.dmgOut) dmg += ab.dmgOut;
    if (ab?.dmgOutHalf && this.hpLeft(s) * 2 <= this.maxHp(s)) dmg += ab.dmgOutHalf;
    if (ab?.dmgOutEx && isRule(def)) dmg += ab.dmgOutEx;
    const tl = s.tool?.tool;
    if (tl?.dmgOutEx && isRule(def)) dmg += tl.dmgOutEx;
    if (tl?.dmgOut) dmg += tl.dmgOut;
    for (const e of s.energy) if (e.senergy?.dmgOnType && atk.type === e.senergy.dmgOnType.t) dmg += e.senergy.dmgOnType.v;
    if (tl?.dmgOutType && atk.type === tl.dmgOutType.t) dmg += tl.dmgOutType.v;
    const st = this.stadium?.card.stadium;
    if (st?.dmgType && st.dmgType.t.includes(atk.type)) dmg += st.dmgType.v;
    for (const b of p.t.boost ?? []) { if (b.t && atk.type !== b.t) continue; if (b.ex && !isRule(def)) continue; dmg += b.v; }
    if (s.f.weakenTurn === this.turn) dmg -= s.f.weakenV ?? 0;
    // 弱点・抵抗力
    const noWeak = !isRule(def) && d.energy.some(e => e.senergy?.noWeakness);
    if (def.weak && def.weak === atk.type && !noWeak) dmg *= 2;
    if (def.resist && def.resist === atk.type) dmg -= 30;
    // 受ける 側の 軽減
    const dab = this.ability(d);
    if (dab?.reduce) dmg -= dab.reduce;
    if (dab?.reduceNonType && atk.type !== dab.reduceNonType.t) dmg -= dab.reduceNonType.v;
    const q = this.P[d.owner];
    for (const o of this.slots(q)) {
      const oa = this.ability(o);
      if (oa?.teamReduce && def.type === oa.teamReduce.t) dmg -= oa.teamReduce.v;
      if (oa?.oppAtkDown) dmg -= oa.oppAtkDown;
      if (oa?.benchGuard && q.bench.includes(o) && def.type === oa.benchGuard.t) dmg -= oa.benchGuard.v;
    }
    if (d.f.guardTurn === this.turn) dmg -= d.f.guardV ?? 0;
    if (q.guardTurn === this.turn) dmg -= q.guardV ?? 0;
    if (d.tool?.tool?.reduceFromRule && isRule(atk)) dmg -= d.tool.tool.reduceFromRule;
    if (d.tool?.tool?.reduceIfType && def.type === d.tool.tool.reduceIfType.t) dmg -= d.tool.tool.reduceIfType.v;
    if (d.f.immuneTurn === this.turn && atk.type === d.f.immuneType) dmg = 0;
    return Math.max(0, dmg);
  }
  async dealAttackDamage(p, s, d, v) {
    const before = d.dmg;
    if (v > 0 && before === 0 && d.tool?.tool?.focusSash && before + v >= this.maxHp(d)) {
      d.dmg = this.maxHp(d) - 10;
      await this.ev({ k: "damage", slot: d, v: d.dmg - before });
      await this.say(`${this.top(d).name}は 命綱で もちこたえた!`);
      const t = d.tool; d.tool = null; this.P[d.owner].discard.push(t); await this.ev({ k: "tool", slot: d, card: null });
    } else if (v > 0 && before === 0 && this.ability(d)?.sturdy && v >= this.maxHp(d)) {
      d.dmg = this.maxHp(d) - 10;
      await this.ev({ k: "damage", slot: d, v: d.dmg });
      await this.say(`${this.top(d).name}は ${this.ability(d).name ?? "特性"}で もちこたえた!`, { snd: "hit" });
    } else {
      d.dmg += v;
      await this.ev({ k: "damage", slot: d, v, weak: this.top(d).weak === this.top(s).type });
      if (v > 0) await this.say(`${this.top(d).name}に ${v}ダメージ!`, { snd: "hit" });
      else await this.say(`${this.top(d).name}は ダメージを 受けなかった`);
    }
    if (v > 0) {
      d.koByAttack = true;
      // バトル場で ダメージを 受けた とき(特性・どうぐ)
      const hit = [this.ability(d)?.onHitActive, d.tool?.tool?.onHitActive, ...d.energy.map(e => e.senergy?.onHitActive)].filter(Boolean);
      for (const h of hit) {
        if (h.counters) { s.dmg += 10 * h.counters; await this.ev({ k: "damage", slot: s, v: 10 * h.counters }); await this.say(`反撃! ${this.top(s).name}に ダメカンを ${h.counters}個`, { snd: "hit" }); }
        if (h.status) await this.addStatus(s, h.status);
      }
      if (d.dmg >= this.maxHp(d)) {
        const ko = this.ability(d)?.onKO;
        if (ko?.counters) { s.dmg += 10 * ko.counters; await this.ev({ k: "damage", slot: s, v: 10 * ko.counters }); await this.say(`燃える赤星! ${this.top(s).name}に ダメカンを ${ko.counters}個`, { snd: "hit" }); }
      }
    }
  }
  async addStatus(s, k, opt = {}) {
    if (!s || !this.slots(this.P[s.owner]).includes(s)) return;
    if (this.P[s.owner].active !== s) return;       // 特殊状態は バトル場だけ
    const ab = this.ability(s);
    if (ab?.noStatus) { await this.say(`${this.top(s).name}は 特殊状態に ならない`); return; }
    if (k === "poison") for (const o of this.slots(this.P[s.owner])) { const oa = this.ability(o); if (oa?.teamNoPoison && this.top(s).type === oa.teamNoPoison) { await this.say(`${this.top(s).name}は どくに ならない`); return; } }
    if (["sleep", "paralysis", "confusion"].includes(k)) { delete s.st.sleep; delete s.st.paralysis; delete s.st.confusion; }
    if (k === "poison") s.st.poison = Math.max(s.st.poison ?? 0, opt.n ?? 1);
    else if (k === "paralysis") s.st.paralysis = this.turn + 1;
    else s.st[k] = true;
    await this.ev({ k: "status", slot: s, add: k });
    await this.say(`${this.top(s).name}は ${STATUS_JP[k]}に なった!`, { snd: k });
  }
}

// 行動が 同じか(一覧に あるか)
export function sameAction(a, b) {
  if (a.t !== b.t) return false;
  for (const k of ["uid", "to", "from", "i"]) if ((a[k] ?? null) !== (b[k] ?? null)) return false;
  return true;
}

// 2進化 → 1進化 を さがす ための 名前の 一覧(cards.js から 設定)
export const CATALOG_BY_NAME = new Map();
export function setCatalog(cards) {
  for (const c of cards) if (c.kind === "M" && c.stage === "1進化" && !CATALOG_BY_NAME.has(baseName(c.name))) CATALOG_BY_NAME.set(baseName(c.name), c);
}
