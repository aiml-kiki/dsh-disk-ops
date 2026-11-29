# dsh-disk-ops

DSH Desktop 的本机磁盘与历史资产插件（[aiml-kiki/dsh-disk-ops](https://github.com/aiml-kiki/dsh-disk-ops)）。

0.2.0 把面板拆成两个顶层视图：

- **空间**：容量、treemap、目录内容 / 大文件、可清理建议与计划。回答“空间去哪了、能清什么、清得安全吗”。
- **DSH 数据**：工作区健康、历史会话（打开 / 归档 / 固定）、产物只读库、缓存摘要。回答“这个项目占多少、历史留下了什么”。

> 会话没有删除 API；归档只从列表收起，不释放磁盘。产物是 workspace 文件引用，P0 只读，不提供删除。

![空间视图](docs/home-0.2.png)

![DSH 数据](docs/dsh-0.2.png)

## 安装

本机开发：

```bash
cd disk-ops
node scripts/build-client.mjs      # 可选：只重建 client
node scripts/install.mjs --dist    # 生成 dist/<hash>/ 与 cordis.patch.yml
```

然后用 DSH 插件管理器把本目录作为本地 bundle 安装：

```text
plugin_manager install_bundle target="$PWD"
```

已安装同版本时先 `remove_bundle` 再 `install_bundle`；Client 改动后刷新一次页面。

发布版（npm registry）：

```text
plugin_manager install_bundle target="dsh-disk-ops@0.2.1" registry="https://registry.npmjs.org"
```

发布流程、检查清单与市场索引见 [PUBLISH.md](PUBLISH.md)；完整发布/提交流程见 [RELEASE.md](RELEASE.md)。

GitHub Release：<https://github.com/aiml-kiki/dsh-disk-ops/releases/tag/v0.2.1>

插件市场索引：`https://cdn.jsdelivr.net/gh/aiml-kiki/dsh-disk-ops@main/market/index.json`

## 空间

- 顶部 **可安全释放** Hero：一眼看到可回收量与项数；`全选安全项` 与 `查看清理清单` 分开。
- 左侧 **空间地图**：面积 = 占用；**按类别和目录分配不同色系**（相邻目录不同色），绿点 = 可清理；顶部有 `← 上一级` / `家目录`，也支持 `Alt+↑` 返回；单击下钻、双击在 Finder 中显示。
- 地图下方 **目录内容 / 大文件 Top 10**：目录内容列出当前层全部条目；行尾 `…` 生成手动计划。
- 右侧 **清理清单**：跟随当前目录过滤，可在“当前目录 / 全部建议”间切换；按类别分组，勾选进入同一个篮；底部 sticky 合计 + `生成计划`。
- 联动：地图和目录表显示“n 项可清理”，点击进入该目录并定位到清单；跨目录已选项会提示“含 n 项在其他目录”。
- 选择：目录表和大文件表**行首都有复选框**，表头可全选当前列表；选中后底部出现`生成删除计划`，计划卡会标注“手动项/规则外”。
- 清理篮：已选项固定显示在右栏顶部，按**内容类型**（应用缓存 / 开发缓存 / 日志 / 系统数据 / 项目数据 / 用户文件 / PDF / 压缩包…）汇总并逐条列出；支持单条 `×` 移出与一键清空。
- 计划 → 确认 → 移入废纸篓；手动删除同样走计划，并显示“不在清理规则内”的警告。
- 缓存优先、后台刷新；TCC 目录只统计不展开；不申请 Full Disk Access。

## DSH 数据

- **工作区健康**：9 个分组（8 个工作区 + 未归属），显示磁盘占用、会话数、产物数、最近会话；缺失目录标 `目录缺失`。
- **会话**：打开（`uiWorkspace.openSession`）、归档 / 取消归档、固定 / 取消固定；运行中的会话不能归档。归档旁明确写“不释放磁盘”。
- **产物库**：只收显式 `deliverables/presented`；显示大小、工作区、原会话、交付次数；支持搜索、类型过滤、只看敏感 / 缺失 / 重复。
- **产物详情**：打开原会话、在 Finder 显示、复制路径、标记保留 / 忽略；P0 没有删除按钮。
- **隐私模式**：一键模糊标题与路径；敏感产物（简历 / 合同等）默认打标。
- **缓存摘要**：compile-cache、attachments 等只报告；建议退出 DSH 后清理，不在运行中删除。

产物视图：

![产物库](docs/artifacts-0.2.png)

## 命令与工具

```text
/disk scan [path] [--refresh]      # 一层目录 + 建议
/disk big [--min 100MB]            # 大文件 Top
/disk status                        # 容量与数据目录
/disk rules                         # 规则表
/disk clean                         # 生成清理计划（不删除）
/disk clean --confirm <token>       # 执行该计划（移入废纸篓）
/disk trash-empty --confirm <count> # 永久清空废纸篓，需输入当前条目数
dsh-disk <同上>                     # 不带 DSH 的 CLI
```

agent 侧：`disk_scan`（只读）、`disk_clean`（`plan` → `commit`，commit 会弹用户确认）。

## 数据文件

```text
$DSH_HOME/disk-ops/
├── rules.json            # 可选：rules / ignore / neverDelete
├── audit.ndjson          # 清理审计，5MB 轮转 ×3
├── dsh-index.json        # DSH 数据索引缓存，1h
├── dsh-flags.json        # 产物保留 / 忽略标记
├── dsh-actions.ndjson    # 会话归档 / 固定动作审计
└── cache/                # 每层磁盘扫描缓存，24h
```

## 安全模型

- 只删家目录内、规则命中、非保护路径；路径先规范化再 `realpath`，越界即拒。
- 计划不可变、10 分钟过期，含 dev/inode/mtime/size；执行前逐条重新校验。
- 删除默认 `osascript` 调 Finder 移到废纸篓（保留“放回原处”），失败回退 `mv ~/.Trash`。
- 永久删除只有 `trash-empty`，必须输入当前条目数。
- 不做一键全清，不 sudo，不申请 FDA。
- 会话没有删除 API，插件也不提供绕过索引的“高级删除”。
- 产物删除不在 P0；P1 若做，必须显示“会断开会话卡片链接”，并走计划 / 废纸篓 + 审计。

## 开发

```bash
node --test tests/*.test.mjs
node scripts/build-client.mjs    # client bundle（模板 + 面板 + 共享纯函数）
node scripts/install.mjs --dist  # 重建 dist/<hash> 并更新 patch
node scripts/publish.mjs         # 构建 + 测试 + 打包 + 校验
```

Host 代码改动需要重装 bundle（ESM 缓存）；Client 代码改动重装后刷新页面。
`scripts/install.mjs` 用内容哈希生成 `dist/<rev>/`，避免 `file://` URL 不变导致旧模块被缓存。

## 已知限制

- 仅 macOS；体积按实际占用块（`du`）计，APFS 克隆共享块会重复计。
- 无全盘访问时部分目录不可读，报告标“部分结果”。
- 首次扫描未缓存的深层目录仍可能花数秒（预算 8s，超时标 partial）。
- DSH 会话/产物服务不可用时，`DSH 数据` 会显示降级提示，不显示 0。
- 工作区路径在家目录外时，磁盘扫描只读、不保证可定位。

MIT。设计理由与取舍见 [DESIGN.md](DESIGN.md)。
