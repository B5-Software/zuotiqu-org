// 端到端冒烟测试：用本机 Chromium 内核浏览器打开预览站点，走一遍主要交互。
// 运行前先执行 npm run build && npm run preview，然后：
//   node scripts/smoke-e2e.mjs
// 可用环境变量 BROWSER_PATH 指定浏览器（默认尝试 Edge、Chrome），BASE_URL 指定站点地址。
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const candidates = [
  process.env.BROWSER_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);
const executablePath = candidates.find((p) => existsSync(p));
if (!executablePath) throw new Error('找不到可用的浏览器，请设置 BROWSER_PATH');

const errors = [];
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch({
  executablePath,
  headless: true,
  // 让无 GPU 的无头环境也能创建 WebGL 上下文，用于 3D 版快跑冒烟检查
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') {
    const url = msg.location().url;
    errors.push(`console: ${msg.text()}${url ? ` (${url})` : ''}`);
  }
});
page.on('response', (res) => {
  if (res.status() === 404) errors.push(`404: ${res.url()}`);
});

async function open(path) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
}

try {
  // 首页：ZTQI 入口预留、模块卡片
  await open('/');
  check('首页有十个模块卡片（含 3D 版快跑）', (await page.locator('.grid-cards a.card').count()) === 10);
  check('首页有做题区快跑 3D 入口', (await page.locator('.grid-cards a.card[href="/run3d"]').count()) === 1);
  check('首页 ZTQI 入口指向 /ztqi/', (await page.locator('a[href="/ztqi/"]').count()) >= 1);

  const questionsResponse = page.waitForResponse((r) => r.url().endsWith('/ztqi/questions.json'), { timeout: 15000 });
  await open('/ztqi/');
  const qres = await questionsResponse;
  check('ZTQI 页面加载并拿到题库', qres.ok());

  // Wiki：搜索别名、随机
  await open('/wiki');
  await page.fill('#wiki-q', '做题蛆');
  await page.waitForTimeout(300);
  const visibleWiki = await page.locator('#wiki-list li:not([hidden])').count();
  check('Wiki 按别名搜索只剩 1 条', visibleWiki === 1, `visible=${visibleWiki}`);
  await page.fill('#wiki-q', '');
  await page.waitForTimeout(200);
  check('Wiki 清空搜索后显示全部', (await page.locator('#wiki-list li:not([hidden])').count()) === 30);
  await page.fill('#wiki-q', '不存在的词汇');
  await page.waitForTimeout(200);
  check('Wiki 查不到时显示投稿提示', await page.locator('#wiki-empty').isVisible());

  // 超纲解法：出题、解法数量、评级
  await open('/chaogang');
  await page.click('#random-one');
  check('超纲解法随机一题后有 3 个解法', (await page.locator('.solution').count()) === 3);
  check('超纲解法有评级标签', (await page.locator('[data-rating]').count()) === 1);
  await page.selectOption('#template', 'gcd');
  await page.fill('input[name="a"]', '36');
  await page.fill('input[name="b"]', '24');
  await page.click('#overkill-form button[type="submit"]');
  const gcdTitle = (await page.locator('.problem-head h2').textContent()) ?? '';
  const gcdAnswer = (await page.locator('.answer .value').textContent()) ?? '';
  check('超纲解法按输入参数求解（36 与 24）', gcdTitle.includes('最大公约数') && gcdAnswer.includes('12'), gcdAnswer.trim());
  await page.fill('input[name="a"]', '');
  await page.click('#overkill-form button[type="submit"]');
  check('超纲解法缺参数时给出提示', ((await page.locator('#form-error').textContent()) ?? '').includes('请填写'));

  // 人生重开：走完一局到结局
  await open('/restart');
  await page.click('[data-action="start"]');
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-action="pick"][aria-pressed="false"]:not([disabled])').first().click();
  }
  check('人生重开自选 3 个天赋后可以进入分配', (await page.locator('[data-action="to-allocate"]:not([disabled])').count()) === 1);
  await page.click('[data-action="to-allocate"]');
  await page.click('[data-action="confirm-birth"]');
  await page.click('[data-action="next"]');
  let rounds = 0;
  while (rounds < 400) {
    rounds++;
    if (await page.locator('[data-action="share"]').count()) break;
    const choose = page.locator('[data-action="choose"]').first();
    if (await choose.count()) {
      await choose.click();
      await page.click('[data-action="next"]');
    } else {
      await page.click('[data-action="next"]');
    }
  }
  check('人生重开能走到结局', (await page.locator('[data-action="share"]').count()) === 1, `rounds=${rounds}`);
  check('人生重开结局有人生曲线', (await page.locator('svg.curve').count()) === 1);

  // 做题区快跑 3D：内联页（iframe srcdoc）与独立页并存
  await open('/run3d');
  check('3D 快跑页使用内联 iframe（srcdoc）', (await page.locator('#run3d-frame[srcdoc]').count()) === 1);
  const run3dFrame = page.frameLocator('#run3d-frame');
  await run3dFrame.locator('#game').waitFor({ timeout: 20000 });
  check('3D 快跑内联框架挂载了游戏画布', (await run3dFrame.locator('#game').count()) === 1);
  await run3dFrame
    .locator('button', { hasText: '开始考试' })
    .first()
    .waitFor({ timeout: 45000 })
    .catch(() => {});
  const run3dTitle = await run3dFrame.locator('body').innerText();
  check('3D 快跑内联页加载出标题页', run3dTitle.includes('开始考试'), run3dTitle.slice(0, 30).replace(/\s+/g, ' '));
  check('3D 快跑内联标题页含架空声明', run3dTitle.includes('纯架空虚构作品') && run3dTitle.includes('无任何现实影射'));
  const page3dText = await page.locator('body').innerText();
  check('3D 快跑页写明架空声明与字母城市', page3dText.includes('架空声明') && page3dText.includes('B市') && page3dText.includes('W市'));
  await open('/run3d/play/');
  check('3D 快跑独立页 /run3d/play/ 可直接打开', (await page.locator('#game').count()) === 1);
  await open('/run');
  check('经典 2D 版快跑仍可打开', (await page.locator('#run-canvas').count()) === 1);

  // 快跑：开始、跳跃、分数增长
  await open('/run');
  await page.click('[data-action="start"]');
  await page.waitForTimeout(1500);
  const score1 = Number(await page.locator('#hud-score').textContent());
  check('快跑开始后卷度增长', score1 > 0, `score=${score1}`);
  await page.click('#run-fullscreen');
  await page.waitForTimeout(400);
  const fsState = await page.evaluate(() => ({
    active: document.fullscreenElement?.classList.contains('stage') ?? false,
    label: document.querySelector('#run-fullscreen')?.textContent ?? '',
  }));
  check('快跑可进入全屏', fsState.active && fsState.label.includes('退出'), fsState.label);
  await page.click('#run-exit-fs');
  await page.waitForTimeout(400);
  check('快跑可退出全屏', (await page.evaluate(() => document.fullscreenElement === null)) && ((await page.locator('#run-fullscreen').textContent()) ?? '').includes('全屏'));
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyP');
  check('快跑按 P 可暂停', (await page.locator('#run-overlay').textContent())?.includes('已暂停') ?? false);
  await page.keyboard.press('KeyP');
  await page.waitForFunction(() => document.querySelector('[data-action="restart"]') !== null, null, { timeout: 60000 });
  check('快跑撞上障碍后出现结算', await page.locator('#run-overlay [data-action="restart"]').isVisible());

  // 高考工作台与演示模拟器
  await open('/gaokao');
  check('志愿研究工作台有快速检索表单', (await page.locator('.search-form').count()) === 1);

  await open('/gaokao/demo');
  await page.waitForSelector('#g-province option[value="demo-a"]', { state: 'attached' });
  await page.selectOption('#g-province', 'demo-a');
  await page.fill('#g-value', '580');
  await page.check('input[name="subject"][value="化学"]');
  await page.check('input[name="subject"][value="生物"]');
  await page.click('#g-submit');
  await page.waitForSelector('#g-results h3', { timeout: 15000 });
  const tierHeadings = await page.locator('#g-results .tier h3').allTextContents();
  check('录取结果有冲、稳、保三档', tierHeadings.length === 3, tierHeadings.join(' / '));
  check('录取结果有演示数据提示', (await page.getByText('演示数据').count()) >= 1);
  const addBtn = page.locator('#g-results [data-add]').first();
  if (await addBtn.count()) {
    await addBtn.click();
    check('加入志愿表后出现列表', (await page.locator('.vol-item').count()) === 1);
  } else {
    check('加入志愿表后出现列表', false, '结果为空，无法加入');
  }
  await page.selectOption('#g-province', 'demo-a');
  await page.fill('#g-value', '');
  await page.click('#g-submit');
  check('分数为空时给出提示', (await page.locator('#g-error').textContent())?.includes('请输入分数') ?? false);

  // 全国高校总库（3,240 所真实名录）
  await open('/gaokao/schools');
  await page.waitForFunction(() => document.querySelectorAll('#s-list .school').length > 0, null, { timeout: 15000 });
  const countText = (await page.locator('#s-count').textContent()) ?? '';
  check('全国高校总库加载 3,240 所高校', countText.includes('3,240'), countText.trim());
  await page.selectOption('#s-level', '985');
  check('全国高校总库按 985 筛选为 39 所', (await page.locator('#s-list .school').count()) === 39);
  await page.selectOption('#s-level', '');
  await page.fill('#s-keyword', '清华大学');
  await page.waitForTimeout(200);
  check('全国高校总库按校名精确搜索命中清华大学', (await page.locator('#s-list .school').count()) === 1);

  // 陕西实录 + 全国高校联动 + 批量换算
  await open('/gaokao/records');
  await page.waitForFunction(() => document.querySelectorAll('#hist-school-list .school-index-card').length > 0, null, { timeout: 15000 });
  await page.fill('#hist-keyword', '清华大学');
  await page.waitForTimeout(150);
  check('陕西实录页全国高校索引支持搜索清华大学', (await page.locator('#hist-school-list .school-index-card').count()) >= 1);
  await page.click('#hist-import-panel summary');
  await page.fill('#hist-batch-input', '西安交通大学, 物理, 650, 工科试验班');
  await page.click('#hist-batch-run');
  check('陕西实录页支持官分批量换算位次', ((await page.locator('#hist-batch-out').textContent()) ?? '').includes('位次'));

  // 准考证/成绩单生成器
  await open('/card');
  await page.click('[data-card-mode="report"]');
  check('准考证生成器可切换成绩单模式', ((await page.locator('#c-preview .pv-head').textContent()) ?? '').includes('成绩单'));
  await page.click('#c-random');

  // 荒诞错题本
  await open('/wrongbook');
  check('荒诞错题本加载 18 道内置错题', (await page.locator('#wb-list .err-card').count()) === 18);
  await page.locator('[data-toggle-done]').first().click();
  check('荒诞错题本可标记已订正', ((await page.locator('#wb-progress-text').textContent()) ?? '').includes('1 / 18'));

  // 2B 答题卡速涂挑战赛
  await open('/omr');
  await page.click('#omr-start');
  check('2B 涂卡挑战开始后显示第 01 题目标', ((await page.locator('#omr-cue').textContent()) ?? '').includes('第 01 题'));
  await page.locator('.sheet-row.active .sheet-bubble').first().click();
} catch (err) {
  check('脚本执行未中断', false, err instanceof Error ? err.message : String(err));
} finally {
  await browser.close();
}

const realErrors = errors.filter((e) => !e.includes('favicon'));
check('页面无脚本错误', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 项通过`);
process.exit(failed.length ? 1 : 0);
