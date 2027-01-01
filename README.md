# 文言实词刷题 · 网页版

> 🔗 **在线体验**：<https://4mtmrqyxmwucw.doubaoapps.com/app/app_17mpaqyyxp4>（班级小范围测试，输入班级码 + 昵称进入）

一个面向高中生的 **文言实词刷题 Web 应用**：班级码 + 昵称即可进入，围绕 120 个常考文言实词做「选词刷题 → 判分 → 错题本 → 错题重做 → 排行榜 / 词典 / 统计」的完整闭环；另带按篇目刷题、两个小游戏、宠物养成和管理端。

> 本仓库是从平台导出的完整源码快照（`源码/commit.txt` 记录了导出时的提交号），不是片段也不是示例，包含第一轮到第八轮优化的全部成果。

---

## 功能一览

**学生端**
- 进入页：班级码 + 昵称进入班级（小范围班级使用）
- 刷题：六个分组（574 题，112 / 105 / 95 / 84 / 94 / 84）→ 120 词选词 → 题量 → 答题判分 → 结算四档文案；断点续做、上一题回看、题目报错
- 错题本：个人错题 + 班级共用错题（错题只增不减，逐题累计错误次数）；错题重做按分组 / 按义项 + 题量抽取
- 排行榜（两个榜，含赛季重置）、我的记录（进行中 / 未完成 / 正常）、我的统计
- 实词词典：按实词 / 按篇目双视图，单字义项、例句与义项级掌握度
- 游戏模式：连击闯关、义项配对
- 按篇目刷题：111 篇原文 + 逐段译文，出题句锚点定位（上一处 / 下一处）
- 宠物养成「小文」：答题得学分 → 喂养升级（5 个成长形态，基础 / 开心双差分），全站随机侧边悬浮

**管理端**（口令进入，8+ 页签）
- 错误排行、报错标记归类、题库编辑（改题必填原因 + 变更历史对比）、数据自检、排行榜赛季重置与撤销、CSV 导出、班级码 / 管理口令设置、公告、学生与作答记录

**数据**
- `源码/database/init.sql`：16 张表 + 索引 + 574 题种子（16 个 `CREATE TABLE` / 18 组 `INSERT`），已在空库上实跑验证，重复执行幂等
- `源码/database/work_seed.sql`：111 篇篇目原文与逐段译文

---

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | React 19 + Vite 8 + TypeScript + Tailwind CSS 4 + Radix |
| 服务端 | NestJS 10 + TypeScript |
| 数据层 | PostgreSQL 14+，Drizzle ORM |
| 工程 | 基于平台 `fullstack-nestjs-template` 脚手架，npm（带 `package-lock.json`） |

---

## 目录结构

```
源码/                        前后端工程（package.json 在这里）
├─ client/                   前端
│   ├─ src/pages/wenyan/     学生端页面（答题、错题本、词典、排行榜、游戏、篇目、宠物…）
│   └─ src/pages/admin/      管理端面板
├─ server/modules/wenyan/    全部业务逻辑（student / practice / stats / dictionary / class / admin / work / pet / credit / announcement）
├─ server/database/schema.ts Drizzle 表结构
├─ shared/                   前后端共享接口类型与文本工具
├─ database/init.sql         建表 + 题库种子（可直接执行）
├─ database/work_seed.sql    篇目原文与译文种子
├─ scripts/                  dev / build / lint 等开发脚本
└─ README-本地运行说明.md    工程源码说明（技术栈、目录导读、本地运行细节）
```

---

## 本地运行

完整细节见 [`源码/README-本地运行说明.md`](源码/README-本地运行说明.md)，要点：

```bash
# 1. 安装依赖（Node ≥ 22.18、npm ≥ 10；约 500 MB）
cd 源码 && npm ci

# 2. 建库（本地 PostgreSQL 14+）
psql -d <你的库> -f database/init.sql
psql -d <你的库> -f database/work_seed.sql

# 3. 起服务（Windows PowerShell 下；dev.sh 是 bash 脚本，需 Git Bash 或分开起）
$env:NODE_ENV="development"; npx nest start --watch        # 终端 1 服务端
$env:NODE_ENV="development"; npx vite --config vite.config.ts  # 终端 2 前端
```

**诚实说明**：这是从平台导出的工程，服务端通过 `@lark-apaas/fullstack-nestjs-core` 从平台运行时注入数据库连接（`.env` 里只有日志开关，没有任何密钥）。脱离平台在本机跑时，第 3 步需要自行把数据库连接配好——这一步没有现成答案。若只是阅读代码、参考实现，直接打开 `源码/` 看即可，不需要装依赖。

---

## 说明

- 本仓库用于学习交流与代码参考。
- `源码/database/init.sql` 种子数据里的班级码与管理员口令已替换为占位符（`CLASS_CODE_PLACEHOLDER` / `ADMIN_PASSWORD_PLACEHOLDER`），仅用于本地建库演示；部署自己的实例时请改成自己的值。
- 仓库来自个人学习项目，未声明开源许可证。
