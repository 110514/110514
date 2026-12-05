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

  const defaults = Object.freeze({
    name: 'iouu.cc',
    subtitle: "RICARDO'S SPACE",
    iconText: 'i',
    iconImage: '',
    eyebrow: 'PERSONAL NAVIGATION',
    title: '个人\n导航站',
    description: '记录我在这个世界上的所有去处：\n博客 · 相册 · 作品 · 还有更多。',
  });
  const iconMaxBytes = 128 * 1024;
  const iconTypes = ['image/png', 'image/jpeg', 'image/webp'];

  function iconImage(value) {
    const source = text(value);
    if (!source) return '';
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(source);
    const base64 = match?.[2];
    const bytes = base64 ? base64.length * 3 / 4 - (base64.match(/=+$/)?.[0].length || 0) : 0;
    if (!base64 || base64.length % 4 || bytes > iconMaxBytes) {
      throw new Error('图标须为 128 KB 以内的 PNG、JPG 或 WebP 图片');
    }
    return source;
  }

  function upgrade(data) {
    if (data?.version === 2) return data;
    if (data?.version !== 1) throw new Error('请选择本后台导出的 site.json');
    const articles = rows(data.recent, (item) => item, '最近更新').map((item, index) => ({
      ...item, id: `legacy-${index + 1}`,
    }));
    return {
      version: 2, info: { ...defaults }, cards: data.cards, links: data.links,
      articles, featuredArticleIds: articles.map((article) => article.id),
    };
  }

  function featuredArticles(data) {
    const articles = new Map(data.articles.map((article) => [article.id, article]));
    return data.featuredArticleIds.map((id) => articles.get(id)).filter(Boolean);
  }

  function clean(input) {
    const data = upgrade(input);
    const info = Object.fromEntries(Object.entries(defaults).map(([field, fallback]) => [
      field, typeof data.info?.[field] === 'string' ? data.info[field].trim() : fallback,
    ]));
    info.name ||= defaults.name;
    info.title ||= defaults.title;
    info.iconText ||= defaults.iconText;
    info.iconImage = iconImage(info.iconImage);

    const articleIds = new Set();
    const articles = rows(data.articles, (item) => {
      const id = text(item.id);
      if (!id || articleIds.has(id)) throw new Error('文章标识缺失或重复');
      articleIds.add(id);
      return {
        id, date: text(item.date).trim(), title: text(item.title).trim() || '未命名文章',
        tag: text(item.tag), url: link(item.url, item.title),
      };
    }, '文章');
    if (!Array.isArray(data.featuredArticleIds)) throw new Error('已选文章格式有误');
    const featuredArticleIds = [...new Set(data.featuredArticleIds.filter((id) => articleIds.has(id)))];

    return {
      version: 2, info, articles, featuredArticleIds,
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
    };
  }

  async function load() {
    const response = await fetch('./data/site.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`读取站点数据失败（${response.status}）`);
    return clean(await response.json());
  }

  return { clean, load, url, upgrade, featuredArticles, iconImage, iconTypes, iconMaxBytes };
})();
