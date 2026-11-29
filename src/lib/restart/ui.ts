import { talents, events, endings, achievements } from '../../../data/restart';
import { site } from '../../config/site';
import { escapeHtml } from '../html';
import { renderShareCard } from '../share/card';
import { shareImage } from '../share/share';
import {
  ALLOC_MAX,
  ALLOC_MIN,
  ALLOC_STEP,
  ALLOC_TOTAL,
  DEFAULT_ALLOC,
  MAX_AGE,
  TALENT_PICK,
  TALENT_POOL_SIZE,
  advanceToEvent,
  applyChoice,
  computeSummary,
  createLifeWith,
  drawPool,
  finishLife,
  previewProps,
  randomAllocation,
  stageForAge,
  stepYear,
  type CurvePoint,
  type LifeData,
  type LifeState,
  type LogEntry,
  type Props,
} from './engine';
import {
  PROP_LABELS,
  PROPS,
  STAGE_LABELS,
  type Achievement,
  type Effects,
  type Ending,
  type EventCategory,
  type GameEvent,
  type Rarity,
  type Talent,
  type YearKind,
  type YearRecord,
} from './types';

const RARITY_LABEL: Record<Rarity, string> = { common: '普通', rare: '稀有', legendary: '传说' };
const KIND_LABEL: Record<YearKind, string> = {
  birth: '降生',
  quiet: '日常',
  event: '抉择',
  milestone: '里程碑',
  accident: '意外',
  death: '终章',
};
const CATEGORY_LABEL: Record<EventCategory, string> = {
  normal: '人生抉择',
  milestone: '人生里程碑',
  accident: '突发意外',
};
const SERIES: Array<{ key: keyof CurvePoint; color: string }> = [
  { key: 'grade', color: '#b91c22' },
  { key: 'health', color: '#1e6b45' },
  { key: 'joy', color: '#1e4b8f' },
  { key: 'juan', color: '#b45309' },
];

const CODEX_KEY = 'zuotiqu-restart-codex';
const INHERIT_KEY = 'zuotiqu-restart-inherit';

interface Codex {
  endings: string[];
  achievements: string[];
  plays: number;
  bestAge: number;
  bestScore: number;
}

function readCodex(): Codex {
  try {
    const raw = localStorage.getItem(CODEX_KEY);
    if (!raw) return { endings: [], achievements: [], plays: 0, bestAge: 0, bestScore: 0 };
    const parsed = JSON.parse(raw) as Partial<Codex>;
    return {
      endings: Array.isArray(parsed.endings) ? parsed.endings : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      plays: typeof parsed.plays === 'number' && Number.isFinite(parsed.plays) ? parsed.plays : 0,
      bestAge: typeof parsed.bestAge === 'number' && Number.isFinite(parsed.bestAge) ? parsed.bestAge : 0,
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
    };
  } catch {
    return { endings: [], achievements: [], plays: 0, bestAge: 0, bestScore: 0 };
  }
}

