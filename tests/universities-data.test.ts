import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const universitySchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  code: z.string().regex(/^\d{10}$/).nullable(),
  authority: z.string().min(1),
  location: z.string().min(1).nullable(),
  level: z.enum(['本科', '专科']).nullable(),
  ownership: z.enum(['公办', '民办', '中外合作']),
  type: z.enum(['普通高校', '成人高校', '军队院校']),
  is985: z.boolean(),
  is211: z.boolean(),
  isDoubleFirstClass: z.boolean(),
  province: z.string().min(1),
  provinceCode: z.string().regex(/^\d{2}$/),
  remark: z.string().min(1).nullable(),
});

const datasetSchema = z.object({
  meta: z.object({
    version: z.string().min(1),
    source: z.string().min(1),
    upstreamRepo: z.url(),
    upstreamLicense: z.string().min(1),
    total: z.number().int().positive(),
    provinces: z.number().int().positive(),
    counts: z.object({
      undergraduate: z.number().int().nonnegative(),
      vocational: z.number().int().nonnegative(),
      adult: z.number().int().nonnegative(),
      military: z.number().int().nonnegative(),
      is985: z.number().int().nonnegative(),
      is211: z.number().int().nonnegative(),
      isDoubleFirstClass: z.number().int().nonnegative(),
    }),
  }),
  provinces: z.array(
    z.object({
      code: z.string().regex(/^\d{2}$/),
      name: z.string().min(1),
      shortName: z.string().min(1),
      count: z.number().int().positive(),
    }),
  ),
  items: z.array(universitySchema),
});

const filePath = join(process.cwd(), 'public', 'data', 'gaokao', 'cn-universities-2026.json');
const dataset = datasetSchema.parse(JSON.parse(readFileSync(filePath, 'utf8')));

describe('全国高等学校总库数据（2026）', () => {
  it('包含完整 3240 所高校与 31 个省级行政区', () => {
    expect(dataset.items.length).toBe(3240);
    expect(dataset.meta.total).toBe(dataset.items.length);
    expect(dataset.provinces.length).toBe(31);
    expect(dataset.meta.provinces).toBe(31);
  });

  it('高校 id 唯一，非军队高校均有 10 位教育部标识码', () => {
    const ids = new Set(dataset.items.map((u) => u.id));
    expect(ids.size).toBe(dataset.items.length);
    for (const u of dataset.items) {
      if (u.type !== '军队院校') {
        expect(u.code, u.name).toMatch(/^\d{10}$/);
      }
    }
  });

  it('985 / 211 / 双一流及办学层次统计与元数据一致', () => {
    const c985 = dataset.items.filter((u) => u.is985).length;
    const c211 = dataset.items.filter((u) => u.is211).length;
    const cDfc = dataset.items.filter((u) => u.isDoubleFirstClass).length;
    const cUg = dataset.items.filter((u) => u.type === '普通高校' && u.level === '本科').length;
    const cVoc = dataset.items.filter((u) => u.type === '普通高校' && u.level === '专科').length;
    const cAdult = dataset.items.filter((u) => u.type === '成人高校').length;
    const cMil = dataset.items.filter((u) => u.type === '军队院校').length;

    expect(c985).toBe(39);
    expect(c211).toBe(115);
    expect(cDfc).toBe(147);
    expect(cUg).toBe(1412);
    expect(cVoc).toBe(1540);
    expect(cAdult).toBe(244);
    expect(cMil).toBe(44);

    expect(dataset.meta.counts).toEqual({
      undergraduate: cUg,
      vocational: cVoc,
      adult: cAdult,
      military: cMil,
      is985: c985,
      is211: c211,
      isDoubleFirstClass: cDfc,
    });
  });

  it('各省高校总数与条目逐省汇总一致', () => {
    const byCode = new Map<string, number>();
    for (const u of dataset.items) {
      byCode.set(u.provinceCode, (byCode.get(u.provinceCode) ?? 0) + 1);
    }
    let sum = 0;
    for (const p of dataset.provinces) {
      expect(byCode.get(p.code), p.name).toBe(p.count);
      sum += p.count;
    }
    expect(sum).toBe(dataset.items.length);
  });
});
