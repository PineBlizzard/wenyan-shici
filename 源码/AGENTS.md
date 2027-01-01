# 文言实词在线刷题

## 应用概览
- 面向一个高中班级的「文言实词在线刷题」移动端 Web 应用，桌面版刷题程序（Python + PySide6）的网页复刻，并增加班级联机数据。
- 学生用「班级码 + 昵称」进入（无密码/注册/验证码），同一班级昵称相同即同一人，换设备共享记录。
- 数据全部存服务端 PostgreSQL，通过 `/api` 接口读写；前端保存当前学生身份（localStorage `wenyan_student`）与答题过程（localStorage `wenyan_quiz_state`，含 `studentId`，切换账号/退出时清除并校验归属）。
- 预置班级：「文言实词·第四版」，班级码 `120120`，管理口令 `admin120`；题库 556 题 / 120 实词 / 6 组（题目 id 1~556 连续沿用，选项数 2~6 不固定）。
- 管理端路由 `/admin`，首页与主菜单不放任何入口；管理口令通过请求头 `x-admin-password` 传递。

## 后端结构
- `server/modules/wenyan/`：`ClassService/Controller`（进入班级、分组元信息）、`PracticeService/Controller`（开始练习、作答、结算、标记题目有错；错题重做支持可选分组与必填题量）、`StudentService/Controller`（个人概览、练习记录、错题本）、`StatsService/Controller`（排行榜、班级错题本、管理端统计）、`AdminService/Controller`（用户/记录管理、CSV 导出、清空前导出校验、题目编辑、班级设置）。
- 表：`study_class`、`question_group`、`question`、`student`、`practice_session`、`answer_detail`、`wrong_question`、`question_report`、`admin_export_log`、`leaderboard_reset`、`question_change_log`（定义以 `server/database/schema.ts` 为准）。
- 题库变更日志：`question_change_log` 记录题目 ID、题号/分组/实词快照、变更类型（`update` / `create`）、改动前后题干/选项/答案/解析、实际变动字段、必填原因、操作人（当前固定「管理端」）与时间；`before_*` 可空、`changed_fields` 用 `new` 标记新增，供后续补题脚本直接写库。管理端改题必填原因，原因去首尾空白后为空返回 400「请填写修改原因」；内容无实际字段变化不写日志并返回「内容未变化」；真实修改在事务内同时更新题目并写入一条日志。
- 排行榜重置：`leaderboard_reset` 只记录班级、重置时间、备注与创建时间；排行榜只统计最近一次重置时间之后的作答，两张榜与 30 题门槛按重置后窗口重算；个人统计、错题本、班级错题本、管理端概览与 CSV 导出仍用全量数据。管理端 `GET/POST /api/admin/leaderboard-reset`、`DELETE /api/admin/leaderboard-reset/latest` 负责查询、重置与撤销最近一次重置。
- 题目报错：`question_report` 含 `note`（≤200 字，可为空）与 `status`（`pending/fixed/not_bug`，默认待处理）；同一学生对同一题只保留一行，重复上报更新备注与时间并重置为待处理；管理端可切换状态，报错 CSV 导出按上报明细包含备注与状态。
- 作答写入顺序：同一事务内先写 `answer_detail`（唯一索引 `(session_id, question_id)` 幂等），成功落库后再更新 `wrong_question` 的累计次数与 `practice_session.correct_count`。
- 半截练习：开始新练习前把该学生所有 `end_time` 为空的旧 `practice_session` 收尾（结束时间取最后一次作答时间，无作答取开始时间；重算耗时与答对数，不动作答明细和错题本）；新练习创建后成为主菜单未完成卡片的当前练习；个人记录与管理端记录仍全部返回，已结束零作答条目显示「未完成」。
- 断点续做：`GET /api/practice/unfinished` 返回当前学生最新未结束练习（可选 `sessionId` 指定某条）、已作答题及结果、同范围排除已答题后的剩余题；主菜单顶部对本地或服务端任一存在的未完成练习展示继续/放弃卡片；本地状态对应练习已结束则清理并提示查看详情；答题页保留选择卡兼底；续做不新建 session，提交答案复用现有接口。
- 统一练习收尾：`PracticeService.finalizePracticeSession` 是唯一收尾函数，显式放弃/结算（`finishPractice`，覆盖答题页、主菜单未完成卡、记录详情页）与开始新练习前的自动收尾（`closeUnfinishedSessions`）都调用它；结束时间取该练习最后一次作答时间，零作答取开始时间；耗时 = 结束时间 − 开始时间；同时按 `answer_detail` 重算答对数与总题数。服务端返回 `durationSeconds`，前端只做格式化：不足 1 分钟「N 秒」，满 1 分钟「N 分 M 秒」，零作答记录显示「0 秒」但状态仍为「未完成」。
- 上次练习配置：浏览器 localStorage 键 `wenyan_last_practice_config`，保存最近一次成功开始的练习模式、分组、单字、实际题量与保存时间；由 `beginPractice` 在开始接口成功后写入，做完/放弃/自动收尾不清除；换账号（`studentId`、昵称、班级任一变化）或退出时清除。主菜单顶部在未完成卡之后显示配置卡：有进行中练习时用次级淡色样式并提示「开始新练习会先结束上面那次未完成的练习」；无进行中练习时作为主色快捷入口；两者都无时不渲染。点击只进入对应设置页预填范围与题量，不自动开始。
- 练习记录三态：`end_time` 为空标「进行中」并给「继续作答」入口；已结束且零作答置灰标「未完成」；已结束且有作答正常展示。个人记录页与管理端列表均不隐藏记录，管理端显式标注进行中/已结束/未完成；我的统计页保持原口径。
- 错题本：`wrong_question` 记录长期保留；答对只累加 `correct_count`，不移出、不清零。`source` 字段标记来源（`normal` 正常答题、`import` 桌面版历史导入），前端个人错题本对 `import` 显示「桌面版导入」标签。
- 接口身份：学生请求带 `x-student-id` 头（亦兼容 `studentId` 查询参数）；管理端带 `x-admin-password` 头（亦兼容 `adminPassword` 查询参数）。
- 共享类型与固定取值（练习模式、分组词表、导出类型）统一在 `shared/api.interface.ts`。
- `DictionaryService/Controller`：只读实词词典接口，词表摘要按 `question.answer` 去重统计义项数，单字详情按义项聚合例句、解析与题目 ID。
- `StudentService/Controller` 的 `GET /api/student/stats`：返回累计作答、总正确率、错题总数、做错最多实词 TOP10（按 `wrong_question` 全部来源聚合）与最近 10 次练习。
- 文本校验统一在 `shared/text.ts`：去除零宽/不可见字符、首尾空白（含全角空格），昵称至少含一个文字或数字、按字素（表情算一个字符）限制 20 字；前后端共用同一套中文提示。

