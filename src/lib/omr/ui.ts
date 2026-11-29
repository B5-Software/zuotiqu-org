import { escapeHtml } from '../html';
import { renderShareCard } from '../share/card';
import { shareImage } from '../share/share';

type OmrMode = 'sprint' | 'endless';
type Choice = 'A' | 'B' | 'C' | 'D';

const CHOICES: Choice[] = ['A', 'B', 'C', 'D'];
const BEST_KEY = 'zuotiqu-omr-best';
const SPRINT_COUNT = 15;
const ENDLESS_SECONDS = 30;

const DISTRACTIONS = [
  '监考老师悄悄停在你桌旁站了三秒。',
  '前排同学翻卷子的声音像在鼓掌。',
  '广播提示：请勿把草稿纸带出考场。',
  '隔壁考生的 2B 铅笔芯“啪”地断了一声。',
  '注意核对题号！千万别整列涂串行！',
  '窗外一只麻雀落在窗台上看了你一眼。',
];

interface OmrBest {
  sprintMs: number | null;
  endlessScore: number;
}

function readBest(): OmrBest {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') as Partial<OmrBest>;
    return {
      sprintMs: typeof raw.sprintMs === 'number' ? raw.sprintMs : null,
      endlessScore: typeof raw.endlessScore === 'number' ? raw.endlessScore : 0,
    };
  } catch {
    return { sprintMs: null, endlessScore: 0 };
  }
}

function writeBest(best: OmrBest): void {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // ignore
  }
}

function titleFor(correct: number, acc: number, speed: number): string {
  if (acc >= 96 && speed >= 2.2) return '人形光学阅卷机';
  if (acc >= 90 && correct >= 20) return '2B 笔芯终结者';
  if (acc < 70) return '疑似整列涂串行选手';
  if (correct >= 15) return '稳定涂卡熟练工';
  return '慢慢涂卡散步派';
}

