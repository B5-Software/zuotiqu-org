import { escapeHtml } from '../html';

export interface UniversityItem {
  id: number;
  name: string;
  code: string | null;
  authority: string;
  location: string | null;
  level: '本科' | '专科' | null;
  ownership: '公办' | '民办' | '中外合作';
  type: '普通高校' | '成人高校' | '军队院校';
  is985: boolean;
  is211: boolean;
  isDoubleFirstClass: boolean;
  province: string;
  provinceCode: string;
  remark: string | null;
}

export interface ProvinceSummary {
  code: string;
  name: string;
  shortName: string;
  count: number;
}

export interface UniversitiesDataset {
  meta: {
    version: string;
    source: string;
    total: number;
    provinces: number;
    counts: {
      undergraduate: number;
      vocational: number;
      adult: number;
      military: number;
      is985: number;
      is211: number;
      isDoubleFirstClass: number;
    };
  };
  provinces: ProvinceSummary[];
  items: UniversityItem[];
}

const SAVED_KEY = 'zuotiqu-saved-schools';
const PAGE_SIZE = 60;

function $<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function norm(s: string): string {
  return s
    .replace(/\s+/g, '')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .toLocaleLowerCase();
}

function readSaved(): number[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

function writeSaved(ids: number[]): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function csvCell(v: unknown): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

function downloadCsv(filename: string, items: UniversityItem[]): void {
  const headers = ['ID', '学校名称', '标识码', '省份', '所在地', '主管部门', '办学类型', '办学层次', '办学性质', '985', '211', '双一流', '备注'];
  const rows = items.map((u) =>
    [
      u.id,
      u.name,
      u.code ?? '',
      u.province,
      u.location ?? '',
      u.authority,
      u.type,
      u.level ?? '',
      u.ownership,
      u.is985 ? '是' : '',
      u.is211 ? '是' : '',
      u.isDoubleFirstClass ? '是' : '',
      u.remark ?? '',
    ]
      .map(csvCell)
      .join(','),
  );
  const csv = `\ufeff${[headers.map(csvCell).join(','), ...rows].join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function priorityScore(u: UniversityItem): number {
  let s = 0;
  if (u.is985) s += 100;
  if (u.is211) s += 40;
  if (u.isDoubleFirstClass) s += 20;
  if (u.level === '本科') s += 8;
  if (u.type === '军队院校') s += 5;
  if (u.ownership === '公办') s += 2;
  return s;
}

export function mountUniversities(): void {
  const provinceSel = $<HTMLSelectElement>('s-province');
  const levelSel = $<HTMLSelectElement>('s-level');
  const ownershipSel = $<HTMLSelectElement>('s-ownership');
  const sortSel = $<HTMLSelectElement>('s-sort');
  const keywordInput = $<HTMLInputElement>('s-keyword');
  const resetBtn = $<HTMLButtonElement>('s-reset');
  const exportBtn = $<HTMLButtonElement>('s-export');
  const moreBtn = $<HTMLButtonElement>('s-more');
  const listEl = $<HTMLElement>('s-list');
  const countEl = $<HTMLElement>('s-count');
  const statusEl = $<HTMLElement>('s-status');
  const quickWrap = $<HTMLElement>('s-quick-pills');
  const provBarsEl = $<HTMLElement>('s-prov-bars');
  const savedListEl = $<HTMLElement>('s-saved-list');
  const savedEmptyEl = $<HTMLElement>('s-saved-empty');
  const savedCountEl = $<HTMLElement>('s-saved-count');
  const savedExportBtn = $<HTMLButtonElement>('s-saved-export');
  const savedClearBtn = $<HTMLButtonElement>('s-saved-clear');

  if (!provinceSel || !levelSel || !keywordInput || !listEl || !countEl) return;

  let dataset: UniversitiesDataset | null = null;
  let shaanxiSchools = new Map<string, string>(); // normalized base name -> sample query keyword
  let filtered: UniversityItem[] = [];
  let shownLimit = PAGE_SIZE;
  let savedIds = readSaved();
  let searchTimer: number | null = null;

  const findShaanxiQuery = (u: UniversityItem): string | null => {
    const n = norm(u.name);
    if (shaanxiSchools.has(n)) return shaanxiSchools.get(n)!;
    const stripped = n.replace(/\(.*?\)/g, '');
    if (stripped && shaanxiSchools.has(stripped)) return shaanxiSchools.get(stripped)!;
    return null;
  };

  const syncQuickPills = () => {
    if (!quickWrap) return;
    const lv = levelSel.value;
    const ow = ownershipSel?.value ?? '';
    const activeQuick =
      ow === '中外合作' && !lv
        ? 'coop'
        : !ow && !lv
          ? 'all'
          : !ow
            ? lv
            : '';
    quickWrap.querySelectorAll<HTMLButtonElement>('button[data-quick]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String((btn.dataset.quick ?? '') === activeQuick));
    });
  };

  const renderProvinceBars = () => {
    if (!provBarsEl || !dataset) return;
    const sorted = [...dataset.provinces].sort((a, b) => b.count - a.count);
    const max = sorted[0]?.count || 1;
    const activeProv = provinceSel.value;
    provBarsEl.innerHTML = sorted
      .map((p) => {
        const pct = ((p.count / max) * 100).toFixed(1);
        const on = activeProv === p.code;
        return `<button type="button" class="prov-bar-row ${on ? 'active' : ''}" data-prov-code="${escapeHtml(p.code)}">
          <span class="prov-name">${escapeHtml(p.shortName)}</span>
          <span class="prov-track"><i style="width:${pct}%"></i></span>
          <span class="prov-num">${p.count}</span>
        </button>`;
      })
      .join('');
  };

  const renderSaved = () => {
    if (!savedListEl || !savedEmptyEl || !savedCountEl || !dataset) return;
    const byId = new Map(dataset.items.map((u) => [u.id, u]));
    const savedItems = savedIds.map((id) => byId.get(id)).filter((x): x is UniversityItem => Boolean(x));
    savedCountEl.textContent = `已收藏 ${savedItems.length} 所`;
    savedEmptyEl.hidden = savedItems.length > 0;
    if (savedExportBtn) savedExportBtn.disabled = savedItems.length === 0;
    if (savedClearBtn) savedClearBtn.disabled = savedItems.length === 0;

    savedListEl.innerHTML = savedItems
      .map(
        (u) => `<li class="saved-school-item">
          <div class="saved-school-info">
            <strong>${escapeHtml(u.name)}</strong>
            <span class="muted small">${escapeHtml(u.province)}${u.location ? ` · ${escapeHtml(u.location)}` : ''} · ${escapeHtml(u.level ?? u.type)}</span>
          </div>
          <button type="button" class="btn small-btn" data-remove-save="${u.id}">移出</button>
        </li>`,
      )
      .join('');
  };

  const renderCards = () => {
    const visible = filtered.slice(0, shownLimit);
    const total = dataset?.items.length ?? 0;
    countEl.textContent =
      filtered.length === total
        ? `共收录 ${total.toLocaleString('zh-CN')} 所高校（当前显示前 ${visible.length} 所）`
        : `筛选命中 ${filtered.length.toLocaleString('zh-CN')} / ${total.toLocaleString('zh-CN')} 所`;

    if (exportBtn) exportBtn.disabled = filtered.length === 0;

    if (!visible.length) {
      listEl.innerHTML = '<li class="panel muted empty-school">没有符合条件的高校，试试放宽筛选或重置条件。</li>';
      if (moreBtn) moreBtn.hidden = true;
      return;
    }

    const savedSet = new Set(savedIds);
    listEl.innerHTML = visible
      .map((u) => {
        const tags: string[] = [];
        if (u.is985) tags.push('<span class="tag tag-red">985</span>');
        if (u.is211) tags.push('<span class="tag tag-red">211</span>');
        if (u.isDoubleFirstClass) tags.push('<span class="tag">双一流</span>');
        if (u.level) tags.push(`<span class="tag">${escapeHtml(u.level)}</span>`);
        if (u.type !== '普通高校') tags.push(`<span class="tag tag-green">${escapeHtml(u.type)}</span>`);
        tags.push(
          `<span class="tag ${u.ownership === '中外合作' ? 'tag-green' : ''}">${escapeHtml(u.ownership)}</span>`,
        );

        const sxQuery = findShaanxiQuery(u);
        const isSaved = savedSet.has(u.id);
        const place = u.location ? `${u.province} · ${u.location}` : u.province;

        return `<li class="school">
          <div class="school-top">
            <div class="school-title-wrap">
              <h3>${escapeHtml(u.name)}</h3>
              <span class="school-code">${u.code ? `标识码 ${escapeHtml(u.code)}` : '无教育部标识码（军队院校）'}</span>
            </div>
            <div class="school-tags">${tags.join('')}</div>
          </div>
          <dl class="school-meta">
            <div><dt>所在地区</dt><dd>${escapeHtml(place)}</dd></div>
            <div><dt>主管部门</dt><dd>${escapeHtml(u.authority)}</dd></div>
            ${u.remark ? `<div><dt>官方备注</dt><dd>${escapeHtml(u.remark)}</dd></div>` : ''}
          </dl>
          <div class="school-actions">
            <button type="button" class="btn small-btn ${isSaved ? 'btn-primary' : ''}" data-toggle-save="${u.id}">
              ${isSaved ? '✓ 已收藏对比' : '+ 收藏对比'}
            </button>
            <a class="btn small-btn" href="https://gaokao.chsi.com.cn/sch/search--ss-on,searchType-1,option-qg,name-${encodeURIComponent(u.name)}.dhtml" target="_blank" rel="noopener noreferrer">
              阳光高考查详情 ↗
            </a>
            ${
              sxQuery
                ? `<a class="btn small-btn sx-link" href="/gaokao/records?q=${encodeURIComponent(sxQuery)}">陕西 2026 录取实录 →</a>`
                : ''
            }
          </div>
        </li>`;
      })
      .join('');

    if (moreBtn) {
      const remaining = filtered.length - visible.length;
      moreBtn.hidden = remaining <= 0;
      if (remaining > 0) {
        moreBtn.textContent = `再显示 ${Math.min(PAGE_SIZE, remaining)} 所（还剩 ${remaining.toLocaleString('zh-CN')} 所）`;
      }
    }
  };

  const applyFilter = (resetPage = true) => {
    if (!dataset) return;
    if (resetPage) shownLimit = PAGE_SIZE;

    const kw = norm(keywordInput.value.trim());
    const prov = provinceSel.value;
    const lv = levelSel.value;
    const ow = ownershipSel?.value ?? '';
    const sortMode = sortSel?.value ?? 'priority';

    const list = dataset.items.filter((u) => {
      if (prov && u.provinceCode !== prov) return false;
      if (ow && u.ownership !== ow) return false;
      if (lv === '985' && !u.is985) return false;
      else if (lv === '211' && !u.is211) return false;
      else if (lv === '双一流' && !u.isDoubleFirstClass) return false;
      else if (lv === '本科' && u.level !== '本科') return false;
      else if (lv === '专科' && u.level !== '专科') return false;
      else if (lv === '成人高校' && u.type !== '成人高校') return false;
      else if (lv === '军队院校' && u.type !== '军队院校') return false;

      if (kw) {
        const hay = norm(
          `${u.name}|${u.code ?? ''}|${u.province}|${u.location ?? ''}|${u.authority}|${u.remark ?? ''}`,
        );
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    if (sortMode === 'priority') {
      list.sort((a, b) => priorityScore(b) - priorityScore(a) || a.id - b.id);
    } else if (sortMode === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    } else if (sortMode === 'code') {
      list.sort((a, b) => (a.code ?? '9999999999').localeCompare(b.code ?? '9999999999'));
    } else {
      list.sort((a, b) => a.id - b.id);
    }

    filtered = list;
    syncQuickPills();
    renderProvinceBars();
    renderCards();
  };

  async function init() {
    if (!provinceSel || !countEl) return;
    if (statusEl) statusEl.textContent = '正在加载 2026 全国高等学校总库（3,240 所）…';
    try {
      const [univRes, sxRes] = await Promise.all([
        fetch('/data/gaokao/cn-universities-2026.json'),
        fetch('/data/gaokao/shaanxi/2026-samples.json').catch(() => null),
      ]);
      if (!univRes.ok) throw new Error('无法加载高校总库文件');
      dataset = (await univRes.json()) as UniversitiesDataset;

      if (sxRes && sxRes.ok) {
        const sx = (await sxRes.json()) as { entries?: Array<{ school: string }> };
        for (const e of sx.entries ?? []) {
          const full = norm(e.school);
          const base = full.replace(/\(.*?\)/g, '');
          shaanxiSchools.set(full, e.school);
          if (base) shaanxiSchools.set(base, e.school);
        }
      }

      provinceSel.innerHTML =
        `<option value="">全部 31 省（${dataset.items.length} 所）</option>` +
        dataset.provinces
          .map((p) => `<option value="${escapeHtml(p.code)}">${escapeHtml(p.name)}（${p.count} 所）</option>`)
          .join('');

      if (statusEl) {
        statusEl.textContent = `已接入：${dataset.meta.source}（共 ${dataset.meta.total.toLocaleString('zh-CN')} 所，含 ${dataset.meta.counts.military} 所军队院校）。`;
      }
      renderSaved();
      applyFilter(true);
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = err instanceof Error ? err.message : '高校数据加载失败';
      }
      countEl.textContent = '';
    }
  }

  keywordInput.addEventListener('input', () => {
    if (searchTimer !== null) window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => applyFilter(true), 80);
  });
  provinceSel.addEventListener('change', () => applyFilter(true));
  levelSel.addEventListener('change', () => applyFilter(true));
  ownershipSel?.addEventListener('change', () => applyFilter(true));
  sortSel?.addEventListener('change', () => applyFilter(true));

  quickWrap?.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-quick]');
    if (!btn) return;
    const q = btn.dataset.quick ?? 'all';
    if (q === 'all') {
      levelSel.value = '';
      if (ownershipSel) ownershipSel.value = '';
    } else if (q === 'coop') {
      levelSel.value = '';
      if (ownershipSel) ownershipSel.value = '中外合作';
    } else {
      levelSel.value = q;
      if (ownershipSel) ownershipSel.value = '';
    }
    applyFilter(true);
  });

  provBarsEl?.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-prov-code]');
    if (!btn) return;
    const code = btn.dataset.provCode ?? '';
    provinceSel.value = provinceSel.value === code ? '' : code;
    applyFilter(true);
  });

  resetBtn?.addEventListener('click', () => {
    keywordInput.value = '';
    provinceSel.value = '';
    levelSel.value = '';
    if (ownershipSel) ownershipSel.value = '';
    if (sortSel) sortSel.value = 'priority';
    applyFilter(true);
  });

  moreBtn?.addEventListener('click', () => {
    shownLimit += PAGE_SIZE;
    renderCards();
  });

  exportBtn?.addEventListener('click', () => {
    if (filtered.length) downloadCsv('zuotiqu-cn-universities-filtered.csv', filtered);
  });

  listEl.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-toggle-save]');
    if (!btn) return;
    const id = Number(btn.dataset.toggleSave);
    if (!id) return;
    savedIds = savedIds.includes(id) ? savedIds.filter((x) => x !== id) : [...savedIds, id];
    writeSaved(savedIds);
    renderSaved();
    renderCards();
  });

  savedListEl?.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-remove-save]');
    if (!btn) return;
    const id = Number(btn.dataset.removeSave);
    savedIds = savedIds.filter((x) => x !== id);
    writeSaved(savedIds);
    renderSaved();
    renderCards();
  });

  savedExportBtn?.addEventListener('click', () => {
    if (!dataset) return;
    const byId = new Map(dataset.items.map((u) => [u.id, u]));
    const items = savedIds.map((id) => byId.get(id)).filter((x): x is UniversityItem => Boolean(x));
    if (items.length) downloadCsv('zuotiqu-saved-universities.csv', items);
  });

  savedClearBtn?.addEventListener('click', () => {
    savedIds = [];
    writeSaved([]);
    renderSaved();
    renderCards();
  });

  void init();
}
