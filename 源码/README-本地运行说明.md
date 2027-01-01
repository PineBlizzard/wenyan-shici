# 文言实词刷题 · 网页版｜工程源码说明

这份代码是从线上应用导出的完整工程快照（**2026-12-26，提交 `21311bb`**，提交号同时写在根目录 `commit.txt`）。
不是片段、不是示例，是真正在跑的那一套，包含第一轮到第四轮的全部优化成果。

---

## 一、先看这个：能做什么、不能做什么

| 能做 | 不能做 |
|---|---|
| 完整阅读前后端源码，学习每个功能怎么实现 | 复制到你另一个平台账号下直接发布（依赖平台运行时） |
| 在上面二次开发，改完回平台重新发布 | 纯本地一键跑起来（数据库连接由平台注入，`.env` 里没有） |
| 用 `database\init.sql` 在空库上一键重建出与线上一致的结构和题库 | 脱离平台运行时、不配任何变量就启动服务端（见第三节） |

**一句话**：代码是完整的、可读的、可做参考和二次开发的；但它是一套**依赖平台运行时的全栈应用**，不是双击就能跑的独立软件。

> ✅ **建库这一步现在是准的**：`database\init.sql` 已于 2026-12-26 重新生成并**在空库上实跑验证**——11 张表、22 个索引、574 道题、六组 112·105·95·84·94·84，重复执行幂等（PGlite / PG17 WASM 上 12 项断言全 PASS）。

---

## 二、技术栈与目录结构

**栈**：NestJS 10（服务端）+ React 19 + Vite 8（前端）+ Drizzle ORM + PostgreSQL 14+；样式用 Tailwind 4 + Radix。
工程基于平台的 `fullstack-nestjs-template` 脚手架，所以你会看到一些平台自带的模板文件（`hello`、`view` 模块、`ExamplePage`），它们和应用功能无关，可以忽略。

