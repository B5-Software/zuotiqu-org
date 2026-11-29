import { escapeHtml } from '../html';
import { wrapLines } from '../share/card';
import { shareImage } from '../share/share';

type CardMode = 'admit' | 'report';

interface CardState {
  mode: CardMode;
  name: string;
  code: string;
  room: string;
  archetype: string;
  remark: string;
  stamp: string;
  stats: number[];
}

const STAT_LABELS = [
  '刷题耐力',
  '早八抗性',
  '洛必达熟练度',
  '草稿纸利用率',
  '摸鱼隐蔽度',
  '跳出尺子指数',
];

const ARCHETYPES = [
  '小镇做题家',
  '深夜台灯党',
  '摸鱼幸存者',
  '洛必达信徒',
  '题外散步派',
  '早八打卡人',
];

const PRESET_REMARKS = [
  '步骤写得很满，可惜题目本身没问你人生的意义。',
  '草稿纸正反两面写得像印刷体，建议下课去操场走两圈。',
  '居然试图用拉格朗日乘数法计算生活幸福度，属于降维打击。',
  '及格万岁，多出来的分数用来慢慢吃一顿晚饭。',
  '不要拿别人的 2B 答题卡，去对自己的开放主观题。',
  '离开排名表以后，该生在自由题区表现极为优异。',
];

const PRESET_STAMPS = [
  '只讽刺评价体系',
  '准予放风',
  '草稿纸很贵',
  '题外有世界',
  '超纲警告',
  '免予排名',
];

const RANDOM_NAMES = ['一位普通路人', '草稿纸收藏家', '早八幸存者', '后排看云同学', '午夜台灯侠', '豆浆摊常客'];
const RANDOM_ROOMS = ['第 ∞ 考场 · 靠窗第 3 排', '综合楼 404 · 暖气片旁', '操场南侧树荫自习区', '凌晨两点台灯桌前'];

