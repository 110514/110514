'use strict';

(() => {
  const key = 'iouu-theme';
  const root = document.documentElement;
  const button = document.getElementById('themeToggle');
  const preview = window !== window.top && document.getElementById('previewData');
  const system = window.matchMedia('(prefers-color-scheme: dark)');

  function apply(theme) {
    const changed = root.dataset.theme !== theme;
    root.dataset.theme = theme;
    const dark = theme === 'dark';
    button.setAttribute('aria-pressed', String(dark));
    button.title = dark ? '切换浅色模式' : '切换深色模式';
    if (changed) document.dispatchEvent(new Event('iouu-theme-change'));
  }

  let storage;
  let saved;
  if (!preview) {
    try {
      storage = localStorage;
      saved = storage.getItem(key);
    } catch { /* 存储受限时仍可切换 */ }
  }
  apply(preview ? root.dataset.theme : resolve(saved));

  function resolve(value) {
    return value === 'dark' || value === 'light' ? value : (system.matches ? 'dark' : 'light');
  }

  button.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { storage?.setItem(key, theme); } catch { /* 当前页面仍可切换 */ }
    apply(theme);
  });

  if (storage) {
    window.addEventListener('storage', (event) => {
      if (event.storageArea === storage && (event.key === key || event.key === null)) apply(resolve(event.newValue));
    });
  }
})();
