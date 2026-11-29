import type { Rng } from '../rng';
import { pickYearlyBeat } from '../../../data/restart/yearly';
import {
  PROPS,
  PROP_LABELS,
  STAGE_AGES,
  type Achievement,
  type Condition,
  type Effects,
  type Ending,
  type GameEvent,
  type PropKey,
  type Rarity,
  type Stage,
  type Talent,
  type YearRecord,
} from './types';

export type Props = Record<PropKey, number>;

export interface LifeData {
  talents: Talent[];
  events: GameEvent[];
  endings: Ending[];
  achievements: Achievement[];
}

export interface LogEntry {
  age: number;
  title: string;
  text: string;
  label: string;
  outcome: string;
  delta: Effects;
}

export interface CurvePoint {
  age: number;
  grade: number;
  health: number;
  joy: number;
  juan: number;
}

export interface LifeState {
  age: number;
  lifespan: number | null;
  props: Props;
  highest: Props;
  talents: string[];
  notes: string[];
  flags: Set<string>;
  fired: Set<string>;
  log: LogEntry[];
  chronicle: YearRecord[];
  curve: CurvePoint[];
  dead: boolean;
  deathCause: string | null;
}

export interface LifeResult {
  state: LifeState;
  ending: Ending;
  achievements: Achievement[];
}

export interface BirthChoice {
  talents: string[];
  allocation: Props;
}

export type StepResult =
  | { kind: 'event'; event: GameEvent }
  | { kind: 'year'; record: YearRecord }
  | { kind: 'end' };

export interface LifeSummary {
  totalScore: number;
  rank: 'SSR' | 'SR' | 'R' | 'N';
  rankLabel: string;
  lifeStatusTags: string[];
}

export const MAX_AGE = 105;
export const EVENT_CHANCE = 0.52;
export const TALENT_POOL_SIZE = 10;
export const TALENT_PICK = 3;
export const ALLOC_TOTAL = 300;
export const ALLOC_MIN = 10;
export const ALLOC_MAX = 70;
export const ALLOC_STEP = 5;
export const DEFAULT_ALLOC: Props = { grade: 50, health: 70, family: 50, joy: 60, network: 40, juan: 30 };

const RARITY_WEIGHT: Record<Rarity, number> = { common: 60, rare: 30, legendary: 10 };
const KEY_AGES = new Set([0, 6, 12, 15, 18, 22, 26, 30, 60]);

function clamp(v: number): number {
  return Math.max(0, Math.min(100, v));
}

export function stageForAge(age: number): Stage {
  for (const [stage, [lo, hi]] of Object.entries(STAGE_AGES) as Array<[Stage, [number, number]]>) {
    if (age >= lo && age <= hi) return stage;
  }
  return 'later';
}

function updateHighest(state: LifeState): void {
  for (const k of PROPS) {
    if (state.props[k] > state.highest[k]) state.highest[k] = state.props[k];
  }
}

function applyEffects(state: LifeState, effects: Effects | undefined): void {
  if (!effects) return;
  for (const key of PROPS) {
    const delta = effects[key];
    if (delta) state.props[key] = clamp(state.props[key] + delta);
  }
  updateHighest(state);
}

export function evalCondition(c: Condition, state: Pick<LifeState, 'props' | 'flags' | 'talents'>): boolean {
  if ('prop' in c) {
    const v = state.props[c.prop];
    return c.op === '>=' ? v >= c.value : v <= c.value;
  }
  if ('flag' in c) return state.flags.has(c.flag);
  if ('talent' in c) return state.talents.includes(c.talent);
  if ('all' in c) return c.all.every((x) => evalCondition(x, state));
  if ('any' in c) return c.any.some((x) => evalCondition(x, state));
  return !evalCondition(c.not, state);
}

function pickWeighted<T>(items: T[], weightOf: (item: T) => number, rng: Rng): T | null {
  if (items.length === 0) return null;
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  let r = rng() * total;
  for (const item of items) {
    r -= weightOf(item);
    if (r < 0) return item;
  }
  return items[items.length - 1];
}

export function drawPool(pool: Talent[], rng: Rng, size = TALENT_POOL_SIZE): Talent[] {
  const out: Talent[] = [];
  let candidates = [...pool];
  while (out.length < size && candidates.length > 0) {
    const pick = pickWeighted(candidates, (t) => RARITY_WEIGHT[t.rarity], rng);
    if (!pick) break;
    out.push(pick);
    candidates = candidates.filter((t) => t.id !== pick.id);
  }
  return out;
}

