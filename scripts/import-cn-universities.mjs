// 导入全国高等学校名单（教育部截至 2026-06-17 名单 + 军队院校，共 3,240 所）
// 来源仓库：https://github.com/roy-tian/cn-universities (MIT License)
// 运行方式：node scripts/import-cn-universities.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const SOURCE_URL =
  'https://raw.githubusercontent.com/roy-tian/cn-universities/master/data/universities.jsonl';
const OUT_PATH = join(process.cwd(), 'public', 'data', 'gaokao', 'cn-universities-2026.json');

const SHORT_PROVINCE = new Map([
  ['北京市', '北京'],
  ['天津市', '天津'],
  ['河北省', '河北'],
  ['山西省', '山西'],
  ['内蒙古自治区', '内蒙古'],
  ['辽宁省', '辽宁'],
  ['吉林省', '吉林'],
  ['黑龙江省', '黑龙江'],
  ['上海市', '上海'],
  ['江苏省', '江苏'],
  ['浙江省', '浙江'],
  ['安徽省', '安徽'],
  ['福建省', '福建'],
  ['江西省', '江西'],
  ['山东省', '山东'],
  ['河南省', '河南'],
  ['湖北省', '湖北'],
  ['湖南省', '湖南'],
  ['广东省', '广东'],
  ['广西壮族自治区', '广西'],
  ['海南省', '海南'],
  ['重庆市', '重庆'],
  ['四川省', '四川'],
  ['贵州省', '贵州'],
  ['云南省', '云南'],
  ['西藏自治区', '西藏'],
  ['陕西省', '陕西'],
  ['甘肃省', '甘肃'],
  ['青海省', '青海'],
  ['宁夏回族自治区', '宁夏'],
  ['新疆维吾尔自治区', '新疆'],
]);

async function main() {
  const res = await fetch(SOURCE_URL, {
    headers: { 'User-Agent': 'zuotiqu-org-importer/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${SOURCE_URL}: HTTP ${res.status}`);
  }
  const text = await res.text();
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = lines.map((line, idx) => {
    const row = JSON.parse(line);
    if (!row || typeof row.id !== 'number' || typeof row.name !== 'string') {
      throw new Error(`Invalid row at line ${idx + 1}`);
    }
    return {
      id: row.id,
      name: row.name,
      code: row.code ?? null,
      authority: row.authority,
      location: row.location ?? null,
      level: row.level ?? null,
      ownership: row.ownership,
      type: row.type,
      is985: Boolean(row.is985),
      is211: Boolean(row.is211),
      isDoubleFirstClass: Boolean(row.isDoubleFirstClass),
      province: row.province,
      provinceCode: row.provinceCode,
      remark: row.remark ?? null,
    };
  });

  const provinceMap = new Map();
  let count985 = 0;
  let count211 = 0;
  let countDfc = 0;
  let countUndergraduate = 0;
  let countVocational = 0;
  let countAdult = 0;
  let countMilitary = 0;

  for (const u of items) {
    if (u.is985) count985++;
    if (u.is211) count211++;
    if (u.isDoubleFirstClass) countDfc++;
    if (u.type === '普通高校' && u.level === '本科') countUndergraduate++;
    if (u.type === '普通高校' && u.level === '专科') countVocational++;
    if (u.type === '成人高校') countAdult++;
    if (u.type === '军队院校') countMilitary++;

    const cur = provinceMap.get(u.provinceCode) ?? {
      code: u.provinceCode,
      name: u.province,
      shortName: SHORT_PROVINCE.get(u.province) ?? u.province.replace(/[省市]|自治区|壮族|回族|维吾尔/g, ''),
      count: 0,
    };
    cur.count += 1;
    provinceMap.set(u.provinceCode, cur);
  }

  const provinces = [...provinceMap.values()].sort((a, b) => a.code.localeCompare(b.code));

  const payload = {
    meta: {
      version: '2026-06-17',
      source: '中华人民共和国教育部《全国高等学校名单》（截至2026年6月17日）及公开军队院校名录',
      upstreamRepo: 'https://github.com/roy-tian/cn-universities',
      upstreamLicense: 'MIT',
      total: items.length,
      provinces: provinces.length,
      counts: {
        undergraduate: countUndergraduate,
        vocational: countVocational,
        adult: countAdult,
        military: countMilitary,
        is985: count985,
        is211: count211,
        isDoubleFirstClass: countDfc,
      },
    },
    provinces,
    items,
  };

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify(payload), 'utf8');
  console.log(
    `Imported ${items.length} institutions across ${provinces.length} provinces -> ${OUT_PATH}`,
  );
  console.log('Counts:', JSON.stringify(payload.meta.counts));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