## 前端结构
- `client/src/api/wenyan.ts` + `client/src/api/index.ts`（命名空间导出 `wenyan`）：所有请求用 `axiosForBackend`，学生身份头统一由 `withStudentHeader` 注入。
- `client/src/lib/wenyan.ts`：学生会话（localStorage）、答题状态（localStorage，含学生标识校验）、时间/正确率/耗时格式化、下载 CSV（加 UTF-8 BOM）。`client/src/lib/last-practice.ts`：上次练习配置本地存储、账号归属校验、相对时间与卡片文案/跳转地址。
- `client/src/lib/api-error.ts`：统一错误文案，优先级为后端业务文案/字段错误 → 请求超时 → 离线或无响应 → 服务端 5xx → 页面兜底文案；页面级错误态统一用 `ErrorState` 并带重试。
- `client/src/components/wenyan/`：`PageShell`（520px 居中窄栏）、`Panel`（卡片）、`PrimaryButton`、`OptionButton`、`ErrorState`、`LoadingSkeleton`、`QuestionAccordionCard`（可展开题目卡片，个人错题本与管理端共用）。
- 页面：`pages/wenyan/` 下 Entry / Menu / GroupSelect / WordSelect / Amount / Quiz / Result / Records / RecordDetail / MyStats / WrongQuestions / WrongReviewSetup / Leaderboard / ClassWrong；`pages/admin/` 下 AdminPage 及子组件。
- 答题页上一题提示条：当前题不是本次练习第一题且上一题已有作答时，在进度条上方显示可点击提示条；点击就地展开上一题题干、选项、正确答案、当时选择、对错与解析，再点收起，不改变当前题目和答题进度；第一题不渲染提示条。
- 我的统计：主菜单入口 `/stats`，顶部三项指标 + 做错最多实词 TOP10（可进词典词条）+ 最近 10 次练习（可进记录详情）+ 全部记录入口；无数据时引导去刷题。
- 词典「练这个字」：本地存在当前学生未完成答题状态，或服务端存在未结束练习时，不调用开始练习、不新建记录，提示「当前有一次未完成的练习，先把它做完」并回到答题页。
- 实词标签链接：答题页当前实词标签、个人错题本卡片实词标签、练习详情页每题实词标签均可点击进入 `/dictionary/:word`；错题本手风琴内点击实词需阻止事件冒泡，不触发展开/收起。
- 管理端题库编辑：每道有变更记录的题目下方显示可展开的「变更历史（N 次）」，按时间倒序显示时间、操作人、原因、变动字段，单条日志可展开查看题干/选项/答案/解析改动前后对比（桌面并排、手机上下堆叠）；无变更记录不显示入口。导出页新增「题库变更日志」单表导出，复用现有 CSV 通道与 UTF-8 BOM 处理。
- 管理端「错误排行与标记」：`AdminStatsPanel` 分子标签「错题排行」「题目报错标记」，两者都用 `admin-stats-utils.ts` 按题目 `groupNo` 归入六个固定分组、组内按 `word` 分段，再进入实词筛选与题目展开；分组卡片显示涉及实词数、题目数、合计次数，空组置灰显示「暂无错题/暂无标记」。
- 路由：首屏 `/`（EntryPage）静态导入；其余页面懒加载 + Skeleton fallback；`/admin` 无首页入口。
- 实词词典：主菜单入口 `/dictionary`（分组词表 + 即时搜索）与 `/dictionary/:word`（义项分段 + 可展开题目卡片）；「练这个字」复用单字练习接口，以该字全部题目为范围。
- 答题页报错：点击后展开快捷标签（答案错误/解析不通顺/选项有问题）+ 200 字备注输入，提交成功回显备注；管理端报错标记视图默认只显示待处理上报，支持切换显示全部、逐条切换状态，分组/实词计数跟随当前筛选口径。