function gradeFor(avg: number, offLadder: number): { grade: string; scoreLabel: string } {
  if (offLadder >= 85) return { grade: '∞', scoreLabel: '已跳出那把尺子' };
  if (avg >= 82) return { grade: 'S+', scoreLabel: `${Math.round(avg * 1.15)} 分（含卷面）` };
  if (avg >= 68) return { grade: 'A', scoreLabel: `${Math.round(avg + 12)} 分` };
  if (avg >= 55) return { grade: 'B', scoreLabel: `${Math.round(avg + 6)} 分` };
  return { grade: '60.0', scoreLabel: '及格万岁' };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

async function renderCardPng(s: CardState): Promise<Blob> {
  const W = 1080;
  const H = 1440;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unsupported');

  const PAPER = '#f6f2e7';
  const PAPER2 = '#ece6d6';
  const CARD = '#fcfbf7';
  const INK = '#181a1f';
  const SOFT = '#4e5461';
  const RED = '#b91c22';
  const BLUE = '#1e4b8f';
  const FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  const SERIF = '"Noto Serif SC", "Songti SC", "SimSun", serif';
  const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(30, 75, 143, 0.1)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= W; x += 54) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y <= H; y += 54) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  const pad = 68;
  const cw = W - pad * 2;
  const ch = H - pad * 2;
  ctx.fillStyle = 'rgba(24,26,31,0.14)';
  ctx.fillRect(pad + 12, pad + 12, cw, ch);

  ctx.fillStyle = CARD;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.fillRect(pad, pad, cw, ch);
  ctx.strokeRect(pad, pad, cw, ch);

  // 顶部条
  ctx.fillStyle = PAPER2;
  ctx.fillRect(pad, pad, cw, 92);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, pad + 92);
  ctx.lineTo(pad + cw, pad + 92);
  ctx.stroke();

  ctx.fillStyle = RED;
  ctx.font = `900 32px ${SERIF}`;
  ctx.fillText(s.mode === 'admit' ? '做题区综合考场 · 准考证' : '做题区综合考场 · 期末成绩单', pad + 36, pad + 58);

  ctx.fillStyle = SOFT;
  ctx.font = `600 24px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(s.code || 'ZTQ-2026', pad + cw - 36, pad + 56);
  ctx.textAlign = 'left';

  // 头像 + 考生资料
  try {
    const img = await loadImage('/avatar/zuotiqu-head.svg');
    ctx.drawImage(img, pad + 40, pad + 128, 176, 176);
  } catch {
    // ignore avatar failure
  }

  const infoX = pad + 248;
  ctx.fillStyle = INK;
  ctx.font = `900 48px ${SERIF}`;
  ctx.fillText(s.name || '一位路人', infoX, pad + 178);

  ctx.fillStyle = BLUE;
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText(`流派：${s.archetype}`, infoX, pad + 230);

  ctx.fillStyle = SOFT;
  ctx.font = `400 26px ${FONT}`;
  ctx.fillText(`考场：${s.room}`, infoX, pad + 278);

  // 分隔双线
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 36, pad + 338);
  ctx.lineTo(pad + cw - 36, pad + 338);
  ctx.moveTo(pad + 36, pad + 345);
  ctx.lineTo(pad + cw - 36, pad + 345);
  ctx.stroke();

  const avg = s.stats.reduce((a, b) => a + b, 0) / s.stats.length;
  const verdict = gradeFor(avg, s.stats[5] ?? 0);

  // 六维分数条
  ctx.fillStyle = RED;
  ctx.font = `700 28px ${SERIF}`;
  ctx.fillText(s.mode === 'admit' ? '考前六维状态登记' : '各科综合评定明细', pad + 40, pad + 402);

  let y = pad + 458;
  for (let i = 0; i < STAT_LABELS.length; i++) {
    const val = s.stats[i] ?? 50;
    ctx.fillStyle = INK;
    ctx.font = `600 28px ${FONT}`;
    ctx.fillText(STAT_LABELS[i], pad + 40, y);

    const barX = pad + 270;
    const barW = 500;
    ctx.fillStyle = PAPER2;
    ctx.fillRect(barX, y - 22, barW, 24);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, y - 22, barW, 24);

    ctx.fillStyle = i === 5 ? BLUE : RED;
    ctx.fillRect(barX + 2, y - 20, Math.max(4, ((barW - 4) * val) / 100), 20);

    ctx.fillStyle = INK;
    ctx.font = `700 28px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(val), pad + cw - 40, y);
    ctx.textAlign = 'left';
    y += 74;
  }

  // 批注框
  const boxY = y + 26;
  ctx.fillStyle = 'rgba(185, 28, 34, 0.06)';
  ctx.strokeStyle = RED;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 6]);
  ctx.fillRect(pad + 40, boxY, cw - 80, 190);
  ctx.strokeRect(pad + 40, boxY, cw - 80, 190);
  ctx.setLineDash([]);

  ctx.fillStyle = RED;
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(`红笔批注（核分：${verdict.grade} / ${verdict.scoreLabel}）`, pad + 64, boxY + 46);

  ctx.font = `600 30px ${SERIF}`;
  const remarkLines = wrapLines(`“${s.remark}”`, cw - 130, (t) => ctx.measureText(t).width);
  remarkLines.slice(0, 3).forEach((ln, idx) => {
    ctx.fillText(ln, pad + 64, boxY + 98 + idx * 42);
  });

  // 底部条形码 + 印章
  const footY = pad + ch - 110;
  ctx.fillStyle = INK;
  let bx = pad + 40;
  for (let i = 0; i < 34; i++) {
    const w = (i * 7 + (s.code.charCodeAt(i % Math.max(1, s.code.length)) || 5)) % 6 + 2;
    if (i % 2 === 0) ctx.fillRect(bx, footY, w, 46);
    bx += w + 4;
  }

  ctx.save();
  ctx.translate(pad + cw - 190, footY - 12);
  ctx.rotate((-5 * Math.PI) / 180);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 4;
  ctx.strokeRect(-140, -34, 280, 68);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-133, -27, 266, 54);
  ctx.fillStyle = RED;
  ctx.font = `900 28px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.stamp || '只讽刺评价体系', 0, 2);
  ctx.restore();

  ctx.fillStyle = SOFT;
  ctx.font = `500 22px ${MONO}`;
  ctx.fillText('做题区.org · 仅作讽刺整活，不构成任何评价依据', pad + 40, pad + ch - 26);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
  });
}

export function mountCardGenerator(): void {
  const nameInput = document.getElementById('c-name') as HTMLInputElement | null;
  const codeInput = document.getElementById('c-no') as HTMLInputElement | null;
  const roomInput = document.getElementById('c-room') as HTMLInputElement | null;
  const archSelect = document.getElementById('c-archetype') as HTMLSelectElement | null;
  const remarkInput = document.getElementById('c-remark') as HTMLInputElement | null;
  const remarkPreset = document.getElementById('c-remark-preset') as HTMLSelectElement | null;
  const stampInput = document.getElementById('c-stamp') as HTMLInputElement | null;
  const slidersWrap = document.getElementById('c-sliders');
  const previewEl = document.getElementById('c-preview');
  const randomBtn = document.getElementById('c-random') as HTMLButtonElement | null;
  const downloadBtn = document.getElementById('c-download') as HTMLButtonElement | null;
  const statusEl = document.getElementById('c-status');
  const modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-card-mode]'));

  if (!nameInput || !codeInput || !roomInput || !archSelect || !remarkInput || !stampInput || !slidersWrap || !previewEl) {
    return;
  }

  const state: CardState = {
    mode: 'admit',
    name: '一位路过考生',
    code: 'ZTQ-2026-0404',
    room: '第 ∞ 考场 · 靠窗第 3 排',
    archetype: ARCHETYPES[0],
    remark: PRESET_REMARKS[0],
    stamp: PRESET_STAMPS[0],
    stats: [78, 42, 85, 92, 66, 74],
  };

  const renderSliders = () => {
    slidersWrap.innerHTML = STAT_LABELS.map(
      (label, i) => `
      <label class="slider-row">
        <span>${escapeHtml(label)}</span>
        <input type="range" min="0" max="100" value="${state.stats[i]}" data-stat-idx="${i}" />
        <strong data-stat-val="${i}">${state.stats[i]}</strong>
      </label>`,
    ).join('');
  };

  const syncInputsFromState = () => {
    nameInput.value = state.name;
    codeInput.value = state.code;
    roomInput.value = state.room;
    archSelect.value = state.archetype;
    remarkInput.value = state.remark;
    stampInput.value = state.stamp;
    modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cardMode === state.mode)));
    renderSliders();
  };

  const renderPreview = () => {
    const avg = state.stats.reduce((a, b) => a + b, 0) / state.stats.length;
    const verdict = gradeFor(avg, state.stats[5] ?? 0);
    const title = state.mode === 'admit' ? '做题区综合考场 · 准考证' : '做题区综合考场 · 期末成绩单';

    const statRows = STAT_LABELS.map(
      (label, i) => `<li>
        <span>${escapeHtml(label)}</span>
        <span class="pv-bar"><i style="width:${state.stats[i]}%;background:${i === 5 ? 'var(--blue)' : 'var(--red)'}"></i></span>
        <strong>${state.stats[i]}</strong>
      </li>`,
    ).join('');

    previewEl.innerHTML = `
      <div class="pv-head">
        <span>${title}</span>
        <code>${escapeHtml(state.code || 'ZTQ-2026')}</code>
      </div>
      <div class="pv-body">
        <div class="pv-profile">
          <img src="/avatar/zuotiqu-head.svg" width="84" height="84" alt="头像" />
          <div class="pv-info">
            <h3>${escapeHtml(state.name || '一位路人')}</h3>
            <p class="pv-arch"><span class="tag">${escapeHtml(state.archetype)}</span></p>
            <p class="muted small">考场座号：${escapeHtml(state.room || '未指定')}</p>
          </div>
          <div class="score-box">
            <span>核分</span>
            <strong>${escapeHtml(verdict.grade)}</strong>
          </div>
        </div>
        <div class="pv-divider"></div>
        <ul class="pv-stats">${statRows}</ul>
        <blockquote class="pv-remark">
          <span class="pv-remark-title">红笔批注（${escapeHtml(verdict.scoreLabel)}）：</span>
          “${escapeHtml(state.remark)}”
        </blockquote>
        <div class="pv-foot">
          <div class="barcode" aria-hidden="true"></div>
          <span class="stamp">${escapeHtml(state.stamp || '只讽刺评价体系')}</span>
        </div>
      </div>`;
  };

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = (btn.dataset.cardMode as CardMode) || 'admit';
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderPreview();
    });
  });

  nameInput.addEventListener('input', () => { state.name = nameInput.value; renderPreview(); });
  codeInput.addEventListener('input', () => { state.code = codeInput.value; renderPreview(); });
  roomInput.addEventListener('input', () => { state.room = roomInput.value; renderPreview(); });
  archSelect.addEventListener('change', () => { state.archetype = archSelect.value; renderPreview(); });
  remarkInput.addEventListener('input', () => { state.remark = remarkInput.value; renderPreview(); });
  stampInput.addEventListener('input', () => { state.stamp = stampInput.value; renderPreview(); });

  remarkPreset?.addEventListener('change', () => {
    if (!remarkPreset.value) return;
    state.remark = remarkPreset.value;
    remarkInput.value = state.remark;
    renderPreview();
  });

  slidersWrap.addEventListener('input', (event) => {
    const inp = event.target as HTMLInputElement;
    if (!inp.dataset.statIdx) return;
    const idx = Number(inp.dataset.statIdx);
    const val = Number(inp.value);
    state.stats[idx] = val;
    const valEl = slidersWrap.querySelector<HTMLElement>(`[data-stat-val="${idx}"]`);
    if (valEl) valEl.textContent = String(val);
    renderPreview();
  });

  randomBtn?.addEventListener('click', () => {
    state.name = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
    state.code = `ZTQ-2026-${String(1000 + Math.floor(Math.random() * 9000))}`;
    state.room = RANDOM_ROOMS[Math.floor(Math.random() * RANDOM_ROOMS.length)];
    state.archetype = ARCHETYPES[Math.floor(Math.random() * ARCHETYPES.length)];
    state.remark = PRESET_REMARKS[Math.floor(Math.random() * PRESET_REMARKS.length)];
    state.stamp = PRESET_STAMPS[Math.floor(Math.random() * PRESET_STAMPS.length)];
    state.stats = STAT_LABELS.map(() => 25 + Math.floor(Math.random() * 75));
    syncInputsFromState();
    renderPreview();
  });

  downloadBtn?.addEventListener('click', async () => {
    if (!downloadBtn) return;
    downloadBtn.disabled = true;
    try {
      const blob = await renderCardPng(state);
      const outcome = await shareImage(
        blob,
        `zuotiqu-${state.mode}-${Date.now()}.png`,
        `我的做题区${state.mode === 'admit' ? '准考证' : '成绩单'}：${state.archetype}`,
      );
      if (statusEl) {
        statusEl.textContent = outcome === 'downloaded' ? '高清分享图已生成并保存到本机。' : '已调起系统分享。';
      }
    } catch {
      if (statusEl) statusEl.textContent = '分享图生成失败，请换个浏览器重试。';
    } finally {
      downloadBtn.disabled = false;
    }
  });

  syncInputsFromState();
  renderPreview();
}
