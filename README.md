# HELLDIVERS 2 // 超级地球配装器 & 队友下毒抽签

纯前端静态网页工具，支持 **自用配装 / 盲盒专用库双分区管理**、**加密暗码队友下毒抽签（含回旋镖模式）**、**战争债券解锁过滤**、以及 **本地 Wiki 游戏图标**。

---

## 一、如何发给朋友一起玩？（推荐 2 种免费方式）

> **为什么不建议直接发 zip 让朋友双击 `index.html` 打开？**
> 1. 现代浏览器出于安全限制会拦截 `file://` 协议加载 ES Module 脚本，直接双击打开会白屏；
> 2. 本地 `localStorage` 存档按网址（Origin）隔离，每次换目录解压都会丢存档。

### 方式 1：Cloudflare Pages 直接拖放上传（最零门槛，国内访问快）
1. 在项目根目录运行 `pnpm run release`，生成 `release/hd2-builder-v1.0.0.zip`。
2. 打开 [Cloudflare Pages](https://pages.cloudflare.com/) → 创建项目 → 选择 **Direct Upload（直接上传）**，把 zip 拖进去即可获得一个永久 HTTPS 链接发给朋友。
3. **后续更新**：重新运行 `pnpm run release`，把新 zip 再拖进去覆盖部署；朋友打开网页时会自动在顶部看到**「检测到新版本，点击立即刷新」**提示，且本地军械库存档**完全保留**。

### 方式 2：GitHub Pages 自动部署（最省心）
1. 将本项目推送到 GitHub 仓库（`main` 分支），在仓库 Settings → Pages 中将 Source 设为 **GitHub Actions**。
2. 仓库已内置 `.github/workflows/deploy.yml`，以后每次 `git push` 都会自动跑测试、构建并上线。

---

## 二、后续游戏更新新债券 / 新装备怎么办？

1. **同步最新 Wiki 数据与图标**：
   ```powershell
   pnpm run sync-data
   ```
   脚本会自动拉取最新武器、战略配备、护甲、被动、强化资源和全部 `.webp` 图标，并在终端列出尚未翻译的新增 ID。
2. **补充中文翻译（可选）**：
   在 `src/data/zh-CN.json` 中补上新增装备的中文名与俗称（即使暂未翻译，前端也会自动回退显示英文原名，不影响正常使用）。
3. **升级版本号并发布**：
   修改 `package.json` 中的 `version`（如 `1.0.1`），运行 `pnpm run release` 生成新版 zip，或 `git push` 触发自动部署。
