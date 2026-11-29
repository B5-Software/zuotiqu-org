import { describe, expect, it } from 'vitest';
import { achievements } from '../data/restart/achievements';
import { endings } from '../data/restart/endings';
import { events } from '../data/restart/events';
import { talents } from '../data/restart/talents';
import {
  applyChoice,
  computeSummary,
  createLifeWith,
  DEFAULT_ALLOC,
  finishLife,
  MAX_AGE,
  stepYear,
  type LifeData,
} from '../src/lib/restart/engine';
import { createRng } from '../src/lib/rng';

const data: LifeData = { talents, events, endings, achievements };

describe('人生重开升级机制（随机寿命 / 逐年年表 / 事故与人生评价）', () => {
  it('stepYear 从 0 岁逐年推进直到终章，并生成完整 chronicle 记录', () => {
    const state = createLifeWith(data, {
      talents: ['longevity_gene', 'early_riser', 'romance_magnet'],
      allocation: { ...DEFAULT_ALLOC },
    });
    expect(state.age).toBe(0);
    expect(state.chronicle).toHaveLength(1);
    expect(state.chronicle[0].kind).toBe('birth');

    const rng = createRng(202607);
    let guard = 0;
    while (!state.dead && guard <= MAX_AGE + 2) {
      const step = stepYear(state, data, rng);
      if (step.kind === 'event') {
        applyChoice(state, step.event, 0, rng);
      } else if (step.kind === 'end') {
        break;
      }
      guard++;
    }

    expect(state.dead).toBe(true);
    expect(state.lifespan).not.toBeNull();
    expect(state.age).toBeGreaterThanOrEqual(1);
    expect(state.age).toBeLessThanOrEqual(MAX_AGE);
    expect(state.deathCause).toBeTruthy();
    expect(state.chronicle.length).toBeGreaterThanOrEqual(10);
    expect(state.chronicle[state.chronicle.length - 1].kind).toBe('death');
  });

  it('随机寿命存在波动且长寿基因能显著拉高平均寿命', () => {
    let sumNormal = 0;
    let sumLong = 0;
    let maxNormal = 0;
    let maxLong = 0;
    const minNormal = { value: 999 };
    const rngA = createRng(101);
    const rngB = createRng(101);

    for (let i = 0; i < 80; i++) {
      const a = createLifeWith(data, {
        talents: ['clean_notes', 'noon_nap', 'kind_neighbor'],
        allocation: { ...DEFAULT_ALLOC },
      });
      while (!a.dead && a.age < MAX_AGE) {
        const s = stepYear(a, data, rngA);
        if (s.kind === 'event') applyChoice(a, s.event, 0, rngA);
        else if (s.kind === 'end') break;
      }
      sumNormal += a.age;
      if (a.age > maxNormal) maxNormal = a.age;
      if (a.age < minNormal.value) minNormal.value = a.age;

      const b = createLifeWith(data, {
        talents: ['longevity_gene', 'iron_stomach', 'mood_stabilizer'],
        allocation: { grade: 40, health: 70, family: 65, network: 40, joy: 65, juan: 20 },
      });
      while (!b.dead && b.age < MAX_AGE) {
        const s = stepYear(b, data, rngB);
        if (s.kind === 'event') applyChoice(b, s.event, 0, rngB);
        else if (s.kind === 'end') break;
      }
      sumLong += b.age;
      if (b.age > maxLong) maxLong = b.age;
    }

    expect(maxNormal).toBeGreaterThan(minNormal.value);
    expect(sumLong / 80).toBeGreaterThan(sumNormal / 80);
    expect(maxLong).toBeGreaterThanOrEqual(85);
  });

  it('事故致死概率按随机数触发，且「意外险护体」能降低风险', () => {
    const riskEvent = events.find((e) => e.options.some((o) => (o.deathChance ?? 0) > 0));
    expect(riskEvent).toBeDefined();
    const optIdx = riskEvent!.options.findIndex((o) => (o.deathChance ?? 0) > 0);
    const opt = riskEvent!.options[optIdx];
    const chance = opt.deathChance!;
    // Pick a deterministic roll right between chance*0.45 and chance
    const roll = chance * 0.7;
    const fixedRng = () => roll;

    const unprotected = createLifeWith(data, {
      talents: ['clean_notes', 'noon_nap', 'kind_neighbor'],
      allocation: { ...DEFAULT_ALLOC },
    });
    unprotected.age = riskEvent!.ageMin;
    applyChoice(unprotected, riskEvent!, optIdx, fixedRng);
    expect(unprotected.dead).toBe(true);
    expect(unprotected.deathCause).toBeTruthy();

    const protectedLife = createLifeWith(data, {
      talents: ['accident_insurance', 'noon_nap', 'kind_neighbor'],
      allocation: { ...DEFAULT_ALLOC },
    });
    protectedLife.age = riskEvent!.ageMin;
    applyChoice(protectedLife, riskEvent!, optIdx, fixedRng);
    expect(protectedLife.dead).toBe(false);
  });

  it('computeSummary 正确生成状态标签与 SSR/SR/R/N 评级', () => {
    const state = createLifeWith(data, {
      talents: ['longevity_gene', 'romance_magnet', 'clean_notes'],
      allocation: { grade: 60, health: 70, family: 60, network: 45, joy: 50, juan: 15 },
    });
    state.age = 96;
    state.dead = true;
    state.flags.add('dating');
    state.flags.add('married');
    state.flags.add('has_kid');
    state.flags.add('golden_wedding');
    state.flags.add('has_house');
    state.flags.add('off_ladder');

    const { achievements: got } = finishLife(state, data);
    const summary = computeSummary(state, got);
    expect(['SSR', 'SR', 'R', 'N']).toContain(summary.rank);
    expect(summary.totalScore).toBeGreaterThan(200);
    expect(summary.lifeStatusTags).toContain('金婚携手');
    expect(summary.lifeStatusTags).toContain('育有子女');
    expect(summary.lifeStatusTags).toContain('安家买房');
    expect(summary.lifeStatusTags).toContain('跳出尺子');
    expect(summary.lifeStatusTags).toContain('顺利退休');
  });
});
