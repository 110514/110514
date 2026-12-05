# iouu.cc · 个人导航站

Ricardo 的个人门户首页，托管在 GitHub Pages，绑定根域名 `iouu.cc`。

纯静态：**HTML + CSS + 原生 JS，零依赖、无构建、无 CDN**。

## 目录结构

```
.
├── index.html          # 门户首页
├── CNAME               # GitHub Pages 自定义域名（内容：iouu.cc）
├── README.md
└── assets/
    ├── style.css       # 全部样式（含深色模式 / 响应式）
    └── main.js         # 数据配置 + 渲染 + 搜索 + 主题切换
```

## 怎么改内容

所有可变内容都在 `assets/main.js` 顶部的三组数据里，**不用碰 HTML 结构**。

### 1. 四张大卡片 `CARDS`

```js
{
  id: 'blog',                       // 唯一标识
  title: '博客',
  desc: '记录思考与生活',
  icon: '📝',                        // emoji 或单个字符
  url: 'https://blog.iouu.cc/',     // 留空 '' → 卡片显示「待建设」且不可点击
  color: '#2f6bff',                 // 强调色（箭头）
  bg: '#eef3ff',                    // 图标底色
}
```

当前四项：**博客 / 相册 / 项目 / 收藏**。其中「项目」「收藏」的 `url` 为空，显示为待建设。

### 2. 链接列表 `LINKS`

默认是空数组 `[]`，此时整块链接区域不渲染，页面只保留卡片。
以后想加，照这个格式：

```js
const LINKS = [
  { title: '开发', items: [
    { name: 'GitHub', url: 'https://github.com', desc: '代码托管' },
    { name: 'MDN',    url: 'https://developer.mozilla.org' }, // url 留空则显示「—」
  ]},
];
```

### 3. 最近更新 `RECENT`

右侧栏的时间线，示例数据，可整段替换；`url` 留空则不可点击。

## 功能

| 功能 | 说明 |
|---|---|
| 搜索过滤 | 搜索框实时过滤卡片与链接；`/` 或 `Ctrl/Cmd + K` 聚焦，`Esc` 清空 |
| 深色模式 | 右上角按钮切换，首次访问跟随系统偏好，选择存入 `localStorage` |
| 响应式 | ≥1100px 两栏 → <1100px 单栏 → <520px 卡片改为横向窄卡 |
| 无障碍 | 语义化标签、跳转链接、`aria-*`、`prefers-reduced-motion` 动效降级 |
| 空链接安全 | `url: ''` 不会生成 `<a>`，不会出现死链或 404 |

## 本地预览

不能直接双击 `index.html`（相对资源能用，但建议走 HTTP）：

```powershell
# 任选其一
python -m http.server 8080
npx serve .
```

然后打开 <http://localhost:8080>。

## 部署到 GitHub Pages

目标仓库：<https://github.com/110514/110514>（用户名 `110514`）

### 方式一：网页上传（无需安装任何工具，推荐）

1. 打开 <https://github.com/110514/110514>
2. 点 **Add file → Upload files**
3. 把本目录里的 **`index.html`、`assets` 文件夹、`CNAME`、`README.md`** 拖进页面
   （只上传这 4 项；`preview/`、`start-preview.cmd`、`.gitignore` 是本地工具，**不要上传**）
4. 底部 Commit message 填 `init: iouu.cc portal`，点 **Commit changes**

### 方式二：命令行

```bash
git init -b main
git add index.html assets CNAME README.md .gitignore
git commit -m "init: iouu.cc portal"
git remote add origin https://github.com/110514/110514.git
git push -u origin main
```

### 开启 Pages

1. 仓库 **Settings → Pages**
2. Source 选 `Deploy from a branch`
3. 分支 `main`，目录 `/ (root)` → **Save**
4. 等 1~2 分钟，先访问 <https://110514.github.io/110514/> 确认能打开
5. 回到 **Custom domain** 填 `iouu.cc` → Save，等 DNS 检查通过后勾选 **Enforce HTTPS**

### Cloudflare DNS

| 类型 | 名称 | 内容 | 代理 |
|---|---|---|---|
| A | `@` | `185.199.108.153` | DNS only |
| A | `@` | `185.199.109.153` | DNS only |
| A | `@` | `185.199.110.153` | DNS only |
| A | `@` | `185.199.111.153` | DNS only |
| CNAME | `www` | `110514.github.io` | DNS only |

> 用 GitHub Pages 的域名务必把 Cloudflare 橙色云朵**关掉（DNS only）**，否则 HTTPS 证书会报错。

## 本地预览失败时的备用办法

直接**双击 `index.html`** 即可在浏览器中打开。
本页不依赖 `fetch` 或任何外部资源，用 `file://` 打开展示效果完全一致。

## 许可

个人项目，保留所有权利。