export function mountOmrGame(): void {
  const modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-omr-mode]'));
  const startBtn = document.getElementById('omr-start') as HTMLButtonElement | null;
  const timeEl = document.getElementById('omr-time');
  const countEl = document.getElementById('omr-count');
  const accEl = document.getElementById('omr-acc');
  const comboEl = document.getElementById('omr-combo');
  const bestEl = document.getElementById('omr-best');
  const cueEl = document.getElementById('omr-cue');
  const noteEl = document.getElementById('omr-note');
  const sheetEl = document.getElementById('omr-sheet');
  const resultEl = document.getElementById('omr-result');

  if (!startBtn || !cueEl || !sheetEl || !resultEl) return;

  let mode: OmrMode = 'sprint';
  let running = false;
  let targets: Choice[] = [];
  let cursor = 0;
  let mistakes = 0;
  let combo = 0;
  let maxCombo = 0;
  let startAt = 0;
  let timerId: number | null = null;
  let best = readBest();

  const randomChoice = (): Choice => CHOICES[Math.floor(Math.random() * CHOICES.length)];

  const updateBestText = () => {
    if (!bestEl) return;
    bestEl.textContent =
      mode === 'sprint'
        ? best.sprintMs !== null
          ? `${(best.sprintMs / 1000).toFixed(2)}s`
          : '暂无'
        : `${best.endlessScore} 题`;
  };

  const renderHud = () => {
    const totalAttempts = cursor + mistakes;
    const acc = totalAttempts > 0 ? Math.round((cursor / totalAttempts) * 100) : 100;
    if (countEl) countEl.textContent = mode === 'sprint' ? `${cursor} / ${SPRINT_COUNT}` : String(cursor);
    if (accEl) accEl.textContent = `${acc}%`;
    if (comboEl) comboEl.textContent = String(combo);
  };

  const renderCue = () => {
    if (!running) {
      cueEl.innerHTML = '<span class="cue-idle">点击「开始涂卡」或按空格开始挑战</span>';
      return;
    }
    const cur = targets[cursor];
    const next1 = targets[cursor + 1];
    const next2 = targets[cursor + 2];
    const qNo = String(cursor + 1).padStart(2, '0');
    cueEl.innerHTML = `
      <div class="cue-main">
        <span class="cue-q">第 ${qNo} 题</span>
        <span class="cue-arrow">请涂黑</span>
        <span class="cue-target">${cur}</span>
      </div>
      <div class="cue-next muted small">预览后续：${next1 ?? '—'} ${next2 ? `→ ${next2}` : ''}</div>`;
  };

  const renderSheet = () => {
    const windowStart = mode === 'sprint' ? 0 : Math.max(0, cursor - 2);
    const windowEnd = mode === 'sprint' ? SPRINT_COUNT : windowStart + 8;
    while (targets.length < windowEnd + 3) targets.push(randomChoice());

    const rowsHtml: string[] = [];
    for (let i = windowStart; i < windowEnd; i++) {
      const done = i < cursor;
      const active = running && i === cursor;
      const numStr = String(i + 1).padStart(2, '0');
      const bubbles = CHOICES.map((ch) => {
        const isFilled = done && targets[i] === ch;
        return `<button
          type="button"
          class="sheet-bubble ${isFilled ? 'filled' : ''}"
          data-choice="${ch}"
          data-row="${i}"
          ${active ? '' : 'disabled'}
          aria-label="第 ${i + 1} 题选项 ${ch}"
        >[${ch}]</button>`;
      }).join('');
      rowsHtml.push(
        `<div class="sheet-row ${active ? 'active' : done ? 'done' : ''}">
          <span class="row-num">${numStr}</span>
          <div class="row-bubbles">${bubbles}</div>
          <span class="row-status">${done ? '✓' : active ? '◀ 当前' : ''}</span>
        </div>`,
      );
    }
    sheetEl.innerHTML = rowsHtml.join('');
  };

  const stopTimer = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };

  const finish = () => {
    running = false;
    stopTimer();
    const elapsedMs = performance.now() - startAt;
    const elapsedSec = Math.max(0.1, (mode === 'endless' ? ENDLESS_SECONDS * 1000 : elapsedMs) / 1000);
    const totalAttempts = cursor + mistakes;
    const acc = totalAttempts > 0 ? Math.round((cursor / totalAttempts) * 100) : 100;
    const speed = cursor / elapsedSec;
    const rank = titleFor(cursor, acc, speed);

    let newRecord = false;
    if (mode === 'sprint' && cursor >= SPRINT_COUNT) {
      if (best.sprintMs === null || elapsedMs < best.sprintMs) {
        best.sprintMs = Math.round(elapsedMs);
        newRecord = true;
      }
    } else if (mode === 'endless') {
      if (cursor > best.endlessScore) {
        best.endlessScore = cursor;
        newRecord = true;
      }
    }
    writeBest(best);
    updateBestText();
    renderCue();
    renderSheet();
    startBtn.textContent = '再来一轮涂卡 ↻';

    resultEl.hidden = false;
    resultEl.innerHTML = `
      <div class="receipt-head">
        <h3>光学阅卷机 · 批改回执单</h3>
        <span class="stamp">${escapeHtml(rank)}</span>
      </div>
      <div class="receipt-stats">
        <div><span>有效涂黑</span><strong>${cursor} 题</strong></div>
        <div><span>用时</span><strong>${elapsedSec.toFixed(2)} 秒</strong></div>
        <div><span>涂卡速度</span><strong>${speed.toFixed(2)} 题/秒</strong></div>
        <div><span>准确率 / 连击</span><strong>${acc}% · 最高 ${maxCombo}</strong></div>
      </div>
      ${newRecord ? '<p class="new-rec">🎉 刷新本机历史最佳纪录！</p>' : ''}
      <div class="receipt-actions">
        <button type="button" class="btn btn-primary" id="omr-share">生成阅卷回执分享图</button>
      </div>
      <p class="muted small" id="omr-share-status" role="status"></p>`;

    document.getElementById('omr-share')?.addEventListener('click', async (event) => {
      const btn = event.currentTarget as HTMLButtonElement;
      const st = document.getElementById('omr-share-status');
      btn.disabled = true;
      try {
        const blob = await renderShareCard({
          kicker: '2B 答题卡速涂挑战赛 · 做题区.org',
          title: rank,
          lines: [
            `模式：${mode === 'sprint' ? '15 题极速冲刺' : '30 秒无尽涂卡'}`,
            `成绩：有效涂黑 ${cursor} 题 · 用时 ${elapsedSec.toFixed(2)} 秒（${speed.toFixed(2)} 题/秒）`,
            `准确率：${acc}% · 最高连击：${maxCombo}`,
          ],
          stamp: acc === 100 ? '全卷无涂串行' : '阅卷完毕',
        });
        const outcome = await shareImage(blob, `zuotiqu-omr-${Date.now()}.png`, `我在 2B 答题卡速涂赛获得「${rank}」`);
        if (st && outcome === 'downloaded') st.textContent = '阅卷回执分享图已保存到本机。';
      } catch {
        if (st) st.textContent = '分享图生成失败，请重试。';
      } finally {
        btn.disabled = false;
      }
    });
  };

  const handleAnswer = (ch: Choice) => {
    if (!running) return;
    const expected = targets[cursor];
    if (ch === expected) {
      cursor += 1;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      if (cursor % 4 === 0 && noteEl) {
        noteEl.textContent = DISTRACTIONS[Math.floor(Math.random() * DISTRACTIONS.length)];
      }
      if (mode === 'sprint' && cursor >= SPRINT_COUNT) {
        if (timeEl) timeEl.textContent = `${((performance.now() - startAt) / 1000).toFixed(2)}s`;
        finish();
        return;
      }
      renderHud();
      renderCue();
      renderSheet();
    } else {
      mistakes += 1;
      combo = 0;
      renderHud();
      const activeRow = sheetEl.querySelector('.sheet-row.active');
      activeRow?.classList.add('shake-bad');
      window.setTimeout(() => activeRow?.classList.remove('shake-bad'), 220);
      if (noteEl) noteEl.textContent = `涂错行了！目标要求是 [${expected}]，你涂了 [${ch}]。`;
    }
  };

  const start = () => {
    stopTimer();
    running = true;
    targets = Array.from({ length: 24 }, () => randomChoice());
    cursor = 0;
    mistakes = 0;
    combo = 0;
    maxCombo = 0;
    startAt = performance.now();
    resultEl.hidden = true;
    resultEl.replaceChildren();
    startBtn.textContent = '重新开始 ↻';
    if (noteEl) noteEl.textContent = '可用鼠标/触屏点击气泡，或直接用键盘 A / B / C / D（或 1 / 2 / 3 / 4）极速填涂！';
    renderHud();
    renderCue();
    renderSheet();

    timerId = window.setInterval(() => {
      if (!running) return;
      const elapsed = (performance.now() - startAt) / 1000;
      if (mode === 'sprint') {
        if (timeEl) timeEl.textContent = `${elapsed.toFixed(1)}s`;
      } else {
        const left = Math.max(0, ENDLESS_SECONDS - elapsed);
        if (timeEl) timeEl.textContent = `${left.toFixed(1)}s`;
        if (left <= 0) finish();
      }
    }, 80);
  };

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (running) {
        running = false;
        stopTimer();
      }
      mode = (btn.dataset.omrMode as OmrMode) || 'sprint';
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (timeEl) timeEl.textContent = mode === 'sprint' ? '0.0s' : `${ENDLESS_SECONDS}.0s`;
      cursor = 0;
      mistakes = 0;
      combo = 0;
      resultEl.hidden = true;
      updateBestText();
      renderHud();
      renderCue();
      renderSheet();
    });
  });

  startBtn.addEventListener('click', start);

  sheetEl.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-choice]');
    if (!btn || btn.disabled) return;
    handleAnswer(btn.dataset.choice as Choice);
  });

  window.addEventListener('keydown', (event) => {
    if (!running) return;
    const k = event.key.toUpperCase();
    const map: Record<string, Choice> = { A: 'A', B: 'B', C: 'C', D: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    if (map[k]) {
      event.preventDefault();
      handleAnswer(map[k]);
    }
  });

  updateBestText();
  renderHud();
  renderCue();
  renderSheet();
}