```
源码\                             293 个文件（292 个跟踪文件 + 本说明）／zip 约 620 KB
├─ client\                       前端
│   └─ src\
│       ├─ pages\wenyan\         学生端 16 个页面
│       │   ├─ EntryPage.tsx              进入页（班级码 + 昵称）
│       │   ├─ MenuPage.tsx               主菜单（含未完成练习卡、上次配置卡）
│       │   ├─ GroupSelectPage.tsx        六个分组选择
│       │   ├─ WordSelectPage.tsx         120 词单字选择
│       │   ├─ AmountPage.tsx             题量选择
│       │   ├─ QuizPage.tsx               答题页（上一题回看、判分、报错、续做、词典抽屉）
│       │   ├─ ResultPage.tsx             结算页（四档文案）
│       │   ├─ WrongQuestionsPage.tsx     个人错题本（可跳词典）
│       │   ├─ WrongReviewSetupPage.tsx   错题重做设置页（按分组 / 按义项 + 题量）
│       │   ├─ RecordsPage.tsx            我的记录（进行中/未完成/正常 三态）
│       │   ├─ RecordDetailPage.tsx       某次练习的逐题明细
│       │   ├─ LeaderboardPage.tsx        排行榜两榜
│       │   ├─ ClassWrongPage.tsx         班级共用错题本
│       │   ├─ DictionaryPage.tsx         实词词典首页（六组 + 搜索）
│       │   ├─ DictionaryWordPage.tsx     单字详情（义项 / 例句 / 本人义项掌握度）
│       │   └─ MyStatsPage.tsx            我的统计（作答量、正确率、错词 TOP10）
│       ├─ pages\admin\          管理端 8 页签
│       │   ├─ AdminPage.tsx              入口与口令校验
│       │   ├─ AdminStatsPanel.tsx        【错误排行与标记】主面板
│       │   ├─ AdminWrongGroupView.tsx    错题排行·按六个组归类
│       │   ├─ AdminReportGroupView.tsx   题目报错标记·按组归类（可改状态）
│       │   ├─ AdminQuestionsPanel.tsx    题库编辑（改题必填原因）
│       │   ├─ QuestionChangeHistory.tsx  变更历史（改动前后对比）
│       │   ├─ AdminHealthPanel.tsx       数据自检（7 项只读健康指标）★第四轮
│       │   ├─ AdminLeaderboardResetPanel.tsx  排行榜赛季重置与撤销
│       │   ├─ AdminUsersPanel.tsx / AdminSessionsPanel.tsx
│       │   ├─ AdminExportPanel.tsx       CSV 导出（含题库变更日志）
│       │   └─ AdminSettingsPanel.tsx     班级码 / 管理口令
│       ├─ components\wenyan\
│       │   └─ WordSenseDrawer.tsx        答题页底部词典速查抽屉 ★第四轮
│       ├─ lib\
│       │   ├─ wenyan.ts                  本地答题状态（localStorage）、下载、滚动
│       │   ├─ quiz-flow.ts               取题/开始练习流程
│       │   ├─ last-practice.ts           上次练习配置卡
│       │   └─ api-error.ts               错误文案分级
│       └─ api\  hooks\  types\  utils\
├─ server\
│   ├─ modules\wenyan\           全部业务逻辑
│   │   ├─ student.*               进入、选词、取题、个人统计
│   │   ├─ practice.*              答题写入、错题累计、三档抽取、统一收尾
│   │   ├─ stats.*                 排行榜（含赛季重置）、错题聚合、个人记录
│   │   ├─ dictionary.*            词典只读接口 + 义项级掌握度 ★第四轮
│   │   ├─ class.*                 班级与设置
│   │   ├─ admin.*                 管理端全部操作（含变更日志、数据自检）
│   │   ├─ csv.util.ts             CSV 导出（UTF-8 BOM，WPS 不乱码）
│   │   └─ wenyan.helpers.ts       公共口径（如来源标签）
│   ├─ database\schema.ts          Drizzle 表结构定义（11 张表全在这里）
│   └─ common\                     异常过滤器、响应包装、常量
├─ shared\
│   ├─ api.interface.ts            前后端共享的接口类型（含 EXPECTED_GROUP_COUNTS = [112,105,95,84,94,84]）
│   └─ text.ts                     文本清洗与昵称计长（前后端共用）
├─ database\init.sql               939 行 / 245,753 B：11 张表 + 22 索引 + 574 题种子（空库实跑已验证）
├─ scripts\                        dev.sh / build.sh 等（bash 脚本）
├─ .env                            只有 3 个日志开关，**没有任何密钥**
├─ .npmrc                          依赖源指向 npmmirror（国内可直连）
├─ AGENTS.md                       平台生成的项目说明
├─ commit.txt                      导出时的完整提交号
└─ package.json / tsconfig*.json / vite.config.ts / tailwind.config.ts ...
```

### 想学某块逻辑，去这几个文件

| 你想看的东西 | 位置 |
|---|---|
| 排行榜两个榜的统计口径（含 ≥30 题门槛、赛季重置） | `server\modules\wenyan\stats.service.ts` |
| 错题「只增不减」怎么实现 | `practice.service.ts` 答题写入段；查询在 `stats.service.ts` |
| 错题重做的三档抽取与「练过就沉底」轮转 | `practice.service.ts` 的 `pickByForgettingPriority()` |
| 练习怎么收尾（放弃与自动收尾共用一个函数） | `practice.service.ts` 的 `finalizePracticeSession` |
| 断点续做：本地状态 + 服务端未完成 session 怎么对齐 | `client\src\lib\wenyan.ts`、`MenuPage.tsx`、`QuizPage.tsx` |
| 错题重做的范围与题量怎么传（按分组 / 按义项） | `WrongReviewSetupPage.tsx` → `practice.service.ts` 的 `wrong_review` 分支 |
| 词典怎么从题库聚合出「义项」 | `dictionary.service.ts`（按 `question.answer` 去重） |
| 「这个义项你错过 N 次」怎么算出来 | `dictionary.service.getSenseMastery()`（`answer_detail ⋈ question` 现算，无新表） |
| 改题留痕：改前改后怎么写进日志 | `admin.service.ts` 改题事务段 + `QuestionChangeHistory.tsx` |
| 管理端数据自检的 7 项指标 | `admin.service.getHealth()` + `AdminHealthPanel.tsx` |
| 管理端错题排行按组归类 | `AdminWrongGroupView.tsx` + `admin-stats-utils.ts` |
| 清空数据前必须导出的门禁 | `admin.service.ts`（导出台账 `admin_export_log` 相关段） |
| CSV 中文不乱码 | `csv.util.ts` |
| 建表与题库种子 | `database\init.sql`（可直接用）或 `server\database\schema.ts` + `..\data\questions_seed.json` |