export function drawTalents(pool: Talent[], rng: Rng, count = TALENT_PICK): Talent[] {
  const chosen: Talent[] = [];
  let candidates = [...pool];
  while (chosen.length < count && candidates.length > 0) {
    const pick = pickWeighted(candidates, (t) => RARITY_WEIGHT[t.rarity], rng);
    if (!pick) break;
    chosen.push(pick);
    candidates = candidates.filter(
      (t) =>
        t.id !== pick.id &&
        !(pick.excludes ?? []).includes(t.id) &&
        !(t.excludes ?? []).includes(pick.id),
    );
  }
  return chosen;
}

export function talentPickError(ids: string[], data: LifeData): string | null {
  if (ids.length !== TALENT_PICK) return `请选择恰好 ${TALENT_PICK} 个天赋`;
  if (new Set(ids).size !== ids.length) return '天赋不能重复选择';
  const byId = new Map(data.talents.map((t) => [t.id, t]));
  for (const id of ids) {
    const t = byId.get(id);
    if (!t) return `未知天赋 ${id}`;
    for (const other of ids) {
      if (other !== id && (t.excludes ?? []).includes(other)) {
        return `「${t.name}」与「${byId.get(other)?.name ?? other}」互斥，不能同时选择`;
      }
    }
  }
  return null;
}

export function allocationError(alloc: Props): string | null {
  for (const k of PROPS) {
    const v = alloc[k];
    if (!Number.isFinite(v) || v < ALLOC_MIN || v > ALLOC_MAX) {
      return `${PROP_LABELS[k]}应在 ${ALLOC_MIN}–${ALLOC_MAX} 之间`;
    }
  }
  const sum = PROPS.reduce((s, k) => s + alloc[k], 0);
  if (sum !== ALLOC_TOTAL) return `六项点数之和应为 ${ALLOC_TOTAL}，当前为 ${sum}`;
  return null;
}

export function randomAllocation(rng: Rng): Props {
  const alloc = Object.fromEntries(PROPS.map((k) => [k, ALLOC_MIN])) as Props;
  let remaining = ALLOC_TOTAL - ALLOC_MIN * PROPS.length;
  while (remaining >= ALLOC_STEP) {
    const open = PROPS.filter((k) => alloc[k] + ALLOC_STEP <= ALLOC_MAX);
    if (open.length === 0) break;
    const k = open[Math.floor(rng() * open.length)];
    alloc[k] += ALLOC_STEP;
    remaining -= ALLOC_STEP;
  }
  return alloc;
}

function computeBirth(data: LifeData, talentIds: string[], allocation: Props): LifeState {
  const props = { ...allocation };
  const state: LifeState = {
    age: 0,
    lifespan: null,
    props,
    highest: { ...props },
    talents: [...talentIds],
    notes: [],
    flags: new Set(),
    fired: new Set(),
    log: [],
    chronicle: [],
    curve: [],
    dead: false,
    deathCause: null,
  };
  const drawn = talentIds
    .map((id) => data.talents.find((t) => t.id === id))
    .filter((t): t is Talent => Boolean(t));
  for (const t of drawn) applyEffects(state, t.effects);

  const ids = new Set(talentIds);
  const seen = new Set<string>();
  for (const t of drawn) {
    for (const syn of t.synergies ?? []) {
      if (!ids.has(syn.with)) continue;
      const key = [t.id, syn.with].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      applyEffects(state, syn.effects);
      state.notes.push(syn.text);
    }
  }
  state.highest = { ...state.props };
  state.chronicle.push({
    age: 0,
    stage: 'infancy',
    title: '降生',
    text: `0 岁：你带着 ${drawn.map((t) => `「${t.name}」`).join('、')} 来到这个世界，哭声比医院走廊的早班铃还响亮。`,
    kind: 'birth',
  });
  recordCurve(state);
  return state;
}

export function previewProps(data: LifeData, talentIds: string[], allocation: Props): Props {
  return computeBirth(data, talentIds, allocation).props;
}

export function createLifeWith(data: LifeData, choice: BirthChoice): LifeState {
  const error = talentPickError(choice.talents, data) ?? allocationError(choice.allocation);
  if (error) throw new Error(error);
  return computeBirth(data, choice.talents, choice.allocation);
}

