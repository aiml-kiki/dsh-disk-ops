# dsh-disk-ops 发布与插件市场提交手册

> 一次发布 = npm 包、git 仓库、GitHub Release、自有市场索引、社区目录 PR 五个面。
> 本文件是唯一流程来源；`PUBLISH.md` 只放机制说明和当前状态。
> 发布完成后跑 `npm run release:verify -- --final` 再关单。

## 0. 发布前必须确认

```bash
cd /Users/pason/Documents/deepseek-harness/default-workspace/disk-ops
git status --short                 # 必须是干净的，或明确知道哪些是本地草稿
git fetch origin main --tags
git status -sb                     # 确认没有落后 origin/main
```

- `package.json` 版本只增不减；**同一版本永远不要重复 publish**。
- `CHANGELOG.md` 顶部要有当前版本小节。
- README 引用的图片必须存在，且图片已经脱敏（不要出现真实工作区名、`/Users/<name>`、会话标题、产物名）。
- 内部设计稿不要进 npm 包；`scripts/publish.mjs` 只打包 `screenshots.json` 中的公开 PNG：
  `docs/home-0.3.png`、`docs/dsh-0.3.png`、`docs/artifacts-0.3.png`。
- 仓库根的 `cordis.patch.yml` 必须是发布形态（`name: dsh-disk-ops`），**不能**含 `file://`；本地安装会覆盖它，提交前用：
  `cp cordis.patch.publish.yml cordis.patch.yml`

## 1. 构建、测试、打包

```bash
npm run publish:check
# 等价于 scripts/publish.mjs：build client + node --test + stage + npm pack + 校验
```

产物：`build/dsh-disk-ops-<version>.tgz`。

再跑本地审计：

```bash
npm run release:verify
```

它会检查：

- tarball 里只有 3 张公开截图，没有 `tests/`、`src/`、`dist/`、内部设计稿；
- `cordis.patch.yml` 无 `file://`、无本机绝对路径；
- README 引用的图片都在 tarball 里；
- tarball 文本里没有真实工作区名/家目录路径；
- 包清单是 28 个左右文件（0.2.1 为 28 files / ~547 KB）。

## 2. npm 发布

```bash
npm whoami --registry=https://registry.npmjs.org
npm publish ./build/dsh-disk-ops-<version>.tgz \
  --registry=https://registry.npmjs.org --access public
```

2FA 的两种处理：

- 终端提示 `Press ENTER to open in the browser...`：按回车，在浏览器完成认证；
- 用验证器 App：加 `--otp=你的6位验证码`。

常见返回：

| 返回 | 含义 | 处理 |
|---|---|---|
| `+ dsh-disk-ops@x.y.z` | 已接受，进入 registry 处理 | 等 1–3 分钟 |
| `EOTP` | 缺 2FA | 重跑并完成浏览器/OTP |
| `E404` | 当前账号不是 owner | `npm owner ls dsh-disk-ops`；用 owner 账号登录 |
| `EPUBLISHCONFLICT` | 版本已存在 | 升版本后重打，不要重复发同版本 |

**不要因为 `npm view` 立刻 404 就重新发布。** registry 传播有延迟，先轮询：

```bash
curl -sS "https://registry.npmjs.org/dsh-disk-ops/<version>?t=$(date +%s)" \
  -o /tmp/pkg.json -w '%{http_code}\n'
jq -r '.version, .dist.tarball' /tmp/pkg.json
```

看到 200 和正确 tarball 后，再继续后面步骤。

## 3. git 提交与推送

发布包验证通过后再提交：

```bash
git add -A
git commit -m "release: dsh-disk-ops <version>"
git fetch origin main --tags
git rebase origin/main        # 如果远端有更新；只解决自己的文件冲突
git push origin main
git push origin "v<version>"
```

如果 `git push` 因网络超时失败：

- 先 `curl -I https://github.com` 确认不是全局断网；
- 重试 `git fetch` / `git push`；
- 仍失败时可用 GitHub API 更新文件并创建 commit，再 `git fetch` 同步；
- 不要用 `--force` 覆盖远端。

## 4. GitHub Release

Tag：`v<version>`，附件：`build/dsh-disk-ops-<version>.tgz`。

Web UI 步骤：Releases → Draft a new release → 选择/创建 tag → 上传 tarball → Publish release。

Release notes 至少写：

- 本版新增/修复；
- npm 链接；
- 附件名。

验证附件 URL：

```text
https://github.com/aiml-kiki/dsh-disk-ops/releases/download/v<version>/dsh-disk-ops-<version>.tgz
```

## 5. 自有市场索引

版本发布成功后：

```bash
node scripts/market-index.mjs
```

它会从 `package.json` 读取版本，写 `market/index.json`。检查：

```bash
jq -r '.plugins[0].versions[0].version' market/index.json
```

提交并推送：

```bash
git add market/index.json
git commit -m "market: dsh-disk-ops <version>"
git push origin main
```

DSH 设置 → 插件市场添加：

```text
https://cdn.jsdelivr.net/gh/aiml-kiki/dsh-disk-ops@main/market/index.json
```

`cdn.jsdelivr.net` 有 CDN 缓存；刚推送后可能还是旧版本，等 1–5 分钟或加 `?t=` 验证。

## 6. 社区目录 PR（awesome-dsh-plugin）

目标文件固定为：

```text
data/plugins/aiml-kiki__dsh-disk-ops.yml
```

只改这一个文件，不要动 README 或其他插件条目。内容模板（不要带注释）：

