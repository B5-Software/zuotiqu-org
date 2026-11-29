import { describe, expect, it } from 'vitest';
import { wrongEntries, WRONGBOOK_CATEGORIES } from '../data/wrongbook/entries';

describe('荒诞错题本数据', () => {
  it('至少包含 15 条错题，id 与编号唯一', () => {
    expect(wrongEntries.length).toBeGreaterThanOrEqual(15);
    expect(new Set(wrongEntries.map((e) => e.id)).size).toBe(wrongEntries.length);
    expect(new Set(wrongEntries.map((e) => e.code)).size).toBe(wrongEntries.length);
  });

  it('所有条目字段完整且分类合法', () => {
    for (const e of wrongEntries) {
      expect(WRONGBOOK_CATEGORIES).toContain(e.category);
      expect(e.title.length).toBeGreaterThan(0);
      expect(e.prompt.length).toBeGreaterThan(0);
      expect(e.wrongThought.length).toBeGreaterThan(0);
      expect(e.diagnosis.length).toBeGreaterThan(0);
      expect(e.offLadderSolution.length).toBeGreaterThan(0);
      expect(e.redRemark.length).toBeGreaterThan(0);
    }
  });
});
