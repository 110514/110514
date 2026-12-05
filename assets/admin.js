/* =========================================================
   iouu.cc · 管理后台
   ---------------------------------------------------------
   纯前端后台：数据存在本浏览器 localStorage，导出后在 GitHub 手动替换。
   登录：账号 admin，口令使用 SHA-256 比对。此入口仅用于避免误入。
   ========================================================= */

'use strict';

/* ---------------- 配置 ---------------- */
const ADMIN_USER = 'admin';
const ADMIN_PASS_SHA256 = 'e081e633e42c28b0dce972285e74a982a5952af5da65c725043b0d8c9002db33';

const SESSION_KEY = 'iouu-admin-session';
const DRAFT_KEY = 'iouu-admin-draft';

const $ = (sel, ctx) => (ctx || document).querySelector(sel);
const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));

/* ---------------- 工具 ---------------- */
const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const clone = (obj) => JSON.parse(JSON.stringify(obj));

function sha256Hex(text) {
  if (!(globalThis.crypto && crypto.subtle)) {
    // 非安全上下文（file:// 或 http 非 localhost）下没有 crypto.subtle
    throw new Error('当前环境不支持加密 API，请用 http://localhost 或 https 打开后台');
  }
  const bytes = new TextEncoder().encode(text);
  return crypto.subtle.digest('SHA-256', bytes).then((buf) =>
    Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
  );
}

/* ---------------- 提示条 ---------------- */
let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
}