function saveCodex(endingId: string, achIds: string[], age: number, totalScore: number): Codex {
  const cur = readCodex();
  const next: Codex = {
    endings: Array.from(new Set([...cur.endings, endingId])),
    achievements: Array.from(new Set([...cur.achievements, ...achIds])),
    plays: cur.plays + 1,
    bestAge: Math.max(cur.bestAge, age),
    bestScore: Math.max(cur.bestScore, totalScore),
  };
  try {
    localStorage.setItem(CODEX_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

function readInheritedId(): string | null {
  try {
    const id = localStorage.getItem(INHERIT_KEY);
    return id && talentById.has(id) ? id : null;
  } catch {
    return null;
  }
}

function writeInheritedId(id: string | null): void {
  try {
    if (id && talentById.has(id)) {
      localStorage.setItem(INHERIT_KEY, id);
    } else {
      localStorage.removeItem(INHERIT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

const data: LifeData = { talents, events, endings, achievements };
const talentById = new Map<string, Talent>(talents.map((t) => [t.id, t]));
const rng = () => Math.random();

function effectsText(effects: Effects): string {
  return Object.entries(effects)
    .filter(([, v]) => v)
    .map(([k, v]) => `${PROP_LABELS[k as keyof typeof PROP_LABELS]} ${(v ?? 0) > 0 ? '+' : ''}${v}`)
    .join(' · ');
}

function deltaText(delta: Partial<Record<string, number>>): string {
  const parts = Object.entries(delta)
    .filter(([, v]) => v)
    .map(([k, v]) => `${PROP_LABELS[k as keyof typeof PROP_LABELS]} ${(v ?? 0) > 0 ? '+' : ''}${v}`);
  return parts.length ? parts.join(' · ') : '';
}

function liveStatusTags(state: LifeState): string[] {
  const tags: string[] = [];
  if (state.flags.has('golden_wedding')) tags.push('金婚携手');
  else if (state.flags.has('divorced')) tags.push('和平离婚');
  else if (state.flags.has('married')) tags.push('已婚');
  else if (state.flags.has('dating')) tags.push('恋爱中');
  else if (state.age >= 22) tags.push('单身独行');

  if (state.flags.has('has_kid')) tags.push('育有子女');
  if (state.flags.has('has_house')) tags.push('安家买房');
  if (state.flags.has('startup')) tags.push('创业');
  if (state.flags.has('survived_accident')) tags.push('大难不死');
  if (state.flags.has('off_ladder')) tags.push('跳出尺子');
  return tags;
}

function statBars(state: LifeState, showPeak = true): string {
  return PROPS.map((k) => {
    const v = Math.round(state.props[k]);
    const peak = Math.round(state.highest[k]);
    return `<li class="prop-${k}">
      <span class="stat-name">${PROP_LABELS[k]}</span>
      <span class="bar" aria-hidden="true">
        <span style="width:${v}%"></span>
        ${showPeak && peak > v ? `<i class="peak-tick" style="left:${peak}%" title="历史最高 ${peak}"></i>` : ''}
      </span>
      <span class="stat-value">${v}</span>
    </li>`;
  }).join('');
}

function chronicleItemsHtml(records: YearRecord[]): string {
  return records
    .map((r) => {
      const d = r.delta ? deltaText(r.delta) : '';
      return `<li class="chronicle-item kind-${r.kind}">
        <span class="ch-age">${r.age}岁</span>
        <div class="ch-main">
          <div class="ch-meta">
            <span class="kind-pill kind-${r.kind}">${KIND_LABEL[r.kind]}</span>
            <span class="muted small">${STAGE_LABELS[r.stage]}</span>
            ${r.title ? `<strong>${escapeHtml(r.title)}</strong>` : ''}
            ${r.choiceLabel ? `<span class="tl-choice">→ ${escapeHtml(r.choiceLabel)}</span>` : ''}
          </div>
          <p class="ch-text">${escapeHtml(r.text)}</p>
          ${d ? `<p class="ch-delta">${escapeHtml(d)}</p>` : ''}
        </div>
      </li>`;
    })
    .join('');
}

function chronicleBoxHtml(state: LifeState): string {
  return `<section class="chronicle-wrap" aria-label="人生逐年档案">
    <div class="chronicle-head">
      <h3>逐年人生年表（0 → ${state.age} 岁，共 ${state.chronicle.length} 条）</h3>
      <span class="muted small">${state.lifespan ? `本局自然寿限已定于幕后 · 上限 ${MAX_AGE} 岁` : '命运仍在展开中'}</span>
    </div>
    <ol class="chronicle-box" id="life-chronicle">${chronicleItemsHtml(state.chronicle)}</ol>
  </section>`;
}

function chartSvg(curve: CurvePoint[], finalAge: number): string {
  const maxAge = Math.max(80, finalAge, ...curve.map((p) => p.age));
  const W = 700;
  const H = 275;
  const padL = 38;
  const padR = 22;
  const padT = 36;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const x = (age: number) => padL + (age / maxAge) * plotW;
  const y = (v: number) => H - padB - (v / 100) * plotH;

  const bands = [
    { a: 6, b: Math.min(18, maxAge), label: '求学' },
    { a: 18, b: Math.min(23, maxAge), label: '大学' },
    { a: 23, b: Math.min(60, maxAge), label: '职场中坚' },
    ...(maxAge > 60 ? [{ a: 60, b: maxAge, label: '晚年' }] : []),
  ]
    .filter((b) => b.b > b.a)
    .map(
      (b, idx) =>
        `<rect x="${x(b.a).toFixed(1)}" y="${padT}" width="${(x(b.b) - x(b.a)).toFixed(1)}" height="${plotH}" fill="${idx % 2 === 0 ? 'rgba(30,75,143,0.045)' : 'rgba(185,28,34,0.035)'}" />` +
        `<text x="${((x(b.a) + x(b.b)) / 2).toFixed(1)}" y="${padT + 14}" text-anchor="middle" opacity="0.68">${b.label}</text>`,
    )
    .join('');

  const lines = SERIES.map(({ key, color }) => {
    const d = curve
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.age).toFixed(1)} ${y(p[key]).toFixed(1)}`)
      .join(' ');
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.75" stroke-linejoin="round" stroke-linecap="round" />`;
  }).join('');

  const rawTicks = [0, 18, 35, 60, 80, ...(maxAge > 85 ? [maxAge] : [])].filter((a) => a <= maxAge);
  const ticks = Array.from(new Set(rawTicks))
    .map((a) => `<text x="${x(a).toFixed(1)}" y="${H - 8}" text-anchor="middle">${a}岁</text>`)
    .join('');

  const grid = [0, 25, 50, 75, 100]
    .map(
      (v) =>
        `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(120,120,120,0.22)" stroke-dasharray="${v === 50 ? '4 4' : ''}" />` +
        `<text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`,
    )
    .join('');

  const legend = SERIES.map(
    (s, i) =>
      `<g transform="translate(${padL + i * 115},10)"><rect width="12" height="12" fill="${s.color}" rx="2" /><text x="17" y="10">${PROP_LABELS[s.key as keyof typeof PROP_LABELS] ?? s.key}</text></g>`,
  ).join('');

  return `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="人生曲线图">
    ${bands}${legend}${grid}${lines}${ticks}
  </svg>`;
}

function conflictsWithPicked(t: Talent, picked: string[]): boolean {
  return picked.some(
    (id) => (t.excludes ?? []).includes(id) || (talentById.get(id)?.excludes ?? []).includes(t.id),
  );
}

function renderCodexWall(codex: Codex): string {
  const endingHtml = endings
    .map((e) => {
      const unlocked = codex.endings.includes(e.id);
      return `<li class="codex-card ${unlocked ? 'unlocked' : 'locked'}">
        <strong>${unlocked ? escapeHtml(e.title) : '？？？'}</strong>
        <span class="muted small">${unlocked ? escapeHtml(e.text) : '尚未触发该人生结局'}</span>
      </li>`;
    })
    .join('');

  const achHtml = achievements
    .map((a) => {
      const unlocked = codex.achievements.includes(a.id);
      return `<li class="codex-card ${unlocked ? 'unlocked' : 'locked'}">
        <strong>${unlocked ? `🏅 ${escapeHtml(a.name)}` : '🔒 未解锁成就'}</strong>
        <span class="muted small">${unlocked ? escapeHtml(a.description) : '继续探索人生分支解锁'}</span>
      </li>`;
    })
    .join('');

  return `<details class="codex-wall">
    <summary>展开本地图鉴墙（结局 ${codex.endings.length}/${endings.length} · 成就 ${codex.achievements.length}/${achievements.length}）</summary>
    <div class="codex-section">
      <h4>人生结局图鉴</h4>
      <ul class="codex-grid">${endingHtml}</ul>
      <h4>人生石碑成就</h4>
      <ul class="codex-grid">${achHtml}</ul>
    </div>
  </details>`;
}

function renderStartCover(codex: Codex, inheritedId: string | null): string {
  const inherited = inheritedId ? talentById.get(inheritedId) : null;
  const inheritNotice = inherited
    ? `<div class="inherit-banner">
        <div>
          <span class="tag tag-red">遗产继承已就绪</span>
          <strong>「${escapeHtml(inherited.name)}」</strong>
          <span class="muted small">—— ${escapeHtml(inherited.description)}</span>
        </div>
        <button class="btn small-toggle" type="button" data-action="clear-inherit">清除遗产</button>
      </div>`
    : '';

  return `
    <div class="start-cover">
      <div class="cover-badges">
        <span class="tag tag-red">学籍档案模拟 2.0</span>
        <span class="tag">已收录 ${talents.length} 天赋 · ${events.length} 事件 · ${endings.length} 结局 · ${achievements.length} 成就</span>
      </div>
      <h2>领一份空白学籍表，从 0 岁重开到百岁终章</h2>
      <p class="lead">
        抽选 3 个天赋并分配六维点数后，你将从 0 岁启程：经历抓周、小初高、大学恋爱、打工买房、结婚育儿、突发意外与天命随机寿限，最后生成专属生命年表与终局档案。
      </p>
      <div class="codex-bar">
        <span>本机档案统计：</span>
        <strong>已重开 ${codex.plays} 局</strong>
        <span>·</span>
        <strong>最高终年 ${codex.bestAge} 岁</strong>
        <span>·</span>
        <strong>最高总评 ${codex.bestScore} 分</strong>
        <span>·</span>
        <strong>结局 ${codex.endings.length}/${endings.length}</strong>
        <span>·</span>
        <strong>成就 ${codex.achievements.length}/${achievements.length}</strong>
      </div>
      ${inheritNotice}
      <div class="actions">
        <button class="btn btn-primary" data-action="start" type="button">领取准考证，开始重开 →</button>
      </div>
      ${renderCodexWall(codex)}
    </div>`;
}

function renderTalentStage(pool: Talent[], picked: string[], inheritedId: string | null): string {
  const full = picked.length >= TALENT_PICK;
  const cards = pool
    .map((t) => {
      const selected = picked.includes(t.id);
      const conflict = !selected && conflictsWithPicked(t, picked);
      const disabled = !selected && (full || conflict);
      const isInherited = inheritedId === t.id;
      const excludes = (t.excludes ?? []).map((id) => talentById.get(id)?.name ?? id);
      return `<li>
        <button type="button" class="pool-card rarity-${t.rarity}" data-action="pick" data-id="${escapeHtml(t.id)}"
          aria-pressed="${selected}" ${disabled ? 'disabled' : ''}>
          <div class="pool-top">
            <span class="tag ${t.rarity === 'legendary' ? 'tag-red' : ''}">${RARITY_LABEL[t.rarity]}</span>
            ${isInherited ? '<span class="tag tag-gold">遗产继承</span>' : ''}
            <span class="pick-check" aria-hidden="true">${selected ? '✓ 已选' : ''}</span>
          </div>
          <strong>${escapeHtml(t.name)}</strong>
          <span class="muted small">${escapeHtml(t.description)}</span>
          <span class="effects">${escapeHtml(effectsText(t.effects)) || '无开局属性变化'}</span>
          ${excludes.length ? `<span class="small muted">互斥：${escapeHtml(excludes.join('、'))}</span>` : ''}
          ${conflict ? '<span class="conflict">与已选天赋互斥</span>' : ''}
        </button>
      </li>`;
    })
    .join('');
  return `
    <div class="archive-head">
      <span class="tag tag-red">档案步骤 1 / 3</span>
      <h2>抽取并选定天赋</h2>
    </div>
    <p>从下面 ${pool.length} 个天赋里选 ${TALENT_PICK} 个${inheritedId ? '（上局遗产天赋已自动保留并勾选）' : ''}；互斥天赋无法兼得。</p>
    <p class="pick-status" aria-live="polite">已选 <strong>${picked.length}</strong> / ${TALENT_PICK}</p>
    <ul class="pool">${cards}</ul>
    <div class="actions">
      <button class="btn" type="button" data-action="reroll">换一批天赋 ↻</button>
      <button class="btn btn-primary" type="button" data-action="to-allocate" ${picked.length === TALENT_PICK ? '' : 'disabled'}>下一步：分配属性 →</button>
    </div>`;
}

function renderAllocStage(picked: string[], allocation: Props): string {
  const used = PROPS.reduce((s, k) => s + allocation[k], 0);
  const remaining = ALLOC_TOTAL - used;
  const preview = previewProps(data, picked, allocation);
  const rows = PROPS.map((k) => {
    const v = allocation[k];
    const canMinus = v - ALLOC_STEP >= ALLOC_MIN;
    const canPlus = v + ALLOC_STEP <= ALLOC_MAX && remaining >= ALLOC_STEP;
    const finalVal = Math.round(preview[k]);
    return `<li class="alloc-row">
      <span class="alloc-name">${PROP_LABELS[k]}</span>
      <button class="btn small-btn" type="button" data-action="alloc" data-prop="${k}" data-delta="${-ALLOC_STEP}"
        ${canMinus ? '' : 'disabled'} aria-label="${PROP_LABELS[k]}减少">−</button>
      <span class="alloc-value">${v}</span>
      <button class="btn small-btn" type="button" data-action="alloc" data-prop="${k}" data-delta="${ALLOC_STEP}"
        ${canPlus ? '' : 'disabled'} aria-label="${PROP_LABELS[k]}增加">+</button>
      <span class="alloc-bar"><i style="width:${finalVal}%"></i></span>
      <span class="alloc-final muted small">含天赋 ${finalVal}</span>
    </li>`;
  }).join('');
  return `
    <div class="archive-head">
      <span class="tag tag-red">档案步骤 2 / 3</span>
      <h2>分配初始六维点数</h2>
    </div>
    <p>六项属性点数总和固定为 ${ALLOC_TOTAL}，每项在 ${ALLOC_MIN}–${ALLOC_MAX} 之间。体质与卷度也会悄悄影响你的随机自然寿限。</p>
    <p class="budget" aria-live="polite">剩余可分配点数：<strong>${remaining}</strong></p>
    <ul class="alloc">${rows}</ul>
    <div class="actions">
      <button class="btn" type="button" data-action="back-talents">← 返回重选天赋</button>
      <button class="btn" type="button" data-action="alloc-random">随机分配</button>
      <button class="btn" type="button" data-action="alloc-default">恢复默认</button>
      <button class="btn btn-primary" type="button" data-action="confirm-birth" ${remaining === 0 ? '' : 'disabled'}>签署学籍，0岁启程 →</button>
    </div>`;
}

function renderBirth(state: LifeState): string {
  const cards = state.talents
    .map((id) => {
      const t = talentById.get(id);
      if (!t) return '';
      return `<li class="talent rarity-${t.rarity}">
        <span class="tag ${t.rarity === 'legendary' ? 'tag-red' : ''}">${RARITY_LABEL[t.rarity]}</span>
        <h3>${escapeHtml(t.name)}</h3>
        <p class="muted">${escapeHtml(t.description)}</p>
      </li>`;
    })
    .join('');
  const notes = state.notes.length
    ? `<div class="warn"><strong>天赋联动触发：</strong><ul>${state.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul></div>`
    : '';
  return `
    <div class="archive-head">
      <span class="tag tag-red">档案步骤 3 / 3</span>
      <h2>新生户籍登记完毕 · 0 岁</h2>
    </div>
    <p>你带着 ${state.talents.length} 个天赋正式来到这个世界，初始六维参数如下（已叠加天赋修正）：</p>
    <ul class="talents">${cards}</ul>
    ${notes}
    <ul class="stats">${statBars(state, false)}</ul>
    <div class="actions">
      <button class="btn" data-action="step-one" type="button">步进下一年（1岁）</button>
      <button class="btn btn-primary" data-action="next" type="button">翻开第一段人生抉择 →</button>
    </div>`;
}

function renderPlaythrough(
  state: LifeState,
  current: GameEvent | null,
  lastEntry: LogEntry | null,
  autoPlay: boolean,
  speed: 1 | 3,
): string {
  const stage = stageForAge(state.age);
  const statusTags = liveStatusTags(state)
    .map((tag) => `<span class="status-pill">${escapeHtml(tag)}</span>`)
    .join('');

  let mainCard = '';
  if (current) {
    const cat = current.category ?? 'normal';
    const options = current.options
      .map((o, i) => {
        const risk = o.deathChance ? '<span class="risk-hint">⚠️ 有意外风险</span>' : '';
        return `<button class="btn option" type="button" data-action="choose" data-index="${i}">
          <span class="omr-bubble">${String.fromCharCode(65 + i)}</span>
          <span class="option-body">
            <span>${escapeHtml(o.label)}</span>
            ${risk}
          </span>
        </button>`;
      })
      .join('');
    mainCard = `<div class="event-card cat-${cat}">
      <div class="event-head">
        <span class="tag ${cat === 'accident' ? 'tag-red' : ''}">${CATEGORY_LABEL[cat]}</span>
        <span class="muted small">${state.age} 岁 · ${STAGE_LABELS[stage]}</span>
      </div>
      <h2>${escapeHtml(current.title)}</h2>
      <p class="event-text">${escapeHtml(current.text)}</p>
      <div class="options">${options}</div>
    </div>`;
  } else if (state.dead) {
    mainCard = `<div class="event-card outcome-card death-card">
      <div class="event-head"><span class="tag tag-red">生命落幕 · 终年 ${state.age} 岁</span></div>
      <h2>${escapeHtml(state.deathCause ?? '这一局走到了尽头')}</h2>
      ${lastEntry ? `<p class="event-text">${escapeHtml(lastEntry.outcome)}</p>` : ''}
      <div class="actions">
        <button class="btn btn-primary" data-action="next" type="button">翻到终章，查看结业人生档案 →</button>
      </div>
    </div>`;
  } else {
    const latestRec = state.chronicle[state.chronicle.length - 1];
    mainCard = `<div class="event-card outcome-card">
      ${
        lastEntry
          ? `<p class="choice">抉择：<strong>${escapeHtml(lastEntry.label)}</strong></p>
             <p class="event-text">${escapeHtml(lastEntry.outcome)}</p>
             <p class="delta-pill">${escapeHtml(deltaText(lastEntry.delta) || '没有变化')}</p>`
          : `<p class="choice">流年记事 · ${state.age} 岁</p>
             <p class="event-text">${escapeHtml(latestRec?.text ?? '平平静静地走过了一年。')}</p>`
      }
      <div class="actions">
        <button class="btn" data-action="step-one" type="button">过下一年（${state.age + 1}岁）→</button>
        <button class="btn btn-primary" data-action="next" type="button">跳到下个抉择 ⏭</button>
      </div>
    </div>`;
  }

  return `
    <div class="life-top">
      <div class="age-group">
        <span class="tag tag-red">${state.age} 岁 · ${STAGE_LABELS[stage]}</span>
        <div class="status-pills">${statusTags}</div>
      </div>
      <div class="play-controls">
        <button class="btn btn-ghost small-toggle" type="button" data-action="speed-toggle">${speed}x 速度</button>
        <button class="btn btn-ghost small-toggle" type="button" data-action="auto-toggle" aria-pressed="${autoPlay}">
          ${autoPlay ? '⏸ 暂停连播' : '▶ 自动连播'}
        </button>
      </div>
    </div>
    <ul class="stats compact">${statBars(state)}</ul>
    ${mainCard}
    ${chronicleBoxHtml(state)}`;
}

function renderEnding(
  state: LifeState,
  ending: Ending,
  got: Achievement[],
  codex: Codex,
  inheritedId: string | null,
): string {
  const summary = computeSummary(state, got);
  const statusPills = summary.lifeStatusTags
    .map((tag) => `<span class="status-pill">${escapeHtml(tag)}</span>`)
    .join('');

  const peakRows = PROPS.map(
    (k) => `<div class="peak-cell">
      <span class="muted small">${PROP_LABELS[k]}</span>
      <strong>${Math.round(state.props[k])}</strong>
      <span class="muted small">最高 ${Math.round(state.highest[k])}</span>
    </div>`,
  ).join('');

  const achievementList = got.length
    ? `<h3>本局解锁成就（${got.length}）</h3><ul class="achievements">${got
        .map((a) => `<li><strong>🏅 ${escapeHtml(a.name)}</strong><span class="muted">${escapeHtml(a.description)}</span></li>`)
        .join('')}</ul>`
    : '<p class="muted">本局未触发特殊成就，换一套天赋组合再试试看。</p>';

  const inheritButtons = state.talents
    .map((id) => {
      const t = talentById.get(id);
      if (!t) return '';
      const active = inheritedId === id;
      return `<button class="btn inherit-btn" type="button" data-action="inherit" data-id="${escapeHtml(id)}" aria-pressed="${active}">
        <strong>${escapeHtml(t.name)}</strong>
        <span class="muted small">${active ? '✓ 已设为下局遗产' : '设为下局遗产'}</span>
      </button>`;
    })
    .join('');

  const ztqi = site.ztqiUrl ? `<a class="btn" href="${escapeHtml(site.ztqiUrl)}">去做一份 ZTQI 量表 →</a>` : '';

  return `
    <div class="ending-banner">
      <div class="ending-top">
        <span class="tag tag-red">结业评定 · 终年 ${state.age} 岁 · ${escapeHtml(state.deathCause ?? '走完这一生')}</span>
        <span class="muted small">图鉴：结局 ${codex.endings.length}/${endings.length} · 成就 ${codex.achievements.length}/${achievements.length}</span>
      </div>
      <div class="ending-hero">
        <div>
          <h2>${escapeHtml(ending.title)}${ending.escape ? ' <span class="stamp">跳出了题外</span>' : ''}</h2>
          <p class="event-text">${escapeHtml(ending.text)}</p>
          <div class="status-pills">${statusPills}</div>
        </div>
        <div class="rank-stamp rank-${summary.rank}">
          <span class="rank-tier">${summary.rank}</span>
          <span class="rank-score">总评 ${summary.totalScore}</span>
          <span class="rank-desc">${escapeHtml(summary.rankLabel)}</span>
        </div>
      </div>
    </div>
    <div class="peak-grid" aria-label="终局与历史峰值对照">${peakRows}</div>
    <h3>人生四维曲线（0–${Math.max(80, state.age)} 岁）</h3>
    ${chartSvg(state.curve, state.age)}
    ${achievementList}
    <section class="inherit-bar">
      <h3>选择 1 个天赋作为遗产继承到下一局</h3>
      <div class="inherit-grid">${inheritButtons}</div>
    </section>
    <div class="actions">
      <button class="btn btn-primary" data-action="share" type="button">生成人生结业分享图</button>
      <button class="btn" data-action="restart" type="button">带着遗产重开一局 ↻</button>
      ${ztqi}
    </div>
    <p class="muted status" role="status" data-status></p>
    <details class="chronicle-review">
      <summary>展开本局完整逐年年表（共 ${state.chronicle.length} 年记录）</summary>
      <ol class="chronicle-box">${chronicleItemsHtml(state.chronicle)}</ol>
    </details>`;
}

export function mountRestart(root: HTMLElement): void {
  let state: LifeState | null = null;
  let current: GameEvent | null = null;
  let lastEntry: LogEntry | null = null;
  let ending: Ending | null = null;
  let got: Achievement[] = [];
  let pool: Talent[] = [];
  let picked: string[] = [];
  let allocation: Props = { ...DEFAULT_ALLOC };
  let autoPlay = false;
  let speed: 1 | 3 = 1;
  let autoTimer: number | null = null;
  let inheritedId: string | null = readInheritedId();

  const stopAuto = () => {
    autoPlay = false;
    if (autoTimer !== null) {
      window.clearTimeout(autoTimer);
      autoTimer = null;
    }
  };

  const show = (html: string) => {
    root.innerHTML = html;
    const box = root.querySelector<HTMLElement>('#life-chronicle');
    if (box) box.scrollTop = box.scrollHeight;
  };

  const scheduleAuto = () => {
    if (!autoPlay || !state || current || state.dead) return;
    if (autoTimer !== null) window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(() => {
      if (!autoPlay || !state || current || state.dead) return;
      stepOnce(true);
    }, speed === 3 ? 180 : 550);
  };

  const toTalents = (reroll: boolean) => {
    stopAuto();
    inheritedId = readInheritedId();
    if (reroll || pool.length === 0) {
      const drawn = drawPool(talents, rng, TALENT_POOL_SIZE);
      const inherited = inheritedId ? talentById.get(inheritedId) : null;
      if (inherited) {
        pool = [inherited, ...drawn.filter((t) => t.id !== inherited.id)].slice(0, TALENT_POOL_SIZE);
        picked = [inherited.id];
      } else {
        pool = drawn;
        picked = [];
      }
    }
    show(renderTalentStage(pool, picked, inheritedId));
  };

  const toAllocate = () => {
    stopAuto();
    allocation = { ...DEFAULT_ALLOC };
    show(renderAllocStage(picked, allocation));
  };

  const start = () => {
    stopAuto();
    state = null;
    current = null;
    lastEntry = null;
    ending = null;
    toTalents(true);
  };

  const confirmBirth = () => {
    stopAuto();
    try {
      state = createLifeWith(data, { talents: [...picked], allocation: { ...allocation } });
      current = null;
      lastEntry = null;
      show(renderBirth(state));
    } catch (err) {
      show(
        `${renderAllocStage(picked, allocation)}<p class="warn">${escapeHtml(err instanceof Error ? err.message : '开局失败')}</p>`,
      );
    }
  };

  const finish = () => {
    if (!state) return;
    stopAuto();
    current = null;
    const result = finishLife(state, data);
    ending = result.ending;
    got = result.achievements;
    const summary = computeSummary(state, got);
    const codex = saveCodex(
      ending.id,
      got.map((a) => a.id),
      state.age,
      summary.totalScore,
    );
    show(renderEnding(state, ending, got, codex, inheritedId));
  };

  const stepOnce = (fromAuto = false) => {
    if (!state) return;
    if (state.dead) return finish();
    const res = stepYear(state, data, rng);
    if (res.kind === 'event') {
      current = res.event;
      lastEntry = null;
      stopAuto();
      show(renderPlaythrough(state, current, lastEntry, false, speed));
      return;
    }
    if (res.kind === 'end') {
      current = null;
      stopAuto();
      if (state.chronicle[state.chronicle.length - 1]?.kind === 'death') {
        show(renderPlaythrough(state, null, null, false, speed));
      } else {
        finish();
      }
      return;
    }
    current = null;
    lastEntry = null;
    show(renderPlaythrough(state, null, null, autoPlay, speed));
    if (fromAuto || autoPlay) scheduleAuto();
  };

  const next = () => {
    if (!state) return;
    if (state.dead) return finish();
    const ev = advanceToEvent(state, data, rng);
    if (!ev) return finish();
    current = ev;
    lastEntry = null;
    stopAuto();
    show(renderPlaythrough(state, current, null, false, speed));
  };

  const choose = (index: number) => {
    if (!state || !current) return;
    const entry = applyChoice(state, current, index, rng);
    lastEntry = entry;
    current = null;
    if (state.dead) stopAuto();
    show(renderPlaythrough(state, null, lastEntry, autoPlay, speed));
    if (autoPlay && !state.dead) scheduleAuto();
  };

  const share = async (btn: HTMLButtonElement) => {
    if (!state || !ending) return;
    const status = root.querySelector<HTMLElement>('[data-status]');
    const names = state.talents.map((id) => talentById.get(id)?.name ?? id).join('、');
    const summary = computeSummary(state, got);
    btn.disabled = true;
    try {
      const blob = await renderShareCard({
        kicker: '做题区版人生重开 · 做题区.org',
        title: `${ending.title}（终年 ${state.age} 岁 · ${summary.rank}）`,
        lines: [
          `${state.deathCause ?? '安详落幕'} · ${ending.text}`,
          `天赋：${names}`,
          `标签：${summary.lifeStatusTags.join(' / ')} · 总评 ${summary.totalScore}`,
          `分数 ${Math.round(state.props.grade)} · 快乐 ${Math.round(state.props.joy)} · 体力 ${Math.round(state.props.health)} · 卷度 ${Math.round(state.props.juan)}`,
        ],
        stamp: ending.escape ? '跳出了题外' : `${summary.rank} · ${state.age}岁`,
      });
      const outcome = await shareImage(blob, `zuotiqu-restart-${Date.now()}.png`, `做题区版人生重开：${ending.title}`);
      if (status) status.textContent = outcome === 'downloaded' ? '分享图已保存到本机。' : '';
    } catch {
      if (status) status.textContent = '分享图生成失败，请换个浏览器再试。';
    } finally {
      btn.disabled = false;
    }
  };

  root.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!target || (target as HTMLButtonElement).disabled) return;
    switch (target.dataset.action) {
      case 'clear-inherit':
        inheritedId = null;
        writeInheritedId(null);
        show(renderStartCover(readCodex(), null));
        break;
      case 'start':
      case 'restart':
        start();
        break;
      case 'pick': {
        const id = target.dataset.id ?? '';
        if (picked.includes(id)) {
          picked = picked.filter((x) => x !== id);
        } else if (picked.length < TALENT_PICK) {
          picked = [...picked, id];
        }
        show(renderTalentStage(pool, picked, inheritedId));
        break;
      }
      case 'reroll':
        toTalents(true);
        break;
      case 'to-allocate':
        if (picked.length === TALENT_PICK) toAllocate();
        break;
      case 'back-talents':
        toTalents(false);
        break;
      case 'alloc': {
        const prop = target.dataset.prop as keyof Props;
        const delta = Number(target.dataset.delta);
        allocation = { ...allocation, [prop]: allocation[prop] + delta };
        show(renderAllocStage(picked, allocation));
        break;
      }
      case 'alloc-random':
        allocation = randomAllocation(rng);
        show(renderAllocStage(picked, allocation));
        break;
      case 'alloc-default':
        allocation = { ...DEFAULT_ALLOC };
        show(renderAllocStage(picked, allocation));
        break;
      case 'confirm-birth':
        confirmBirth();
        break;
      case 'step-one':
        stepOnce(false);
        break;
      case 'next':
        next();
        break;
      case 'choose':
        choose(Number(target.dataset.index));
        break;
      case 'speed-toggle':
        speed = speed === 1 ? 3 : 1;
        if (state && !ending) show(renderPlaythrough(state, current, lastEntry, autoPlay, speed));
        break;
      case 'auto-toggle':
        autoPlay = !autoPlay;
        if (state && !ending) {
          show(renderPlaythrough(state, current, lastEntry, autoPlay, speed));
          if (autoPlay && !current && !state.dead) scheduleAuto();
          if (!autoPlay && autoTimer !== null) {
            window.clearTimeout(autoTimer);
            autoTimer = null;
          }
        }
        break;
      case 'inherit': {
        const id = target.dataset.id ?? '';
        inheritedId = inheritedId === id ? null : id;
        writeInheritedId(inheritedId);
        if (state && ending) {
          show(renderEnding(state, ending, got, readCodex(), inheritedId));
        }
        break;
      }
      case 'share':
        void share(target as HTMLButtonElement);
        break;
    }
  });

  show(renderStartCover(readCodex(), inheritedId));
}
