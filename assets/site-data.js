'use strict';

const SiteData = (() => {
  function url(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return '';
    try {
      const address = new URL(value.trim());
      return address.username || address.password ? '' : address.href;
    } catch {
      return '';
    }
  }

  const color = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const text = (value) => typeof value === 'string' ? value : '';

  function rows(value, convert, label) {
    if (!Array.isArray(value) || value.some((entry) => !entry || typeof entry !== 'object' || Array.isArray(entry))) {
      throw new Error(`${label}格式有误`);
    }
    return value.map(convert);
  }

  function link(value, label) {
    const raw = text(value).trim();
    const address = url(raw);
    if (raw && !address) throw new Error(`请检查「${label || '未命名'}」的链接，填写完整的 http:// 或 https:// 地址，或留空。`);
    return address;
  }

  function clean(data) {
    if (!data || data.version !== 1) throw new Error('请选择本后台导出的 site.json（版本 1）');
    return {
      version: 1,
      cards: rows(data.cards, (card) => ({
        id: text(card.id), title: text(card.title).trim() || '未命名板块',
        desc: text(card.desc), icon: text(card.icon), url: link(card.url, card.title),
        color: color(card.color, '#2f6bff'), bg: color(card.bg, '#eef3ff'),
      }), '板块'),
      links: rows(data.links, (group) => ({
        title: text(group.title).trim() || '未命名分类',
        items: rows(group.items, (item) => ({
          name: text(item.name).trim() || '未命名站点', desc: text(item.desc), url: link(item.url, item.name),
        }), '分类链接'),
      }), '链接分类'),
      recent: rows(data.recent, (item) => ({
        date: text(item.date), title: text(item.title).trim() || '未命名更新',
        tag: text(item.tag), url: link(item.url, item.title),
      }), '最近更新'),
    };
  }

  async function load() {
    const response = await fetch('./data/site.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`读取站点数据失败（${response.status}）`);
    return clean(await response.json());
  }

  return { clean, load, url };
})();
