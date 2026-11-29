import { wrongEntries, WRONGBOOK_CATEGORIES, type WrongBookCategory, type WrongEntry } from '../../../data/wrongbook/entries';
import { escapeHtml } from '../html';
import { renderShareCard } from '../share/card';
import { shareImage } from '../share/share';

const DONE_KEY = 'zuotiqu-wrongbook-done';
const CUSTOM_KEY = 'zuotiqu-wrongbook-custom';

function readIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DONE_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeIds(ids: string[]): void {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

function readCustom(): WrongEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]');
    return Array.isArray(raw) ? (raw as WrongEntry[]) : [];
  } catch {
    return [];
  }
}

function writeCustom(items: WrongEntry[]): void {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function mountWrongBook(): void {
  const searchEl = document.getElementById('wb-q') as HTMLInputElement | null;
  const catWrap = document.getElementById('wb-cats');
  const listEl = document.getElementById('wb-list');
  const progressBar = document.getElementById('wb-progress-bar');
  const progressText = document.getElementById('wb-progress-text');
  const statusEl = document.getElementById('wb-status');
  const exportBtn = document.getElementById('wb-export') as HTMLButtonElement | null;
  const form = document.getElementById('wb-form') as HTMLFormElement | null;

  if (!listEl || !catWrap) return;

  let activeCat: '' | WrongBookCategory = '';
  let doneIds = new Set(readIds());
  let customEntries = readCustom();

  const allEntries = (): WrongEntry[] => [...customEntries, ...wrongEntries];

  const renderProgress = () => {
    const all = allEntries();
    const doneCount = all.filter((e) => doneIds.has(e.id)).length;
    const pct = all.length ? Math.round((doneCount / all.length) * 100) : 0;
    if (progressBar) progressBar.style.width = `${pct}%`;
    if (progressText) {
      progressText.textContent = `已订正 ${doneCount} / ${all.length} 题（${pct}%）`;
    }
  };

  const renderList = () => {
    const q = (searchEl?.value || '').trim().toLocaleLowerCase();
    const items = allEntries().filter((e) => {
      if (activeCat && e.category !== activeCat) return false;
      if (q) {
        const hay = `${e.code} ${e.title} ${e.prompt} ${e.wrongThought} ${e.diagnosis} ${e.offLadderSolution}`.toLocaleLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    renderProgress();

    if (!items.length) {
      listEl.innerHTML = '<p class="panel muted">没有找到匹配的错题，换个关键词或分类试试。</p>';
      return;
    }

    listEl.innerHTML = items
      .map((e) => {
        const isDone = doneIds.has(e.id);
        const isCustom = e.id.startsWith('custom-');
        return `<article class="panel err-card ${isDone ? 'is-done' : ''}" data-eid="${escapeHtml(e.id)}">
          <div class="err-top">
            <div class="err-meta">
              <span class="err-code">${escapeHtml(e.code)}</span>
              <span class="tag">${escapeHtml(e.category)}</span>
              ${isCustom ? '<span class="tag tag-green">我收录的错题</span>' : ''}
            </div>
            ${isDone ? '<span class="stamp small-stamp">已订正</span>' : ''}
          </div>
          <h2>${escapeHtml(e.title)}</h2>
          <div class="err-prompt"><strong>【原题】</strong>${escapeHtml(e.prompt)}</div>
          <div class="err-wrong"><strong>✗ 典型错解：</strong><s>${escapeHtml(e.wrongThought)}</s></div>
          <div class="err-diag"><strong>错因剖析：</strong>${escapeHtml(e.diagnosis)}</div>
          <div class="err-fix"><strong>✓ 题外正解：</strong>${escapeHtml(e.offLadderSolution)}</div>
          <p class="err-remark">红笔批注：${escapeHtml(e.redRemark)}</p>
          <div class="err-actions">
            <button type="button" class="btn small-btn ${isDone ? '' : 'btn-primary'}" data-toggle-done="${escapeHtml(e.id)}">
              ${isDone ? '取消已订正' : '标记已订正 ✓'}
            </button>
            <button type="button" class="btn small-btn" data-share-err="${escapeHtml(e.id)}">生成单题批改图</button>
            ${isCustom ? `<button type="button" class="btn small-btn btn-ghost" data-del-err="${escapeHtml(e.id)}">删除</button>` : ''}
          </div>
        </article>`;
      })
      .join('');
  };

  catWrap.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cat]');
    if (!btn) return;
    activeCat = (btn.dataset.cat as '' | WrongBookCategory) || '';
    catWrap.querySelectorAll<HTMLButtonElement>('[data-cat]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b === btn));
    });
    renderList();
  });

  searchEl?.addEventListener('input', renderList);

  listEl.addEventListener('click', async (event) => {
    const target = event.target as HTMLElement;
    const toggleBtn = target.closest<HTMLButtonElement>('[data-toggle-done]');
    if (toggleBtn?.dataset.toggleDone) {
      const id = toggleBtn.dataset.toggleDone;
      if (doneIds.has(id)) doneIds.delete(id);
      else doneIds.add(id);
      writeIds([...doneIds]);
      renderList();
      return;
    }

    const delBtn = target.closest<HTMLButtonElement>('[data-del-err]');
    if (delBtn?.dataset.delErr) {
      const id = delBtn.dataset.delErr;
      customEntries = customEntries.filter((x) => x.id !== id);
      doneIds.delete(id);
      writeCustom(customEntries);
      writeIds([...doneIds]);
      renderList();
      return;
    }

    const shareBtn = target.closest<HTMLButtonElement>('[data-share-err]');
    if (shareBtn?.dataset.shareErr) {
      const entry = allEntries().find((x) => x.id === shareBtn.dataset.shareErr);
      if (!entry) return;
      shareBtn.disabled = true;
      try {
        const blob = await renderShareCard({
          kicker: `荒诞错题本 · ${entry.code} · 做题区.org`,
          title: entry.title,
          lines: [
            `原题：${entry.prompt}`,
            `✗ 误区：${entry.wrongThought}`,
            `✓ 题外正解：${entry.offLadderSolution}`,
            `批注：${entry.redRemark}`,
          ],
          stamp: doneIds.has(entry.id) ? '已订正 ✓' : '待订正',
        });
        const outcome = await shareImage(blob, `zuotiqu-${entry.code}.png`, `荒诞错题本：${entry.title}`);
        if (statusEl && outcome === 'downloaded') {
          statusEl.textContent = `已将「${entry.title}」批改图保存到本机。`;
        }
      } catch {
        if (statusEl) statusEl.textContent = '分享图生成失败，请重试。';
      } finally {
        shareBtn.disabled = false;
      }
    }
  });

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const fd = new FormData(form);
    const title = String(fd.get('title') || '').trim();
    const category = String(fd.get('category') || '人生主观题') as WrongBookCategory;
    const prompt = String(fd.get('prompt') || '').trim();
    const wrongThought = String(fd.get('wrongThought') || '').trim();
    const offLadderSolution = String(fd.get('offLadderSolution') || '').trim();
    if (!title || !prompt || !wrongThought || !offLadderSolution) {
      if (statusEl) statusEl.textContent = '请填完整错题标题、题干、典型错解与题外正解。';
      return;
    }
    const newEntry: WrongEntry = {
      id: `custom-${Date.now()}`,
      code: `MY-${String(customEntries.length + 1).padStart(2, '0')}`,
      category: WRONGBOOK_CATEGORIES.includes(category) ? category : '人生主观题',
      title,
      prompt,
      wrongThought,
      diagnosis: '用户自录错题档案。',
      offLadderSolution,
      redRemark: '自己发现的荒诞题，已经订正了一半。',
    };
    customEntries = [newEntry, ...customEntries];
    writeCustom(customEntries);
    form.reset();
    if (statusEl) statusEl.textContent = `已收录「${title}」到你的本地错题本。`;
    renderList();
  });

  exportBtn?.addEventListener('click', () => {
    const md = [
      '# 做题区.org · 荒诞错题本',
      '',
      ...allEntries().map(
        (e) =>
          `## ${e.code} · ${e.title}（${e.category}${doneIds.has(e.id) ? ' · 已订正' : ''}）\n` +
          `- **原题**：${e.prompt}\n` +
          `- **典型错解**：~~${e.wrongThought}~~\n` +
          `- **错因剖析**：${e.diagnosis}\n` +
          `- **题外正解**：${e.offLadderSolution}\n` +
          `- **红笔批注**：${e.redRemark}\n`,
      ),
    ].join('\n');
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zuotiqu-wrongbook.md';
    a.click();
    URL.revokeObjectURL(url);
    if (statusEl) statusEl.textContent = '整本错题集 Markdown 已导出到本机。';
  });

  renderList();
}