export function createLife(data: LifeData, rng: Rng): LifeState {
  const drawn = drawTalents(data.talents, rng, TALENT_PICK);
  return createLifeWith(data, {
    talents: drawn.map((t) => t.id),
    allocation: randomAllocation(rng),
  });
}

function recordCurve(state: LifeState): void {
  state.curve.push({
    age: state.age,
    grade: state.props.grade,
    health: state.props.health,
    joy: state.props.joy,
    juan: state.props.juan,
  });
}

function computeLifespan(state: LifeState, rng: Rng): number {
  const base = 71;
  const healthMod = (state.props.health - 55) * 0.25;
  const familyMod = (state.props.family - 50) * 0.08;
  const juanMod = (state.props.juan - 40) * 0.12;
  const geneMod =
    (state.talents.includes('longevity_gene') ? 14 : 0) +
    (state.talents.includes('iron_stomach') ? 4 : 0);
  const spread = (rng() - 0.45) * 34;
  return Math.max(54, Math.min(MAX_AGE, Math.round(base + healthMod + familyMod - juanMod + geneMod + spread)));
}

function drift(state: LifeState): void {
  if (state.props.juan >= 65) {
    applyEffects(state, { joy: -1, health: -1 });
  }
  if (state.props.juan <= 20) {
    applyEffects(state, { joy: 1 });
  }
  if (state.age >= 70 && state.age % 2 === 0 && state.props.health > 28) {
    applyEffects(state, { health: -1 });
  }
}

function eligibleEvents(data: LifeData, state: LifeState): GameEvent[] {
  return data.events.filter(
    (e) =>
      state.age >= e.ageMin &&
      state.age <= e.ageMax &&
      !(e.once !== false && state.fired.has(e.id)) &&
      (!e.when || evalCondition(e.when, state)),
  );
}

export function stepYear(state: LifeState, data: LifeData, rng: Rng): StepResult {
  if (state.lifespan === null) {
    state.lifespan = computeLifespan(state, rng);
  }
  if (state.dead || state.age >= MAX_AGE) {
    return { kind: 'end' };
  }

  state.age += 1;
  drift(state);
  recordCurve(state);

  if (state.age >= 100) state.flags.add('centenarian');

  if (state.props.health <= 0) {
    state.dead = true;
    state.deathCause = '积劳成疾，身体彻底亮起了红灯';
    const rec: YearRecord = {
      age: state.age,
      stage: stageForAge(state.age),
      title: '提前交卷',
      text: state.deathCause,
      kind: 'death',
    };
    state.chronicle.push(rec);
    return { kind: 'end' };
  }

  if (state.age >= state.lifespan) {
    state.dead = true;
    state.deathCause = state.age >= 95 ? '百岁高龄，安详睡去' : '寿终正寝，走完了这一生';
    const rec: YearRecord = {
      age: state.age,
      stage: stageForAge(state.age),
      title: '人生终章',
      text: `${state.age} 岁：${state.deathCause}。`,
      kind: 'death',
    };
    state.chronicle.push(rec);
    return { kind: 'end' };
  }

  const chance = KEY_AGES.has(state.age) ? 0.85 : EVENT_CHANCE;
  if (rng() < chance) {
    const pick = pickWeighted(eligibleEvents(data, state), (e) => e.weight, rng);
    if (pick) return { kind: 'event', event: pick };
  }

  const stage = stageForAge(state.age);
  const beat = pickYearlyBeat({ age: state.age, stage, flags: state.flags, props: state.props }, rng);
  applyEffects(state, beat.effects);
  const rec: YearRecord = {
    age: state.age,
    stage,
    text: beat.text,
    delta: beat.effects,
    kind: beat.kind,
  };
  state.chronicle.push(rec);
  return { kind: 'year', record: rec };
}

export function advanceToEvent(state: LifeState, data: LifeData, rng: Rng): GameEvent | null {
  while (!state.dead && state.age < MAX_AGE) {
    const res = stepYear(state, data, rng);
    if (res.kind === 'event') return res.event;
    if (res.kind === 'end') return null;
  }
  return null;
}