```yaml
url: https://github.com/aiml-kiki/dsh-disk-ops
name: aiml-kiki/dsh-disk-ops
category: tools
description:
  en: Treemap disk inspection with reviewed cleanup, DSH workspace health, session archive/pin, and a read-only artifact library for macOS.
  zh: 用树图查看 macOS 磁盘占用并生成可审计的清理计划；同时查看 DSH 工作区健康、归档/固定历史会话、只读产物库。
icon: https://raw.githubusercontent.com/aiml-kiki/dsh-disk-ops/main/assets/icon-512.png
tarball: https://github.com/aiml-kiki/dsh-disk-ops/releases/download/v<version>/dsh-disk-ops-<version>.tgz
```

流程：

1. 先同步 fork：`POST /repos/aiml-kiki/awesome-dsh-plugin/merge-upstream`（branch=main）。
2. 从 upstream main 的 SHA 建分支，不要从旧 fork main 建。
3. 用 Contents API 更新 `data/plugins/aiml-kiki__dsh-disk-ops.yml`，只改这一个文件。
4. 向上游 `awesome-dsh-plugin/awesome-dsh-plugin:main` 开 PR。
5. PR 标题：`Update dsh-disk-ops to <version>`；body 写 npm / release 链接和变更点。
6. 等 CI；`mergeable_state` 应为 `clean`，变更文件数应为 1。

当前已开 PR 示例：<https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/19834>

## 7. 发布后验收

```bash
npm view dsh-disk-ops version --registry=https://registry.npmjs.org
npm run release:verify -- --final
git status --short
```

`--final` 额外检查：

- `market/index.json` 的版本 = `package.json` 版本；
- 社区 YAML 的 tarball 指向当前版本；
- 工作区干净。

手工再确认：

- npm tarball URL 200；
- GitHub Release 附件存在；
- jsDelivr 索引返回当前版本；
- 社区 PR CI 通过。

## 8. 最容易踩的坑

| 坑 | 现象 | 预防 |
|---|---|---|
| 直接提交 `cordis.patch.yml` | 包里带 `file:///Users/...` | 提交前 `cp cordis.patch.publish.yml cordis.patch.yml` |
| 把内部设计稿打进包 | npm 包 5 MB，泄露真实工作区名 | `scripts/publish.mjs` 只拷 3 张公开截图 |
| 用过旧 README 图 | 配图仍是真实路径 | 打图后检查 `docs/home-0.2.png` 等 3 张 |
| 发布后马上 `npm view` 404 | 误以为失败，重复 publish | 轮询 registry endpoint 1–3 分钟 |
| 2FA 没完成 | `EOTP` | 浏览器认证或 `--otp` |
| fork 落后 upstream | PR 带无关 commit / 文件冲突 | 先 merge-upstream，再从 upstream SHA 建分支 |
| 改了别人的目录条目 | PR 涉及多个 YAML | 只改 `aiml-kiki__dsh-disk-ops.yml` |
| 用 `latest/download/` 带版本文件名 | 下次发版 404 | 固定 tag URL，或附件名不带版本 |
| 版本已发布还重跑 | `EPUBLISHCONFLICT` | 版本只增不减 |

## 9. 快速复制区

一次发版的命令骨架：

```bash
cd "$(git rev-parse --show-toplevel)"

# 1) preflight
git fetch origin main --tags
cp cordis.patch.publish.yml cordis.patch.yml

# 2) build + audit
npm run publish:check
npm run release:verify

# 3) npm
npm publish "./build/dsh-disk-ops-$(node -p "require('./package.json').version").tgz" \
  --registry=https://registry.npmjs.org --access public
# 等 registry 传播后再继续

# 4) git
git add -A
git commit -m "release: dsh-disk-ops $(node -p "require('./package.json').version")"
git push origin main

# 5) release + market
#    GitHub UI 上传同版本 tarball
node scripts/market-index.mjs
git add market/index.json market/awesome-dsh-plugin.yml
git commit -m "market: dsh-disk-ops $(node -p "require('./package.json').version")"
git push origin main

# 6) final audit
npm run release:verify -- --final
```


## 8. 流量与曝光清单

发布不是终点；DSH 插件目前主要靠三条发现路径，发布时一起做：

1. **npm 包页**：`keywords` 覆盖 `dsh-plugin`、`dsh`、`macos`、`disk-cleanup`、`disk-space`、`session-management`、`artifact-library`、`trash-undo`；README 首屏放 3 张示例数据截图和一句差异说明，用户 10 秒内能看懂“清理 + DSH 资产”不是普通清缓存。
2. **GitHub**：仓库 topics 设 `dsh-plugin`、`dsh`、`macos`、`disk-cleanup`、`disk-space`、`session-management`；Release 标题写 `dsh-disk-ops 0.3.4 — disk cleanup + DSH workspaces`，正文放 npm 一行安装、三张截图链接、本版变更和废纸篓撤回说明。
3. **社区目录/市场索引**：`market/index.json` 给 DSH Settings → Plugin Market 直接添加；`awesome-dsh-plugin` 是 dshmarket.com 和 DSH Discover 的数据源，PR 文件固定为 `data/plugins/aiml-kiki__dsh-disk-ops.yml`。更新 `tarball` 到当前版本，description 同时写“清理 + 工作区 + 产物库 + 撤回”。
4. **检索验证**：用社区目录 `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` 搜索包名，确认真的被收录；当前检索 `dsh-disk-ops` 为 0 条，说明尚未进目录，这是比改 README 更大的曝光缺口。
5. **发布后复测**：`npm view dsh-disk-ops version`、jsDelivr 市场索引、社区目录搜索三处都显示新版本，才算被发现；否则用户只能从 GitHub 或本地安装。