## 设计基线（深色紫体系，必须遵循）

### 场景与视觉方向
- 产品定位：高中生课间用手机刷文言实词，像一本随身的深色紫词义卡片册，而不是通用题库后台。
- 应用类型：个人学习工具（学生端）+ 业务工具（管理端）；判定理由：学生单人刷题、即时反馈；管理端多人数据管理与批量操作。
- 视觉方向：墨卷夜灯（内部代号，不得出现在任何界面文案）。
- 用户风格原话：深色紫配色风格，卡片式按钮；配色沿用桌面版原程序色值。
- 导航结构：学生端无全局侧栏，主菜单卡片作为唯一入口；管理端顶部页签切换工作区。
- 配图：无；工具类页面不配装饰图。
- 应用身份：不展示平台品牌区；界面只写功能标题与使用提示。
- 颜色：页面背景 `#1A1A2E`、卡片 `#16213E`、主按钮 `#533483`、主按钮悬停 `#7B4FB8`、成功绿 `#2ECC71`、危险红 `#E74C3C`、警告黄 `#F39C12`、信息蓝 `#3498DB`、正文白 `#FFFFFF`、次要文字 `#B8C5D6`。Tailwind token：`wy-bg / wy-card / wy-primary / wy-primary-hover / wy-success / wy-danger / wy-warning / wy-info / wy-muted`。
- 排版：页面标题 `text-xl font-bold`；区块标题 `text-base font-semibold`；正文 `text-[15px] leading-relaxed`；辅助信息 `text-xs text-wy-muted`；题干 `text-base font-medium leading-7`。不使用外部字体。
- 布局：所有学生页面内容最大宽度 520px 居中（`mx-auto w-full max-w-[520px] px-4`），高度用 `min-h-[100dvh]`；卡片内边距统一 `p-4`，并列卡片间距 `gap-3`；内容不贴容器边缘。
- 移动端硬性要求：竖屏优先 375~430px；所有可点区域高度 ≥ 44px（`min-h-11`）；选项之间间距 ≥ 10px（`gap-3`，12px）；全站输入框/多行文本框字号 ≥ 16px 且数字输入框 `inputMode="numeric"`；输入框聚焦时滚动到可视区域；判分后立即禁用其余选项；请求失败展示「重试」不白屏；首页/排行榜不加载全部 556 题。
- 页面容器统一使用 `wy-min-screen`（100vh 回退 + 100dvh）和 `wy-page-bottom` / `wy-page-bottom-wide`（底部安全区 `env(safe-area-inset-bottom)` 适配）。
- 组件：优先使用 `components/ui` 的 Button / Input / Dialog / Skeleton；卡片用 `Panel` 保持深色紫风格；图标只用 lucide-react；不使用 emoji。
- 管理端可用较宽布局（`max-w-6xl`），同样深色紫配色，卡片式列表不引入浅色表格。

## 关键交互约定
- 六组入口进入题量选择页；单字选择页展示 120 词可滚动列表；全部实词随机进入题量选择页。
- 题量页输入数量 + 快捷 5/10/20/50 + 确认开始；实际题量不超过该范围题数。
- 答题页顶部进度条 +「第 x / y 题 ｜ 答对：n」；选项顺序进入每道题时随机打乱；判分后显示正确答案与解析、「本题你已错 N 次」、「标记本题题库存在错误」、「下一题」；桌面按空格键下一题。
- 结算页按正确率 ≥90 太棒了（绿）/ ≥70 做得不错（蓝）/ ≥50 继续努力（黄）/ 其余 需要加强（红）；含重新选择分组、重做错题、返回首页。
- 错题重做先进入 `/wrong-review` 设置页：选择「全部错题」或单个分组、选择题量（默认不超过当前范围错题数，快捷按钮超出时置灰），再由 `POST /api/practice/start`（`mode=wrong_review`，可选 `groupNo`、必填 `count`）按范围过滤 `wrong_question`（仅 `wrong_count > 0`）后随机截取，超出池子按实际数量开始；设置页提示「做对不会减少错题数，错题会长期保留」，无错题显示空状态并引导去刷题；主菜单与结算页入口都走该设置页。
- 关键逻辑写简短中文注释说明「为什么这么算」：作答明细与错题次数先后顺序、排行榜口径、班级错题聚合、清空前强制导出判断。
