# iouu.cc 个人导航站

门户由 HTML、CSS 和原生 JavaScript 构成，部署在 GitHub Pages。首页和管理后台使用同一份发布数据 `data/site.json`。

## 使用管理后台

1. 打开 `admin.html`。线上更新后，入口为 <https://iouu.cc/admin.html>。使用约定的 `admin` 账号和口令登录。
2. 在「板块卡片」新增、编辑、删除或调整顺序。未启动的板块把链接留空，首页会显示「待建设」。也可以编辑链接分类和最近更新。
3. 在右边查看草稿预览。草稿自动存入当前浏览器。用「重置为发布数据」可以恢复当前站点内容，也可以导入以前导出的文件。
4. 选择「导出 site.json」。到 [GitHub 的 data 目录](https://github.com/110514/110514/tree/main/data)，上传同名文件并提交到 `main`。等 Pages 部署完成后，访客就能看到更新。

登录口令在浏览器内校验，仅用于避免误入。GitHub 仓库的写入仍由 GitHub 账号权限控制。站点配置会公开发布，适合存放公开的栏目和链接。

## 本地预览

本地使用 HTTP，以便首页和后台读取 JSON。Windows 可双击项目中的 `start-preview.cmd`，保持窗口打开，然后访问 <http://127.0.0.1:8080/admin.html>。也可以在项目目录运行 `python -m http.server 8080 --bind 127.0.0.1`。关闭启动窗口即可结束服务。

## 首次部署后台

解压升级包，将 `index.html`、`admin.html`、`assets/` 和 `data/` 上传到 [110514/110514](https://github.com/110514/110514) 的 `main` 根目录，保留目录结构。包内的 `CNAME` 保存现有自定义域名 `iouu.cc`。之后的板块内容更新只需替换 `data/site.json`。