export function applyChoice(state: LifeState, event: GameEvent, optionIndex: number, rng?: Rng): LogEntry {
  const option = event.options[optionIndex];
  if (!option) throw new Error(`Invalid option ${optionIndex} for event ${event.id}`);
  applyEffects(state, option.effects);
  for (const f of option.setFlags ?? []) state.flags.add(f);
  for (const f of option.clearFlags ?? []) state.flags.delete(f);
  state.fired.add(event.id);
  const entry: LogEntry = {
    age: state.age,
    title: event.title,
    text: event.text,
    label: option.label,
    outcome: option.outcome,
    delta: option.effects ?? {},
  };
  state.log.push(entry);
  state.chronicle.push({
    age: state.age,
    stage: stageForAge(state.age),
    title: event.title,
    text: option.outcome,
    choiceLabel: option.label,
    delta: option.effects,
    kind: event.category === 'accident' ? 'accident' : event.category === 'milestone' ? 'milestone' : 'event',
  });

  if (option.deathChance && option.deathChance > 0) {
    const roll = rng ? rng() : ((state.age * 37 + optionIndex * 19 + state.log.length * 11) % 100) / 100;
    const adjusted = state.talents.includes('accident_insurance') ? option.deathChance * 0.45 : option.deathChance;
    if (roll < adjusted) {
      state.dead = true;
      state.deathCause = option.deathCause ?? '突发意外，人生提前画上句号';
      state.chronicle.push({
        age: state.age,
        stage: stageForAge(state.age),
        title: '突发意外',
        text: `${state.age} 岁：${state.deathCause}。`,
        kind: 'death',
      });
    }
  }

  if (!state.dead && state.props.health <= 0) {
    state.dead = true;
    state.deathCause = '体力归零，身体先一步停下来了';
    state.chronicle.push({
      age: state.age,
      stage: stageForAge(state.age),
      title: '提前交卷',
      text: state.deathCause,
      kind: 'death',
    });
  }
  return entry;
}

export function finishLife(state: LifeState, data: LifeData): { ending: Ending; achievements: Achievement[] } {
  if (state.dead) state.flags.add('dead');
  const ordered = [...data.endings].sort((a, b) => b.priority - a.priority);
  const ending = ordered.find((e) => evalCondition(e.when, state));
  if (!ending) throw new Error('No ending matched; add a fallback ending');
  const achievements = data.achievements.filter((a) => evalCondition(a.when, state));
  return { ending, achievements };
}

export function computeSummary(state: LifeState, got: Achievement[]): LifeSummary {
  const peakSum =
    state.highest.grade +
    state.highest.health +
    state.highest.family +
    state.highest.joy +
    state.highest.network;
  const totalScore = Math.round(peakSum * 1.4 + state.age * 2.2 + got.length * 18);

  let rank: LifeSummary['rank'] = 'N';
  let rankLabel = '平平淡淡也是真';
  if (totalScore >= 820) {
    rank = 'SSR';
    rankLabel = '传奇阅历 · 超越考纲的一生';
  } else if (totalScore >= 680) {
    rank = 'SR';
    rankLabel = '精彩人生 · 活出了自己的节奏';
  } else if (totalScore >= 540) {
    rank = 'R';
    rankLabel = '有笑有泪 · 真实走过这一遭';
  }

  const tags: string[] = [];
  if (state.flags.has('golden_wedding')) tags.push('金婚携手');
  else if (state.flags.has('divorced')) tags.push('和平离婚');
  else if (state.flags.has('married')) tags.push('已婚');
  else if (state.flags.has('dating')) tags.push('恋爱经历');
  else tags.push('独行一路');

  if (state.flags.has('has_kid')) tags.push('育有子女');
  if (state.flags.has('has_house')) tags.push('安家买房');
  if (state.flags.has('startup')) tags.push('自负盈亏创业者');
  if (state.flags.has('survived_accident')) tags.push('大难不死');
  if (state.flags.has('off_ladder')) tags.push('跳出尺子');
  if (state.age >= 100) tags.push('百岁老人');
  else if (state.age >= 60) tags.push('顺利退休');

  return { totalScore, rank, rankLabel, lifeStatusTags: tags };
}

export function runLife(
  data: LifeData,
  rng: Rng,
  choose: (event: GameEvent, rng: Rng) => number = (event, r) => Math.floor(r() * event.options.length),
): LifeResult {
  const state = createLife(data, rng);
  let guard = 0;
  let event = advanceToEvent(state, data, rng);
  while (event) {
    applyChoice(state, event, choose(event, rng), rng);
    event = advanceToEvent(state, data, rng);
    if (++guard > 1000) throw new Error('Life loop guard exceeded');
  }
  const { ending, achievements } = finishLife(state, data);
  return { state, ending, achievements };
}