/* ---------------- 通用对话框 ---------------- */
function openModal(title, bodyHtml, actions) {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = bodyHtml;
  const bar = $('#modalActions');
  bar.innerHTML = '';
  actions.forEach((action) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn btn--sm ${action.variant || ''}`;
    btn.textContent = action.label;
    btn.addEventListener('click', () => action.onClick());
    bar.appendChild(btn);
  });
  $('#modal').hidden = false;
}

function closeModal() {
  $('#modal').hidden = true;
}

/* ================= 数据层 ================= */
const DATA = {
  current: null,
  undoStack: [],

  async seed() {
    const draft = localStorage.getItem(DRAFT_KEY);
    if (draft) {
      try {
        const saved = SiteData.upgrade(JSON.parse(draft));
        if (saved.info && ['cards', 'links', 'articles', 'featuredArticleIds'].every((key) => Array.isArray(saved[key]))) {
          this.current = saved;
          return;
        }
      } catch { /* 旧草稿无法读取时使用发布数据 */ }
    }
    this.current = await SiteData.load();
  },

  persist() {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(this.current));
  },

  snapshot() {
    this.undoStack.push(clone(this.current));
    if (this.undoStack.length > 40) this.undoStack.shift();
  },

  undo() {
    if (!this.undoStack.length) {
      toast('没有可撤销的操作');
      return;
    }
    this.current = this.undoStack.pop();
    editArticle();
    this.persist();
    renderAll();
    updatePreview();
    toast('已撤销');
  },
};

/* ================= 登录 ================= */
async function handleLogin(event) {
  event.preventDefault();
  const user = $('#loginUser').value.trim();
  const pass = $('#loginPass').value;
  const error = $('#loginError');
  error.classList.remove('is-visible');

  let passHash = '';
  try {
    passHash = await sha256Hex(pass);
  } catch (err) {
    error.textContent = err.message;
    error.classList.add('is-visible');
    return;
  }

  if (user === ADMIN_USER && passHash === ADMIN_PASS_SHA256) {
    sessionStorage.setItem(SESSION_KEY, String(Date.now()));
    await enterAdmin();
  } else {
    error.textContent = '账号或密码错误';
    error.classList.add('is-visible');
    $('#loginPass').value = '';
    $('#loginPass').focus();
  }
}

function isLoggedIn() {
  return Boolean(sessionStorage.getItem(SESSION_KEY));
}

function showAdmin() {
  $('#loginGate').style.display = 'none';
  $('#adminShell').classList.add('is-visible');
}

function logout() {
  sessionStorage.removeItem(SESSION_KEY);
  location.reload();
}

/* ================= 渲染：卡片 ================= */
function renderCardList() {
  const list = $('#cardList');
  const cards = DATA.current.cards;
  $('#cardCount').textContent = String(cards.length);

  if (!cards.length) {
    list.innerHTML = '<p class="hint">还没有板块，点右上角「新增板块」开始。</p>';
    return;
  }

  list.innerHTML = cards.map((card, index) => {
    const live = Boolean(SiteData.url(card.url));
    return `
    <div class="card-editor" draggable="true" data-index="${index}">
      <div class="card-editor-head">
        <span class="drag-handle" title="拖动排序">☰</span>
        <span class="thumb" aria-hidden="true">${esc(card.icon)}</span>
        <span class="card-editor-title">
          <span class="card-editor-name">${esc(card.title)}</span>
          <span class="status ${live ? 'status--live' : 'status--pending'}">${live ? '已启动' : '待建设'}</span>
        </span>
        <span class="spacer"></span>
        <button class="btn btn--sm btn--ghost" type="button" data-action="up" data-index="${index}" title="上移" ${index === 0 ? 'disabled' : ''}>↑</button>
        <button class="btn btn--sm btn--ghost" type="button" data-action="down" data-index="${index}" title="下移" ${index === cards.length - 1 ? 'disabled' : ''}>↓</button>
        <button class="btn btn--sm btn--danger" type="button" data-action="delete" data-index="${index}">删除</button>
      </div>

      <div class="card-editor-body">
        <div class="field">
          <label>标题</label>
          <input type="text" aria-label="板块标题" data-field="title" data-index="${index}" value="${esc(card.title)}" maxlength="20" />
        </div>
        <div class="field">
          <label>图标（emoji）</label>
          <input type="text" aria-label="图标" data-field="icon" data-index="${index}" value="${esc(card.icon)}" maxlength="4" />
        </div>
        <div class="field field--wide">
          <label>描述</label>
          <input type="text" aria-label="板块描述" data-field="desc" data-index="${index}" value="${esc(card.desc)}" maxlength="40" />
        </div>
        <div class="field field--wide">
          <label>链接 URL（留空 = 待建设）</label>
          <input type="text" aria-label="板块链接" data-field="url" data-index="${index}" value="${esc(card.url)}" placeholder="https://example.com/" />
        </div>
        <div class="field">
          <label>强调色</label>
          <input type="color" aria-label="强调色" data-field="color" data-index="${index}" value="${esc(card.color)}" />
        </div>
        <div class="field">
          <label>图标底色</label>
          <input type="color" aria-label="图标底色" data-field="bg" data-index="${index}" value="${esc(card.bg)}" />
        </div>
      </div>
    </div>`;
  }).join('');
}

/* ================= 渲染：链接分类 ================= */
function renderLinkList() {
  const wrap = $('#linkList');
  const groups = DATA.current.links;
  $('#linkCount').textContent = String(groups.length);

  if (!groups.length) {
    wrap.innerHTML = '<p class="hint">暂无分类。全部留空时首页不会显示链接区。</p>';
    return;
  }

  wrap.innerHTML = groups.map((group, gi) => `
    <div class="card-editor" style="margin-bottom:12px;background:var(--bg)">
      <div class="card-editor-head">
        <span class="card-editor-title">分类 ${gi + 1}</span>
        <span class="spacer"></span>
        <button class="btn btn--sm" type="button" data-group-action="add-item" data-group="${gi}">+ 站点</button>
        <button class="btn btn--sm btn--danger" type="button" data-group-action="delete-group" data-group="${gi}">删除分类</button>
      </div>
      <div class="card-editor-body" style="grid-template-columns:1fr;gap:10px">
        <div class="field">
          <label>分类名称</label>
          <input type="text" data-group-field="title" data-group="${gi}" value="${esc(group.title)}" maxlength="20" />
        </div>
        <div>
          ${group.items.length ? group.items.map((item, ii) => `
            <div class="sub-row">
              <input type="text" placeholder="名称" data-item-field="name" data-group="${gi}" data-item="${ii}" value="${esc(item.name)}" />
              <input type="text" placeholder="描述" aria-label="链接描述" data-item-field="desc" data-group="${gi}" data-item="${ii}" value="${esc(item.desc)}" />
              <input type="text" placeholder="链接（留空则不可点击）" data-item-field="url" data-group="${gi}" data-item="${ii}" value="${esc(item.url)}" />
              <button class="btn btn--sm btn--danger" type="button" data-group-action="delete-item" data-group="${gi}" data-item="${ii}">删</button>
            </div>
          `).join('') : '<p class="hint" style="margin:0">该分类下还没有站点。</p>'}
        </div>
      </div>
    </div>`).join('');
}

function bindEditorTabs() {
  const list = $('#editorTabs');
  const tabs = $$('[role="tab"]', list);
  function activate(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
  }
  list.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) activate(tab);
  });
  list.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const last = tabs.length - 1;
    const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + last) % tabs.length, Home: 0, End: last }[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    activate(tabs[next]);
    tabs[next].focus();
  });
}

function renderSiteInfoEditor() {
  for (const field of $$('[data-info]', $('#siteInfoFields'))) {
    field.value = DATA.current.info[field.dataset.info] ?? '';
  }
  renderIconStatus();
}

function renderIconStatus(message = '') {
  const hasImage = Boolean(DATA.current.info.iconImage);
  const status = $('#iconStatus');
  status.textContent = message || (hasImage ? '当前使用上传的图片。' : '');
  status.hidden = !status.textContent;
  $('#btnRemoveIcon').hidden = !hasImage;
}

function bindSiteInfoEvents() {
  $('#siteInfoFields').addEventListener('input', (event) => {
    const field = event.target.closest('[data-info]');
    if (!field) return;
    DATA.current.info[field.dataset.info] = field.value;
    DATA.persist();
    updatePreview();
  });

  let upload = 0;
  $('#infoIconFile').addEventListener('change', (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const ticket = ++upload;
    const info = DATA.current.info;
    if (!SiteData.iconTypes.includes(file.type) || file.size > SiteData.iconMaxBytes) {
      renderIconStatus('请选择 128 KB 以内的 PNG、JPG 或 WebP 图片。');
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('error', () => {
      if (ticket === upload && DATA.current.info === info) renderIconStatus('读取图片失败，请重新选择。');
    });
    reader.addEventListener('load', async () => {
      try {
        const source = SiteData.iconImage(reader.result);
        const image = new Image();
        image.src = source;
        await image.decode();
        if (ticket !== upload || DATA.current.info !== info) return;
        DATA.snapshot();
        info.iconImage = source;
        DATA.persist();
        renderIconStatus();
        updatePreview();
      } catch {
        if (ticket === upload && DATA.current.info === info) renderIconStatus('保存图片失败，请检查图片格式或浏览器存储空间。');
      }
    });
    reader.readAsDataURL(file);
  });

  $('#btnRemoveIcon').addEventListener('click', () => {
    upload += 1;
    DATA.snapshot();
    DATA.current.info.iconImage = '';
    DATA.persist();
    renderIconStatus();
    updatePreview();
    $('#infoIconText').focus();
  });
}

let editingArticleId = '';

function editArticle(article) {
  editingArticleId = article?.id || '';
  $('#articleFormTitle').textContent = article ? '编辑文章' : '录入文章';
  $('#btnSaveArticle').textContent = article ? '保存文章' : '录入文章';
  $('#btnCancelArticle').hidden = !article;
  $('#articleTitle').value = article?.title || '';
  $('#articleDate').value = article?.date || '';
  $('#articleUrl').value = article?.url || '';
  $('#articleUrl').required = !article || Boolean(article.url);
}

function renderRecentEditor() {
  const { articles, featuredArticleIds } = DATA.current;
  const available = articles.filter((article) => !featuredArticleIds.includes(article.id));
  const selected = SiteData.featuredArticles(DATA.current);
  const picker = $('#articleSelect');
  picker.innerHTML = available.length
    ? '<option value="">选择一篇文章</option>' + available.map((article) => `<option value="${esc(article.id)}">${esc(article.title)}</option>`).join('')
    : `<option value="">${articles.length ? '全部文章已加入' : '暂无可选文章'}</option>`;
  picker.disabled = !available.length;
  $('#btnFeatureArticle').disabled = !available.length;
  $('#articleEmpty').hidden = Boolean(articles.length);
  $('#featuredEmpty').hidden = Boolean(selected.length);

  function articleLabel(article) {
    return `<span class="article-label"><strong>${esc(article.title)}</strong>${article.date ? `<small>${esc(article.date)}</small>` : ''}</span>`;
  }

  $('#articleList').innerHTML = articles.map((article) => `
    <li>${articleLabel(article)}
      <button type="button" class="btn btn--sm" data-library-action="edit" data-article-id="${esc(article.id)}">编辑</button>
      <button type="button" class="btn btn--sm btn--danger" data-library-action="delete" data-article-id="${esc(article.id)}">删除</button>
    </li>`).join('');
  $('#featuredList').innerHTML = selected.map((article, index) => `
    <li>${articleLabel(article)}
      <button type="button" class="btn btn--sm" aria-label="上移 ${esc(article.title)}" data-feature-action="up" data-index="${index}" ${index === 0 ? 'disabled' : ''}>↑</button>
      <button type="button" class="btn btn--sm" aria-label="下移 ${esc(article.title)}" data-feature-action="down" data-index="${index}" ${index === selected.length - 1 ? 'disabled' : ''}>↓</button>
      <button type="button" class="btn btn--sm" data-feature-action="remove" data-index="${index}">移出</button>
    </li>`).join('');
}

function renderAll() {
  renderSiteInfoEditor();
  renderCardList();
  renderLinkList();
  renderRecentEditor();
}

/* ================= 预览 ================= */
/* 把数据序列化成可安全放进 <script> 的字符串 */
function serializeForScript(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

let previewTemplate;
let previewTimer;

function updatePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const status = $('#previewStatus');
    try {
      const payload = serializeForScript(SiteData.clean(DATA.current));
      const marker = '<!-- preview-data -->';
      $('#previewFrame').srcdoc = previewTemplate.replace(marker, () =>
        `<script id="previewData" type="application/json">${payload}</script>${marker}`
      );
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
    }
  }, 180);
}

/* ================= 事件：卡片 ================= */
function bindCardEvents() {
  const list = $('#cardList');

  list.addEventListener('input', (e) => {
    const input = e.target.closest('input[data-field]');
    if (!input) return;
    const card = DATA.current.cards[Number(input.dataset.index)];
    card[input.dataset.field] = input.value;
    const row = input.closest('.card-editor');
    row.querySelector('.card-editor-name').textContent = card.title || '未命名板块';
    row.querySelector('.thumb').textContent = card.icon;
    const live = Boolean(SiteData.url(card.url));
    const status = row.querySelector('.status');
    status.textContent = live ? '已启动' : '待建设';
    status.className = `status ${live ? 'status--live' : 'status--pending'}`;
    DATA.persist();
    updatePreview();
  });

  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const index = Number(btn.dataset.index);
    const action = btn.dataset.action;

    if (action === 'delete') {
      const title = DATA.current.cards[index].title;
      if (!window.confirm(`确定删除板块「${title}」吗？`)) return;
      DATA.snapshot();
      DATA.current.cards.splice(index, 1);
      DATA.persist();
      renderAll();
      updatePreview();
      toast('已删除');
      return;
    }

    if (action === 'up' || action === 'down') {
      DATA.snapshot();
      const cards = DATA.current.cards;
      const target = action === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= cards.length) return;
      const tmp = cards[index];
      cards[index] = cards[target];
      cards[target] = tmp;
      DATA.persist();
      renderAll();
      updatePreview();
    }
  });

  // 拖动排序
  let dragIndex = null;
  list.addEventListener('dragstart', (e) => {
    const row = e.target.closest('.card-editor');
    if (!row) return;
    dragIndex = Number(row.dataset.index);
    row.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(dragIndex));
  });
  list.addEventListener('dragend', () => {
    dragIndex = null;
    $$('.card-editor.is-dragging').forEach((row) => row.classList.remove('is-dragging'));
  });
  list.addEventListener('dragover', (e) => {
    if (dragIndex === null) return;
    const row = e.target.closest('.card-editor');
    if (row) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    }
  });
  list.addEventListener('drop', (e) => {
    if (dragIndex === null) return;
    const row = e.target.closest('.card-editor');
    if (!row) return;
    e.preventDefault();
    const dropIndex = Number(row.dataset.index);
    if (dropIndex === dragIndex) return;
    DATA.snapshot();
    const cards = DATA.current.cards;
    const [moved] = cards.splice(dragIndex, 1);
    cards.splice(dropIndex, 0, moved);
    dragIndex = null;
    DATA.persist();
    renderAll();
    updatePreview();
  });
}

/* ================= 事件：链接与最近更新 ================= */
function bindLinkEvents() {
  const wrap = $('#linkList');

  wrap.addEventListener('input', (e) => {
    const t = e.target;

    const groupField = t.closest('[data-group-field]');
    if (groupField) {
      DATA.current.links[groupField.dataset.group][groupField.dataset.groupField] = t.value;
      DATA.persist();
      return;
    }

    const itemField = t.closest('[data-item-field]');
    if (itemField) {
      const gi = Number(itemField.dataset.group);
      const ii = Number(itemField.dataset.item);
      DATA.current.links[gi].items[ii][itemField.dataset.itemField] = t.value;
      DATA.persist();
    }
  });

  wrap.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-group-action]');
    if (!btn) return;
    const gi = Number(btn.dataset.group);
    const action = btn.dataset.groupAction;

    if (action === 'add-item') {
      DATA.snapshot();
      DATA.current.links[gi].items.push({ name: '', url: '', desc: '' });
      DATA.persist();
      renderLinkList();
      updatePreview();
      return;
    }
    if (action === 'delete-item') {
      DATA.snapshot();
      DATA.current.links[gi].items.splice(Number(btn.dataset.item), 1);
      DATA.persist();
      renderLinkList();
      updatePreview();
      return;
    }
    if (action === 'delete-group') {
      const title = DATA.current.links[gi].title;
      if (!window.confirm(`确定删除分类「${title}」及其下所有站点吗？`)) return;
      DATA.snapshot();
      DATA.current.links.splice(gi, 1);
      DATA.persist();
      renderLinkList();
      updatePreview();
    }
  });

  wrap.addEventListener('input', updatePreview);
}

function bindRecentEvents() {
  function saveArticles() {
    DATA.persist();
    renderRecentEditor();
    updatePreview();
  }

  $('#articleForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#articleTitle').value.trim();
    const date = $('#articleDate').value.trim();
    const address = $('#articleUrl').value.trim();
    const existing = DATA.current.articles.find((article) => article.id === editingArticleId);
    const url = SiteData.url(address);
    if (!title || (!url && (address || !existing || existing.url))) {
      toast('请填写标题和有效的 HTTP 或 HTTPS 文章链接。');
      return;
    }
    DATA.snapshot();
    if (existing) Object.assign(existing, { title, date, url });
    else DATA.current.articles.push({ id: uid('post'), title, date, url, tag: 'BLOG' });
    editArticle();
    saveArticles();
    toast(existing ? '已保存文章' : '已录入，可在上方选择展示');
  });
  $('#btnCancelArticle').addEventListener('click', () => {
    editArticle();
    $('#articleTitle').focus();
  });

  $('#articleList').addEventListener('click', (event) => {
    const button = event.target.closest('[data-library-action]');
    if (!button) return;
    const id = button.dataset.articleId;
    const index = DATA.current.articles.findIndex((article) => article.id === id);
    if (index < 0) return;
    const article = DATA.current.articles[index];
    if (button.dataset.libraryAction === 'edit') {
      editArticle(article);
      $('#articleTitle').focus();
      return;
    }
    if (!window.confirm(`删除「${article.title}」，并从最近更新中移除？`)) return;
    DATA.snapshot();
    DATA.current.articles.splice(index, 1);
    DATA.current.featuredArticleIds = DATA.current.featuredArticleIds.filter((selected) => selected !== id);
    if (id === editingArticleId) editArticle();
    saveArticles();
    $('#articleTitle').focus();
  });

  $('#articlePicker').addEventListener('submit', (event) => {
    event.preventDefault();
    const id = $('#articleSelect').value;
    const selected = DATA.current.featuredArticleIds;
    if (selected.includes(id) || !DATA.current.articles.some((article) => article.id === id)) return;
    DATA.snapshot();
    selected.push(id);
    saveArticles();
    const next = $('#articleSelect').disabled ? $('[data-feature-action="remove"]', $('#featuredList')) : $('#articleSelect');
    next?.focus();
  });

  $('#featuredList').addEventListener('click', (event) => {
    const button = event.target.closest('[data-feature-action]');
    if (!button) return;
    const index = Number(button.dataset.index);
    const action = button.dataset.featureAction;
    const selected = DATA.current.featuredArticleIds;
    const target = action === 'up' ? index - 1 : index + 1;
    if (action !== 'remove' && (target < 0 || target >= selected.length)) return;
    DATA.snapshot();
    const [id] = selected.splice(index, 1);
    if (action !== 'remove') selected.splice(target, 0, id);
    saveArticles();
    if (action === 'remove') {
      $('#articleSelect').focus();
    } else {
      const next = $(`[data-feature-action="${action}"][data-index="${target}"]:not(:disabled)`, $('#featuredList'))
        || $(`[data-feature-action="remove"][data-index="${target}"]`, $('#featuredList'));
      next?.focus();
    }
  });
}

/* ================= 导出导入 ================= */
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportJson() {
  try {
    const data = SiteData.clean(DATA.current);
    downloadFile('site.json', JSON.stringify(data, null, 2) + '\n', 'application/json');
    toast('已导出，请上传到仓库的 data 目录');
  } catch (error) {
    toast(error.message);
  }
}

function importJson(text) {
  try {
    const data = SiteData.clean(JSON.parse(text));
    DATA.snapshot();
    DATA.current = data;
    editArticle();
    DATA.persist();
    renderAll();
    updatePreview();
    toast('导入成功');
    return true;
  } catch (error) {
    toast(`导入失败：${error.message}`);
    return false;
  }
}

async function enterAdmin() {
  try {
    await bootAdmin();
    showAdmin();
  } catch (error) {
    const message = $('#loginError');
    message.textContent = `后台加载失败：${error.message}。请通过本地 HTTP 或线上 HTTPS 打开。`;
    message.classList.add('is-visible');
  }
}

/* ================= 启动 ================= */
async function bootAdmin() {
  const response = await fetch('./index.html', { cache: 'no-cache' });
  if (!response.ok) throw new Error('无法读取首页');
  previewTemplate = await response.text();
  await DATA.seed();
  renderAll();
  updatePreview();

  if (bootAdmin.bound) return;
  bootAdmin.bound = true;

  bindEditorTabs();
  bindSiteInfoEvents();
  bindCardEvents();
  bindLinkEvents();
  bindRecentEvents();

  $('#btnAddCard').addEventListener('click', () => {
    DATA.snapshot();
    DATA.current.cards.push({
      id: uid('card'),
      title: '新板块',
      desc: '',
      icon: '📌',
      url: '',
      color: '#2f6bff',
      bg: '#eef3ff',
    });
    DATA.persist();
    renderAll();
    updatePreview();
    toast('已新增，请填写名称和链接');
  });

  $('#btnAddGroup').addEventListener('click', () => {
    DATA.snapshot();
    DATA.current.links.push({ title: '新分类', items: [{ name: '', url: '', desc: '' }] });
    DATA.persist();
    renderLinkList();
    updatePreview();
  });

  $('#btnUndo').addEventListener('click', () => DATA.undo());

  $('#btnSave').addEventListener('click', () => {
    DATA.persist();
    toast('已保存到本浏览器（导出后上传 GitHub 才会线上生效）');
  });

  $('#btnReset').addEventListener('click', async () => {
    if (!window.confirm('用当前发布的数据覆盖本地草稿？')) return;
    try {
      const published = await SiteData.load();
      DATA.snapshot();
      DATA.current = published;
      editArticle();
      DATA.persist();
      renderAll();
      updatePreview();
      toast('已重置为发布数据');
    } catch (error) {
      toast(error.message);
    }
  });

  $('#btnLogout').addEventListener('click', () => {
    if (window.confirm('确定退出登录吗？未导出的改动仍会保留在本浏览器。')) logout();
  });

  $('#btnExportJson').addEventListener('click', exportJson);
  $('#btnRefreshPreview').addEventListener('click', () => {
    updatePreview();
    toast('预览已刷新');
  });

  $('#btnPickFile').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => importJson(String(reader.result));
    reader.readAsText(file);
    e.target.value = '';
  });

  $('#btnImportPaste').addEventListener('click', () => {
    openModal('粘贴导入 site.json', '<textarea class="code-box" id="importText" placeholder="把 site.json 的内容粘贴到这里"></textarea>', [
      { label: '取消', onClick: closeModal },
      { label: '导入', variant: 'btn--primary', onClick: () => {
        if (importJson($('#importText').value)) closeModal();
      } },
    ]);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  const theme = localStorage.getItem('iouu-theme')
    || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;

  $('#loginForm').addEventListener('submit', handleLogin);
  if (isLoggedIn()) {
    await enterAdmin();
  } else {
    $('#loginUser').focus();
  }
});
