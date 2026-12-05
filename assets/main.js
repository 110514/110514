/* iouu.cc 导航页，公开内容由 data/site.json 提供。 */
'use strict';

const root = document.documentElement;
const $ = (sel, ctx) => (ctx || document).querySelector(sel);

/* ---------- 主题 ---------- */
const THEME_KEY = 'iouu-theme';

function applyTheme(theme) {
  root.dataset.theme = theme;
  const btn = $('#themeToggle');
  if (btn) btn.setAttribute('aria-pressed', String(theme === 'dark'));
}

function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (_) { /* 隐私模式 */ }

  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved || (prefersDark ? 'dark' : 'light'));

  $('#themeToggle')?.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) { /* ignore */ }
  });
}

/* ---------- 工具 ---------- */
const escapeHtml = (str) =>
  String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

/* 仅去掉首尾空白，保留内部空格：高亮靠下标切片，不能压缩长度 */
const tidy = (str) => String(str).trim();

/* 精确转义，只转换范围内的字符，保证切片下标与原文一一对应 */
function escapeSlice(text, start, end) {
  return text.slice(start, end).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/* 高亮搜索命中：返回 HTML 字符串 */
function highlight(text, keyword) {
  const raw = String(text);
  const kw = tidy(keyword).toLowerCase();
  if (!kw) return escapeSlice(raw, 0, raw.length);
  const idx = raw.toLowerCase().indexOf(kw);
  if (idx < 0) return escapeSlice(raw, 0, raw.length);
  return (
    escapeSlice(raw, 0, idx) +
    '<mark>' + escapeSlice(raw, idx, idx + kw.length) + '</mark>' +
    escapeSlice(raw, idx + kw.length, raw.length)
  );
}

/* 高亮搜索命中：直接设置到 DOM，从 textContent 取原文，避开 dataset 大小写归一化 */
function highlightInto(el, keyword) {
  if (!el) return;
  if (el.dataset.raw === undefined) el.dataset.raw = el.textContent;
  el.innerHTML = highlight(el.dataset.raw, keyword);
}

function renderSiteInfo(info) {
  $('#siteName').textContent = info.name;
  $('#siteSubtitle').textContent = info.subtitle;
  $('#siteSubtitle').hidden = !info.subtitle;

  const mark = $('#brandMark');
  mark.textContent = info.iconText;
  if (info.iconImage) {
    const image = document.createElement('img');
    image.alt = '';
    image.addEventListener('error', () => { mark.textContent = info.iconText; }, { once: true });
    mark.replaceChildren(image);
    image.src = info.iconImage;
  }

  $('#heroEyebrowText').textContent = info.eyebrow;
  $('#heroEyebrow').hidden = !info.eyebrow;
  const lines = info.title.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  $('#heroTitle').replaceChildren(...lines.map((line, index) => {
    const span = document.createElement('span');
    span.className = index && index === lines.length - 1 ? 'line line--accent' : 'line';
    span.textContent = line;
    return span;
  }));
  $('#heroDescription').textContent = info.description;
  $('#heroDescription').hidden = !info.description;
  document.title = `${info.name} · ${lines.join('')}`;
}

function renderNav(cards) {
  const nav = $('#mainNav');
  for (const card of cards) {
    const item = document.createElement(card.url ? 'a' : 'span');
    item.className = card.url ? 'nav-link' : 'nav-link is-disabled';
    item.textContent = card.title;
    if (card.url) item.href = card.url;
    nav.append(item);
  }
}

/* ---------- 渲染大卡片 ---------- */
function renderCards(data) {
  const grid = $('#cardGrid');
  if (!grid) return;

  const cards = Array.isArray(data.cards) ? data.cards : [];

  grid.innerHTML = cards.map((card) => {
    const hasLink = Boolean(card.url);
    const tag = hasLink ? '' : '<span class="card-tag">待建设</span>';
    const icon = `<span class="card-icon" aria-hidden="true">${escapeHtml(card.icon || '')}</span>`;
    const text = `
      <h3 class="card-title">${escapeHtml(card.title || '')}</h3>
      <p class="card-desc">${escapeHtml(card.desc || '')}</p>`;
    const style = `--card-accent:${escapeHtml(card.color || '#2f6bff')};--icon-bg:${escapeHtml(card.bg || 'transparent')};`;
    const searchKey = [card.title, card.desc, card.id].join(' ').toLowerCase();

    if (!hasLink) {
      return `<div class="card is-empty" data-key="${escapeHtml(searchKey)}" style="${style}">
        ${tag}${icon}<div class="card-text">${text}</div>
      </div>`;
    }

    return `<a class="card" href="${escapeHtml(card.url)}" data-key="${escapeHtml(searchKey)}" style="${style}">
      ${tag}${icon}<div class="card-text">${text}</div>
      <span class="card-arrow" aria-hidden="true">↗</span>
    </a>`;
  }).join('');
}

/* ---------- 渲染链接列表 ---------- */
function renderLinks(data) {
  const wrap = $('#linkSections');
  if (!wrap) return;

  const groups = (Array.isArray(data.links) ? data.links : [])
    .filter((g) => g && Array.isArray(g.items) && g.items.length);

  if (!groups.length) {
    // 没有任何链接时整块隐藏，页面保持干净
    wrap.hidden = true;
    wrap.innerHTML = '';
    return;
  }

  wrap.hidden = false;
  wrap.innerHTML = groups.map((group) => `
    <div class="link-group" data-group="${escapeHtml(group.title)}">
      <h2 class="link-group-title">${escapeHtml(group.title)}</h2>
      <ul class="link-list">
        ${group.items.map((item) => {
          const key = [item.name, item.desc, group.title].join(' ').toLowerCase();
          const body = `
            <span class="link-name">${escapeHtml(item.name)}</span>
            ${item.desc ? `<span class="link-desc">${escapeHtml(item.desc)}</span>` : ''}`;
          return item.url
            ? `<li class="link-item" data-key="${escapeHtml(key)}">
                 <a href="${escapeHtml(item.url)}">${body}<span class="link-arrow" aria-hidden="true">↗</span></a>
               </li>`
            : `<li class="link-item is-empty" data-key="${escapeHtml(key)}">
                 ${body}<span class="link-arrow" aria-hidden="true">—</span>
               </li>`;
        }).join('')}
      </ul>
    </div>`).join('');
}

/* ---------- 渲染最近更新 ---------- */
function renderRecent(data) {
  const list = $('#recentList');
  if (!list) return;

  const recent = SiteData.featuredArticles(data);

  if (!recent.length) {
    list.innerHTML = '<li class="recent-item is-empty"><span class="recent-title">暂无更新</span></li>';
    return;
  }

  list.innerHTML = recent.map((item) => {
    const inner = `
      ${item.date ? `<span class="recent-date">${escapeHtml(item.date)}</span>` : ''}
      <span class="recent-title" title="${escapeHtml(item.title || '')}">${escapeHtml(item.title || '')}</span>
      ${item.tag ? `<span class="recent-tag">${escapeHtml(item.tag)}</span>` : ''}`;
    return item.url
      ? `<li class="recent-item"><a href="${escapeHtml(item.url)}">${inner}</a></li>`
      : `<li class="recent-item is-empty">${inner}</li>`;
  }).join('');
}

/* ---------- 搜索 ---------- */
function initSearch() {
  const input = $('#siteSearch');
  const grid = $('#cardGrid');
  const empty = $('#emptyState');
  if (!input || !grid) return;

  const cards = () => Array.from(grid.querySelectorAll('.card'));

  const run = () => {
    const keyword = input.value;
    const needle = tidy(keyword).toLowerCase();
    let visible = 0;

    cards().forEach((card) => {
      const hit = !needle || (card.dataset.key || '').includes(needle);
      card.classList.toggle('is-hidden', !hit);
      if (hit) visible += 1;

      // 标题命中时高亮
      highlightInto(card.querySelector('.card-title'), keyword);
    });

    // 链接列表按关键词同步过滤分组
    document.querySelectorAll('.link-group').forEach((group) => {
      let groupHit = 0;
      group.querySelectorAll('.link-item').forEach((li) => {
        const hit = !needle || (li.dataset.key || '').includes(needle);
        li.hidden = !hit;
        if (hit) groupHit += 1;
      });
      group.hidden = groupHit === 0;
      visible += groupHit;
    });

    if (empty) empty.hidden = visible > 0 || !needle;
  };

  input.addEventListener('input', run);

  // 键盘快捷键：/ 或 Ctrl/Cmd + K 聚焦搜索
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
    const isSlash = e.key === '/' && !typing;
    const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
    if (isSlash || isCmdK) {
      e.preventDefault();
      input.focus();
      input.select();
    }
    if (e.key === 'Escape' && document.activeElement === input) {
      input.value = '';
      run();
      input.blur();
    }
  });
}

/* ---------- 启动 ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  const preview = document.getElementById('previewData');
  try {
    const data = preview && window !== window.top
      ? SiteData.clean(JSON.parse(preview.textContent))
      : await SiteData.load();
    renderSiteInfo(data.info);
    renderNav(data.cards);
    renderCards(data);
    renderLinks(data);
    renderRecent(data);
  } catch (error) {
    console.warn('无法加载导航数据，已显示默认首页。', error);
  }
  initSearch();
  $('#year').textContent = String(new Date().getFullYear());
});