---

## 三、本地跑起来还差什么（诚实版）

**已经满足的**：Node v22.23.2 / npm 10.9.8（工程要求 Node ≥22.18、npm ≥10）；依赖源在国内可直连；`init.sql` 自带本地兼容处理（里面有个 `DO` 块会自动创建 `user_profile` 复合类型）。

**还差三步，且第 3 步未验证**：

```
第 1 步：装依赖（约 500 MB，首次较慢）
    npm ci                     ← 用 ci 不要用 install，锁文件在，版本才不会漂

第 2 步：建库
    本地装 PostgreSQL 14+，建一个空库，直接执行：
        psql -d <你的库> -f database\init.sql
    2026-12-26 已在 PG17 空库上实跑通过（11 表 / 22 索引 / 574 题 / 重复执行幂等）。

第 3 步：让服务端连上库 —— 这一步没有现成答案
    .env 里只有日志开关，没有数据库连接串。
    服务端是通过 @lark-apaas/fullstack-nestjs-core 从平台运行时拿连接的，
    换句话说：在平台上它能跑，脱离平台要不要额外配变量、怎么配，
    我没有验证过，也不该替你猜。
```

**Windows 上还有两个语法坑**（不改的话 `npm run dev` 一定失败）：

1. `npm run dev` 实际执行 `./scripts/dev.sh`，那是 bash 脚本，Windows 默认 cmd 跑不了 → 得用 Git Bash，或分两个终端手动起。
2. 脚本里写的是 `NODE_ENV=development nest start --watch`，这是 bash 的行内变量语法，cmd 和 PowerShell 都不认。PowerShell 里要写成：

```powershell
# 终端 1：服务端
$env:NODE_ENV="development"; npx nest start --watch

# 终端 2：前端
$env:NODE_ENV="development"; npx vite --config vite.config.ts
```

**如果你只是想读代码 / 参考实现**，那就完全不需要装依赖，直接用编辑器打开看即可。

---

## 四、两条使用纪律

1. **`.env` 现在是干净的**（只有日志开关）。以后如果你往里加数据库密码、密钥，**别提交到 Git、别发给别人**——这份工程 `.gitignore` 里只忽略了 `.env.local`，`.env` 本身是会进版本库的。
2. **这份是快照**（2026-12-26，提交 `21311bb`）。之后如果在平台上又改了功能，本地这份不会自动更新，得重新导出一次。

---

## 五、和项目其他文件的关系

```
网页版\
├─ 需求卡与数据模型.md      为什么这样设计（口径、表结构）
├─ 开发日志.md              每个决策的取舍与踩坑（已到阶段 22）
├─ 第四轮优化方案.md / 第四轮改动清单.md   本轮改了什么、怎么验
├─ 源码\                    ← 本文件所在位置，2026-12-26 提交 21311bb
├─ scripts\                 题库体检、种子生成、对账、完整性校验、补题合并、验收清单 07 + 断言 08、生成 init.sql 09、空库实跑 10、二维码
├─ data\                    574 题种子数据（可独立使用）+ 第 6 组补题草稿
├─ 报告\                    体检、对账、第 6 组缺口清单、接口断言结果 JSON
├─ 备份\                    补题前的种子文件、12-25 / 12-26 两份旧源码快照
└─ 交付\                    完整工程 zip、二维码等对外物料
```

题库改动的权威记录是 `question_change_log` 表（改前 / 改后 / 变动字段 / 操作人 / 原因 / 时间），管理端「题库编辑 → 变更历史」可逐条对比；导出的 CSV 里也有「题库变更日志」一类。
