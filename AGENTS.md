# AGENTS.md — 工作约定（对所有 agent 生效）

## Git worktree 规则（强制）

凡是会修改某个项目仓库的工作，一律在专用 git worktree 内进行，**不允许直接改
该项目的主检出（默认分支）**。

### 位置

统一放在按计划分组的平铺目录 **`D:\autostack\.wt\<组名>\<项目名>\`**（Plan 529 布局；
`.wt` 根不受任何仓库管理）。组名规则 `musk-<NNN>`（本项目 plan）或
`<任务名>`（无 plan 场景）。示例：`.wt/musk-060/auto-musk`。不要放项目根、
系统临时目录或项目内部（旧 `.worktrees/` 已因 2026-09-03 删除事故退役，仅剩
在途计划就地跑完）。

**红线**：worktree 内**禁止创建任何 junction/symlink**——`git worktree remove`
的递归删除会穿透链接删掉目标仓内容（事故实测复现）。跨仓依赖按解析序：
`$AUTO_LANG_ROOT/$AUTO_AI_ROOT 等 env 覆盖 → 组内 ../auto-lang 等兄弟 →
D:/autostack/<repo> 主检出`。

### 命名

| 场景 | worktree 组 / 分支名 | 示例 |
|:---|:---|:---|
| 本项目、有对应 plan | 组 `musk-<NNN>`，分支 `plan-<NNN>-dev` | `.wt/musk-060/auto-musk` |
| 本项目、无对应 plan | 组 `<任务名>`，分支 `<项目名>-dev-<n>` | `.wt/vendor-bump/auto-musk` |
| 因本项目而改的外部依赖项目 | 同组并排开依赖项目 worktree，分支 `<本项目名>-dev` | `.wt/musk-060/auto-lang`（分支 `auto-musk-dev`） |

分支名与 worktree 目录名解耦（目录名恒为项目名）。本仓库 `/auto-plan:*` 流程走
第一行命名；其余场景按第二行。第三行适用于任何"顺带要改依赖库"的任务——同组
并排使 `../auto-lang` 相对路径直接成立，**不再用 junction**。

### 收尾（rebase 后快进合回 + 清理）

任务或计划完成后（保持主分支线性历史，不产生 merge commit）：

```powershell
# ① 在 worktree 内：把主分支最新提交 rebase 到开发分支之下
pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/<组>/<项目>   # 必须输出 clean 才继续
git rebase main                   # 冲突就地解决；触碰代码后重跑受影响验证
pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/<组>/<项目>   # rebase 后再验一次 clean
# ② 在主检出：快进合回并清理
git merge --ff-only <dev-branch>  # 必须快进成功；失败说明 rebase 未做完，回 ①
git worktree remove D:/autostack/.wt/<组>/<项目>
git branch -d <name>              # 删掉对应的开发分支
# 组内已无兄弟 worktree 时删除组目录：rmdir D:/autostack/.wt/<组>
```

- 开发分支是临时本地分支（远程只有主分支），rebase 改写它是安全的；
  主分支历史只增不改。`--ff-only` 失败不得改用普通 merge 兜底，回 ① 处理。
- 有收据/评审证据绑定了 rebase 前的 commit hash 时，用 `git range-diff`
  验证补丁逐条等价，并在收据里记录旧→新映射。
- 依赖项目的 worktree 不等整体收尾——一旦本项目消费了改动（集成验证/锁文件更新
  通过），就尽快合回该依赖项目的主分支并清理，不留悬挂 worktree。
- 合回前 worktree 必须干净；有未提交改动时先向用户确认，不要静默丢弃。
- 离开 worktree 前，确认主分支上是已知良好的状态再继续后续工作。

### DSH 源码级移植与编号

2026-12-13 起按[设计 014](docs/designs/014-native-harness.md)和[移植路线](docs/roadmaps/native-harness.md)执行。新一代从 PLAN-001 编号。只在 `docs/plans/` 与 `docs/plans/archived/` 两层的直接数字文件中分配和查找当前代计划。历史 `docs/plans/archived/pre-dsh/` 独立保留原号，用路径引用，禁止派工。旧 108–111 及 `harness/` 是 M0 原型，旧 112–119 已取消。

固定上游源码、配置和测试是验收依据。优先验证和补齐 Auto 及标准库，复杂缺口按设计 §4 记录后再考虑窄 Rust/FFI 绑定。复审检查实际符号、分支与双端运行结果。

### 与 plan 流程的分工

auto-plan 技能由 auto-ai 仓库的 `.agents/skills/` 维护。

先用 `/auto-plan:design` 讨论涉及长期设计或多个交付切片的需求，维护 Design 与
Roadmap。设计明确的局部变更可以直接用 `/auto-plan:new`。路线记录 Plan 的顺序与
前置，Plan 自包含实施、测试设计、验收和跟踪。长期设计、路线、计划、正式复审和
交付报告统称 Specs，逐步采用 `docs/designs/`、`docs/roadmaps/`、`docs/plans/`、
`docs/reviews/`、`docs/reports/`。仍被当前产品和在途计划引用的现行规范，按已有
路径办理，等来源与工具迁移后再迁。

调度模型读 Roadmap 与 Plan 的真实状态，直接调用
`/auto-plan:{work,review,merge}`。默认按路线依次交付，依赖和写入范围独立的工作
可在各自 worktree 并行。每个 Plan 由单一调度者推进并在主检出的 `docs/plans/`
维护共享草稿和进度。既有 Relay 持有的 Plan 交接写入权后再接手。
`/auto-plan-goal` 是单 Plan 的便捷入口。

代码和实质文档改动进专用 worktree。work 建 `plan-<NNN>-dev` 并在其中实施，
review 在同一树的已提交基线上复验。merge 核验快进落地后，发布正式交付报告、
回标关联状态并归档 Plan，然后执行受保护的 worktree 和产物清理。
