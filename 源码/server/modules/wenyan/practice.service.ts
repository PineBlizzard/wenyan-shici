import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PG_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, count, desc, eq, gt, inArray, isNull, max, ne, notInArray, sql } from 'drizzle-orm';
import {
  answerDetail,
  practiceSession,
  question,
  questionGroup,
  questionReport,
  student,
  wrongQuestion,
  wrongSource,
} from '@server/database/schema';
import {
  COMBO_MAX_QUESTIONS,
  DEFAULT_TIMED_DURATION,
  isGameMode,
  isPracticeMode,
  isSessionMode,
  isTimedDuration,
  MATCH_MIN_EXCERPTED_QUESTIONS,
  MATCH_PAIRS_PER_SCREEN,
  MATCH_SCREEN_COUNT,
  MATCH_TOTAL_PAIRS,
  MatchExample,
  MatchPairResult,
  MatchScreen,
  MatchStartResponse,
  MatchSubmitPair,
  MatchSubmitRequest,
  MatchSubmitResponse,
  PRACTICE_MODES,
  PracticeMode,
  PracticeQuestion,
  PracticeSessionSummary,
  ReportQuestionRequest,
  ReportQuestionResponse,
  SessionMode,
  StartPracticeRequest,
  StartPracticeResponse,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
  TIMED_BONUS_CAP,
  TIMED_MAX_PLANNED,
  UnfinishedAnsweredQuestion,
  UnfinishedPracticeResponse,
  WORD_GROUPS,
} from '@shared/api.interface';
import {
  accuracyOf,
  findStudentOrThrow,
  isVerifyNickname,
  parseOptions,
  shuffle,
  stripVerifyScopePrefix,
  toIso,
  toIsoRequired,
  VERIFY_SCOPE_PREFIX,
} from './wenyan.helpers';
import { type DbLike, awardAnswerCredit, creditsEarnedInSession } from './credit.service';
import { buildWorkPool } from './work.service';
import { work } from '../../database/schema';

type QuestionRow = typeof question.$inferSelect;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * R8 决策 224（平台网关双发兜底）：平台网关会把一次 POST 投递两次 —— 线上 Trace 实测
 * 两份间隔 4.6–145ms、各有独立 trace_id，应用被完整地执行了两遍（GET 也会重复，但读接口无害）。
 * 开局类接口因此做「短窗幂等」：同一学生 + 同一模式 + 同一 scopeText + 同一 plannedCount，
 * 若窗口内已有一局未结束，就认定这一份是重复投递，直接复用那一局（不新建、也不收尾它）。
 *
 * 窗口 800ms 是两头夹出来的：
 *  - 下界：要盖住实测最大重复间隔（145ms）并留余量；
 *  - 上界：必须明显小于 08 脚本 B11 的 sleep(1.0) —— 那条断言故意隔 1 秒用同参数重开限时局，
 *    验「旧局被 onlyMode 收尾」；窗口 ≥ 1 秒会把这次合法重开误判成重复投递，B11 变假 FAIL。
 */
const START_DUPLICATE_WINDOW_MS = 800;

/**
 * R8 决策 225（幽灵作答修复）：会话题面快照。
 *
 * 线上 Trace 取证（2026-12-31）查到：网关把每个请求投两次，而 224 的复用让两份 start
 * 共用同一局却各自随机出一套题面 —— 第二份响应里的题被「另一个通道」按同序号选项作答，
 * 写进同一局，成了「幽灵行」（B14/A19/A20/A20b 四个 FAIL 全是它）。
 *
 * 修复：建局时把题面写进 practice_session.start_payload，复用分支返回**这份快照**
 * 而不是现算的 picked —— 两条投递题面完全一致，影子流提交的 (questionId, selectedOption)
 * 与用户相同，会撞 answer_detail 的 (session_id, question_id) 唯一索引走 alreadyAnswered，
 * 不再多出第二行。老局该列为 NULL，读不到快照就按旧逻辑退回现算题面。
 */
interface StartPayload {
  questionIds?: number[];
  screens?: MatchScreen[];
}

function readStartPayload(raw: unknown): StartPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return raw as StartPayload;
}

function readQuestionIdSnapshot(raw: unknown): number[] | null {
  const ids = readStartPayload(raw)?.questionIds;
  if (!Array.isArray(ids) || ids.length === 0) return null;
  if (!ids.every((id) => Number.isInteger(id) && Number(id) > 0)) return null;
  return ids.map((id) => Number(id));
}

function readScreensSnapshot(raw: unknown): MatchScreen[] | null {
  const screens = readStartPayload(raw)?.screens;
  if (!Array.isArray(screens) || screens.length !== MATCH_SCREEN_COUNT) return null;
  const ok = screens.every((screen) => {
    if (!screen || typeof screen !== 'object') return false;
    const item = screen as MatchScreen;
    return (
      typeof item.word === 'string' &&
      Array.isArray(item.examples) &&
      item.examples.length === MATCH_PAIRS_PER_SCREEN &&
      Array.isArray(item.senses) &&
      item.senses.length === MATCH_PAIRS_PER_SCREEN
    );
  });
  return ok ? (screens as MatchScreen[]) : null;
}

/**
 * 从 scope_text 取限时局的基础时长（决策 82）。
 *
 * `start` 写的是 `限时冲刺 · 第 1 组 · 60 秒`，`finish` 不应答前端自报的时长——
 * 那就是"60 秒局报 120 秒换 150 秒上限"。只认 60 / 120，其余（含解析失败）按 60 兜底，
 * fail-closed：宁可截得更紧，也不给改坏格式留后门。
 */
function parseTimedBaseSeconds(scopeText: string): number {
  const match = /·\s*(\d+)\s*秒/.exec(scopeText);
  const value = Number(match?.[1]);
  return isTimedDuration(value) ? value : DEFAULT_TIMED_DURATION;
}

function toPracticeQuestion(q: QuestionRow, workTitle?: string | null): PracticeQuestion {
  return {
    id: q.id,
    word: q.word,
    groupNo: q.groupNo,
    stem: q.stem,
    options: parseOptions(q.options),
    optionCount: q.optionCount,
    type: q.type,
    // R7-B：无篇目题（11 道）为 null，前端据此决定给不给「看原文」
    workId: q.workId ?? null,
    // 发版 ① 实测抓到 qid=414 的 workTitle 是空串：统一收口成 null，
    // 前端仍按 `!workId` 判（两种空值都不当作"有篇目"）
    workTitle: workTitle && workTitle.trim() ? workTitle : null,
  };
}

/* ---- 义项配对的取句与取义项（决策 121，口径总表 1.2） ----
 * 例句不从新字段来，直接从 stem 的 `「引文」（出处）` 里取——题库里 573/574 条
 * 都是这个格式，唯一没命中的 `id=190`「嫉恶如仇」正好属于被门槛排除的「疾」。
 * 不存字符偏移、不加列：高亮由前端拿 word 现找。
 */
const EXCERPT_PATTERN = /「(.+?)」（(.+?)）/;

function extractExcerpt(stem: string): { example: string; source: string } | null {
  const match = EXCERPT_PATTERN.exec(stem);
  if (!match) return null;
  const example = match[1].trim();
  if (!example) return null;
  return { example, source: match[2].trim() };
}

/**
 * 从该词的题里按 `answer`（义项文本）去重取前 size 条。
 * 一题同时提供一句例句和一个义项，所以"5 对"天然是 5 个不同义项，
 * 不需要"义项集合取 5 + 另配例句"那种两步拼装。
 */
function pickBySense(rows: QuestionRow[], size: number): QuestionRow[] {
  const seen = new Set<string>();
  const picked: QuestionRow[] = [];
  for (const row of shuffle(rows)) {
    const sense = row.answer.trim();
    if (!sense || seen.has(sense)) continue;
    seen.add(sense);
    picked.push(row);
    if (picked.length >= size) break;
  }
  return picked;
}

interface WrongCandidate {
  q: QuestionRow;
  wrongCount: number;
  correctCount: number;
  lastWrongAt: Date | null;
}

/**
 * 错题按遗忘优先级抽取（不做完整 SRS，只做三档分层，顺序对学生可见）：
 *   ≥3 次 → 全档先入，排在前面
 *   =2 次 → 次优先
 *   =1 次 → 最后补
 * 档内排序：错次降序 → **答对次数升序（没练过的先上）** → 最近答错时间升序（最久没练的靠前）；
 * 某档装不下时按这个顺序取前 need 道，不随机。出题顺序 = 分档顺序，末尾不再整体打乱，
 * 这样「错得最多、最该练的题先出现」才对得上 07 清单 C17 的验收口径。
 *
 * 为什么要有「答对次数升序」这一档：做对不会减少 wrong_count（设计如此），
 * 若顺序只由错次与最近答错时间决定，则练对的题顺序位置不变，下次又是同一批打头，
 * 池子里的高频错题会被永久饿死。答对一次 correct_count +1，题就会沉到同档末尾，
 * 于是整档自然轮转，一遍下来每道都练得到。
 */
function pickByForgettingPriority(
  candidates: WrongCandidate[],
  size: number,
): QuestionRow[] {
  const tiers = [
    candidates.filter((c) => c.wrongCount >= 3),
    candidates.filter((c) => c.wrongCount === 2),
    candidates.filter((c) => c.wrongCount === 1),
  ];
  const picked: WrongCandidate[] = [];
  for (const tier of tiers) {
    if (picked.length >= size) break;
    const need = size - picked.length;
    tier.sort(
      (a, b) =>
        b.wrongCount - a.wrongCount ||
        a.correctCount - b.correctCount ||
        (a.lastWrongAt?.getTime() ?? 0) - (b.lastWrongAt?.getTime() ?? 0),
    );
    picked.push(...tier.slice(0, need));
  }
  // 兜底：错题池里若存在 wrong_count 异常的行（理论上不会），按原始顺序补齐
  if (picked.length < size) {
    for (const c of candidates) {
      if (picked.length >= size) break;
      if (!picked.includes(c)) picked.push(c);
    }
  }
  return picked.map((item) => item.q);
}

@Injectable()
export class PracticeService {
  constructor(@Inject(PG_DATABASE) private readonly db: PostgresJsDatabase) {}

  async startPractice(
    studentId: string | undefined,
    body: StartPracticeRequest,
  ): Promise<StartPracticeResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const modeInput = String(body?.mode ?? '');
    // 游戏模式走 GAME_MODES 独立校验（决策 85）：不塞进 isPracticeMode，
    // 否则断点续做等所有按 mode 分支的地方都会把 timed 当成普通练习放行
    if (!isSessionMode(modeInput)) {
      throw new BadRequestException('练习模式不正确');
    }
    const mode: SessionMode = modeInput;
    // 决策 114：isGameMode 不等于"限时"。combo 没有时间轴，掉进 timed 分支会
    // ① 强要 durationSec（400）② 按 TIMED_MAX_PLANNED 抽题 ③ 把 scopeText 写成
    // 「限时冲刺 · … · 60 秒」，让 finalize 把它当限时局截断。所以这里只认字符串。
    const timed = mode === 'timed';
    // 配对有独立入口（`/practice/match/start`，决策 123）：它一屏 5 对、按义项判定，
    // 走这里会被当成"筛一遍全库再随便取 N 道"的练习，抽出来的题完全没法配对。
    if (mode === 'match') {
      throw new BadRequestException('义项配对请使用配对入口');
    }
    const classId: string = stu.classId;

    let picked: QuestionRow[] = [];
    let scopeText = '';

    if (timed) {
      // 限时冲刺：groupNo 可选（缺省＝全部实词），时长只认 60 / 120，其余一律 400
      const durationSec = Number(body?.durationSec);
      if (!isTimedDuration(durationSec)) {
        throw new BadRequestException('限时冲刺的时长只能是 60 秒或 120 秒');
      }
      let scopeLabel = '全部实词';
      let pool: QuestionRow[] = [];
      const groupNoRaw = body?.groupNo;
      if (
        groupNoRaw !== undefined &&
        groupNoRaw !== null &&
        String(groupNoRaw) !== ''
      ) {
        const groupNo = Number(groupNoRaw);
        if (
          !Number.isInteger(groupNo) ||
          !WORD_GROUPS.some((group) => group.groupNo === groupNo)
        ) {
          throw new BadRequestException('分组不存在');
        }
        scopeLabel = `第 ${groupNo} 组`;
        pool = await this.db
          .select()
          .from(question)
          .where(and(eq(question.classId, classId), eq(question.groupNo, groupNo)));
      } else {
        pool = await this.db.select().from(question).where(eq(question.classId, classId));
      }
      if (pool.length === 0) throw new NotFoundException('该范围暂无题目');
      // 不回卷：答完即结算（决策 84）。同一局同一题二次提交会撞
      // answer_detail 的 uq_answer_session_question，也把错题终身次数刷虚高
      picked = shuffle(pool).slice(0, Math.min(pool.length, TIMED_MAX_PLANNED));
      // finish 靠这个格式取回基础时长，改格式前先读决策 82
      scopeText = `限时冲刺 · ${scopeLabel} · ${durationSec} 秒`;
    } else if (mode === 'combo') {
      // 连击闯关（决策 97 / 98）：全部实词随机、无 setup 参数、最多 40 题。
      // 结束条件由前端状态机判（达成 D8 或答满 40 题），服务端只负责把题目发全——
      // 40 < 574，shuffle 后按序取，一局之内不会重题。
      const pool = await this.db.select().from(question).where(eq(question.classId, classId));
      if (pool.length === 0) throw new NotFoundException('该范围暂无题目');
      picked = shuffle(pool).slice(0, Math.min(pool.length, COMBO_MAX_QUESTIONS));
      // 这个 scopeText 只能由 combo 分支自己写：它不带"秒"，finalize 因此不会
      // 走限时局那条时间截断（决策 114 / 116）
      scopeText = '连击闯关 · 全部实词';
    } else if (mode === 'work') {
      // R8-19（决策 212）：按篇目练这一篇。挂在 timed / combo 之后、else { rawCount 校验 } 之前，
      // 因此 rawCount ≥ 1 的校验和 body.count 对 work 完全不生效（不读、不校验、带了也忽略）。
      // picked = pool 整篇全量（永远不 slice、不 shuffle），plannedCount 恒等于本篇题数。
      const workId = Number(body?.workId);
      if (!Number.isInteger(workId) || workId <= 0) {
        throw new BadRequestException('篇目参数不正确');
      }
      const workPool = await buildWorkPool(this.db, classId, workId);
      if (!workPool) throw new NotFoundException('篇目不存在');
      if (workPool.pool.length === 0) throw new NotFoundException('该篇目暂无题目');
      picked = workPool.pool;
      // raw title（111 条唯一）；resolveResumePool 用 /^篇目《(.+)》$/ 反解回 title
      scopeText = `篇目《${workPool.title}》`;
    } else {
      const practiceMode: PracticeMode = mode as PracticeMode;
      const rawCount = Math.floor(Number(body?.count));
      if (!Number.isFinite(rawCount) || rawCount < 1) {
        throw new BadRequestException('请输入有效的题目数量');
      }

      if (practiceMode === 'wrong_review') {
        let groupNo: number | undefined;
        if (
          body?.groupNo !== undefined &&
          body?.groupNo !== null &&
          String(body.groupNo) !== ''
        ) {
          groupNo = Number(body.groupNo);
          if (
            !Number.isInteger(groupNo) ||
            !WORD_GROUPS.some((group) => group.groupNo === groupNo)
          ) {
            throw new BadRequestException('分组不存在');
          }
        }
        // 按义项重做：word 必填，senses 为该实词下的义项文本（即标准答案），可多选
        const wordFilter = String(body?.word ?? '').trim();
        const senseFilter = Array.isArray(body?.senses)
          ? body.senses.map((item) => String(item ?? '').trim()).filter(Boolean)
          : [];
        if (senseFilter.length > 0 && !wordFilter) {
          throw new BadRequestException('请先选择实词再选义项');
        }
        const wrongConditions = [
          eq(wrongQuestion.studentId, stu.id),
          eq(wrongQuestion.classId, classId),
          gt(wrongQuestion.wrongCount, 0),
        ];
        if (groupNo !== undefined) {
          wrongConditions.push(eq(question.groupNo, groupNo));
        }
        if (wordFilter) {
          wrongConditions.push(eq(question.word, wordFilter));
        }
        if (senseFilter.length > 0) {
          wrongConditions.push(inArray(question.answer, senseFilter));
        }
        const rows = await this.db
          .select({
            q: question,
            wrongCount: wrongQuestion.wrongCount,
            correctCount: wrongQuestion.correctCount,
            lastWrongAt: wrongQuestion.lastWrongAt,
          })
          .from(wrongQuestion)
          .innerJoin(question, eq(question.id, wrongQuestion.questionId))
          .where(and(...wrongConditions));
        if (rows.length === 0) {
          throw new BadRequestException(
            wordFilter
              ? '该实词暂无错题，先去刷题吧'
              : groupNo !== undefined
                ? '该分组暂无错题，先去刷题吧'
                : '当前没有错题，先去刷题吧',
          );
        }
        picked = pickByForgettingPriority(
          rows.map((row) => ({
            q: row.q,
            wrongCount: Number(row.wrongCount ?? 0),
            correctCount: Number(row.correctCount ?? 0),
            lastWrongAt: row.lastWrongAt ?? null,
          })),
          rawCount,
        );
        if (wordFilter) {
          scopeText =
            senseFilter.length > 0
              ? `实词「${wordFilter}」${senseFilter.length} 个义项错题重做`
              : `实词「${wordFilter}」错题重做`;
        } else if (groupNo !== undefined) {
          const groupDef = WORD_GROUPS.find((group) => group.groupNo === groupNo);
          scopeText = `${groupDef?.name ?? '分组'} ${groupDef?.wordRange ?? ''} 错题重做`.trim();
        } else {
          scopeText = '全部错题重做';
        }
      } else {
        let pool: QuestionRow[] = [];
        if (practiceMode === 'group') {
          const groupNo = Number(body?.groupNo);
          const groupDef = WORD_GROUPS.find((g) => g.groupNo === groupNo);
          if (!groupDef) throw new BadRequestException('分组不存在');
          pool = await this.db
            .select()
            .from(question)
            .where(and(eq(question.classId, classId), eq(question.groupNo, groupNo)));
          scopeText = `${groupDef.name} ${groupDef.wordRange}`;
        } else if (practiceMode === 'word') {
          const word = String(body?.word ?? '').trim();
          if (!word) throw new BadRequestException('请选择要练习的实词');
          pool = await this.db
            .select()
            .from(question)
            .where(and(eq(question.classId, classId), eq(question.word, word)));
          scopeText = `实词「${word}」`;
        } else {
          pool = await this.db.select().from(question).where(eq(question.classId, classId));
          scopeText = '全部实词随机';
        }
        if (pool.length === 0) throw new NotFoundException('该范围暂无题目');
        picked = shuffle(pool).slice(0, rawCount);
      }
    }

    const plannedCount = picked.length;
    const now = new Date();
    // 验收账号（见 VERIFY_NICKNAMES）的练习打前缀：管理端一眼能认出来，
    // 学生可见的榜单与班级错题本则按昵称整账号排除，不靠这个前缀
    if (isVerifyNickname(stu.nickname)) {
      scopeText = `${VERIFY_SCOPE_PREFIX}${scopeText}`;
    }
    // 各收自己同模式的上一局（决策 114）：开 combo 只收上一局 combo，
    // 开 timed 只收上一局 timed，普通练习一局都不动。
    // R8 决策 224 起「查重 + 建局」挪进同一个事务，顺序变成「先插新局、再收旧局」——
    // 收旧局时要把刚插的这一局自己排除掉（closeUnfinishedSessions 的 excludeId）。
    const opened = await this.db.transaction(async (tx) => {
      // 行锁按「学生」串行（决策 224 修订，2026-12-31）：网关两份投递只隔几毫秒（实测 4.6–145ms）时，
      // 后到的那份在这里等锁 —— 拿到锁时先到的那局已提交，查重就能查到，不会两份各建一局。
      // 原先用事务级咨询锁 pg_advisory_xact_lock(hashtextextended(...))，PGlite 单测能过，但线上平台库
      // 对那条 SQL 直接报 Failed query（所有开局 500）；.for('update') 行锁是 feed 线上实弹验证过可用的手段。
      const locked = await tx
        .select({ id: student.id })
        .from(student)
        .where(eq(student.id, stu.id))
        .for('update');
      if (locked.length === 0) throw new NotFoundException('学生不存在，请重新登录');
      const dup = await tx
        .select()
        .from(practiceSession)
        .where(
          and(
            eq(practiceSession.studentId, stu.id),
            eq(practiceSession.mode, mode),
            eq(practiceSession.scopeText, scopeText),
            eq(practiceSession.plannedCount, plannedCount),
            isNull(practiceSession.endTime),
            gt(practiceSession.startTime, new Date(now.getTime() - START_DUPLICATE_WINDOW_MS)),
          ),
        )
        .orderBy(desc(practiceSession.startTime))
        .limit(1);
      if (dup.length > 0) return { reused: dup[0], created: null };
      const inserted = await tx
        .insert(practiceSession)
        .values({
          classId,
          studentId: stu.id,
          mode,
          scopeText,
          plannedCount,
          startTime: now,
          // R8 决策 225：把这一次随机抽出的题号钉死在局上，复用分支原样返回（见下）
          startPayload: { questionIds: picked.map((row) => row.id) },
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return { reused: null, created: inserted[0] };
    });
    const session = opened.reused ?? opened.created;
    if (!session) throw new InternalServerErrorException('开局失败，请重试');
    // R8 决策 225：复用分支返回快照题面（与第一份投递完全一致），不再用本次现算的 picked。
    // 快照读不到（老局 / 数据不完整）才退回 picked —— 旧逻辑，不会比 224 更差。
    let finalPicked = picked;
    if (opened.reused) {
      const snapshotIds = readQuestionIdSnapshot(opened.reused.startPayload);
      if (snapshotIds) {
        const snapshotRows = await this.db
          .select()
          .from(question)
          .where(and(eq(question.classId, classId), inArray(question.id, snapshotIds)));
        const byId = new Map(snapshotRows.map((row) => [row.id, row]));
        const ordered = snapshotIds
          .map((id) => byId.get(id))
          .filter((row): row is QuestionRow => row !== undefined);
        if (ordered.length === snapshotIds.length) finalPicked = ordered;
      }
    }
    if (!opened.reused) {
      // 重复投递走 reused 分支：不新建、不收尾、不刷 lastActiveAt，原样把那一局（和本次算好的题）返回
      await this.closeUnfinishedSessions(
        stu.id,
        now,
        isGameMode(mode) ? mode : undefined,
        session.id,
      );
      // 顺手把本班所有超窗未收尾的 timed 局结算掉（决策 95）：
      // 关页兜底不可靠，这是服务端最后一道收敛
      await this.sweepStaleTimedSessions(classId, now);
      await this.db
        .update(student)
        .set({ lastActiveAt: now, updatedAt: now })
        .where(eq(student.id, stu.id));
    }

    const titleMap = await this.workTitlesById(finalPicked.map((row) => row.workId ?? null));
    return {
      sessionId: session.id,
      mode,
      scopeText,
      plannedCount: session.plannedCount,
      startTime: toIsoRequired(session.startTime),
      questions: finalPicked.map((row) =>
        toPracticeQuestion(row, row.workId != null ? titleMap.get(row.workId) : null),
      ),
    };
  }

  /** 一批题目的篇目名（一次查询，够 R7 用，别在 map 里逐题查） */
  private async workTitlesById(ids: Array<number | null>): Promise<Map<number, string>> {
    const real = [...new Set(ids.filter((id): id is number => typeof id === 'number' && id > 0))];
    if (real.length === 0) return new Map();
    const rows = await this.db
      .select({ id: work.id, title: work.title })
      .from(work)
      .where(inArray(work.id, real));
    return new Map(rows.map((row) => [Number(row.id), row.title]));
  }

  /**
   * 义项配对开局（决策 121 / 123，口径总表 1.2）：
   * 3 个不同的词 × 5 对 = 15 对，**不下发哪一句配哪个义项**，两侧顺序各自打乱。
   * 映射不落库——提交时服务端靠 `question.answer` 自己判，一局一次定死，不需要跨请求存。
   */
  async startMatch(studentId: string | undefined): Promise<MatchStartResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const classId: string = stu.classId;
    const rows = await this.db
      .select()
      .from(question)
      .where(eq(question.classId, classId));
    if (rows.length === 0) throw new NotFoundException('该范围暂无题目');
    const titleMap = await this.workTitlesById(rows.map((row) => row.workId ?? null));

    // 进池门槛：该词"有出处的题 ≥5 且答案互不相同"。实测 60 词，
    // 唯一出局的是「疾」（5 个义项，但带出处的题只有 4 条，`id=190` 提不出例句）
    const byWord = new Map<string, QuestionRow[]>();
    for (const row of rows) {
      if (!extractExcerpt(row.stem)) continue;
      const list = byWord.get(row.word);
      if (list) list.push(row);
      else byWord.set(row.word, [row]);
    }
    const poolWords: string[] = [];
    for (const [word, list] of byWord) {
      const senses = new Set(list.map((row) => row.answer.trim()));
      if (senses.size >= MATCH_MIN_EXCERPTED_QUESTIONS) poolWords.push(word);
    }
    if (poolWords.length < MATCH_SCREEN_COUNT) {
      throw new NotFoundException('题库可用例句不足，暂时无法开局');
    }
    const words = shuffle(poolWords).slice(0, MATCH_SCREEN_COUNT);

    const screens: MatchScreen[] = words.map((word, index) => {
      const picked = pickBySense(byWord.get(word) ?? [], MATCH_PAIRS_PER_SCREEN);
      // 生成期断言（4.1）：宁可 500，也不下发一屏凑不齐 / 高亮不到 / 义项重复的脏数据
      if (picked.length !== MATCH_PAIRS_PER_SCREEN) {
        throw new InternalServerErrorException('配对数据生成失败：例句不足 5 对');
      }
      const examples: MatchExample[] = picked.map((row) => {
        const excerpt = extractExcerpt(row.stem);
        return {
          questionId: row.id,
          example: excerpt?.example ?? '',
          source: excerpt?.source ?? '',
          workId: row.workId ?? null,
          workTitle: row.workId != null ? titleMap.get(row.workId) ?? null : null,
        };
      });
      if (examples.some((item) => !item.example.includes(word))) {
        throw new InternalServerErrorException('配对数据生成失败：例句里没有该实词');
      }
      const senses = picked.map((row) => row.answer.trim());
      if (new Set(senses).size !== MATCH_PAIRS_PER_SCREEN) {
        throw new InternalServerErrorException('配对数据生成失败：义项重复');
      }
      // 两侧顺序各自独立打乱：既藏住配对关系，也避免"第 3 句配第 3 个义项"这种位置暗示
      return { index, word, examples: shuffle(examples), senses: shuffle(senses) };
    });
    if (new Set(screens.map((screen) => screen.word)).size !== MATCH_SCREEN_COUNT) {
      throw new InternalServerErrorException('配对数据生成失败：屏间实词重复');
    }

    const now = new Date();
    let scopeText = `义项配对 · ${MATCH_SCREEN_COUNT} 屏 ${MATCH_TOTAL_PAIRS} 对`;
    if (isVerifyNickname(stu.nickname)) {
      scopeText = `${VERIFY_SCOPE_PREFIX}${scopeText}`;
    }
    // R8 决策 224：与 startPractice 同一套短窗幂等（窗口取值来由见 START_DUPLICATE_WINDOW_MS）。
    // 决策 225 起：只有第一份投递会随机出 screens 并写进 start_payload，复用分支原样回这份快照 ——
    // 两条投递的屏完全一致，影子流提交同一屏走 alreadyAnswered，不会在明细里多出一屏「幽灵行」。
    const opened = await this.db.transaction(async (tx) => {
      // 行锁按「学生」串行（决策 224 修订，与 startPractice 同一把锁：锁 student 行，不用咨询锁）
      const locked = await tx
        .select({ id: student.id })
        .from(student)
        .where(eq(student.id, stu.id))
        .for('update');
      if (locked.length === 0) throw new NotFoundException('学生不存在，请重新登录');
      const dup = await tx
        .select()
        .from(practiceSession)
        .where(
          and(
            eq(practiceSession.studentId, stu.id),
            eq(practiceSession.mode, 'match'),
            eq(practiceSession.scopeText, scopeText),
            eq(practiceSession.plannedCount, MATCH_TOTAL_PAIRS),
            isNull(practiceSession.endTime),
            gt(practiceSession.startTime, new Date(now.getTime() - START_DUPLICATE_WINDOW_MS)),
          ),
        )
        .orderBy(desc(practiceSession.startTime))
        .limit(1);
      if (dup.length > 0) return { reused: dup[0], created: null };
      const inserted = await tx
        .insert(practiceSession)
        .values({
          classId,
          studentId: stu.id,
          mode: 'match',
          scopeText,
          plannedCount: MATCH_TOTAL_PAIRS,
          startTime: now,
          // R8 决策 225：3 屏题面钉死在局上；复用分支原样返回这份 screens
          startPayload: { screens },
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      return { reused: null, created: inserted[0] };
    });
    const session = opened.reused ?? opened.created;
    if (!session) throw new InternalServerErrorException('开局失败，请重试');
    // R8 决策 225：复用分支返回快照里的 3 屏（与第一份投递完全一致），不再用本次现算的 screens；
    // 读不到快照（老局）才退回现算。原先注释里「两份投递各自随机出一份 screens」的容忍到此为止。
    const snapshotScreens = opened.reused
      ? readScreensSnapshot(opened.reused.startPayload)
      : null;
    const finalScreens = snapshotScreens ?? screens;
    if (!opened.reused) {
      // 各收自己同模式的上一局（决策 114 的口径顺延到 match）：配对局没有时间轴，
      // 也不做时间 sweep（决策 116）。决策 224 起先插新局再收旧局，排除刚插的这一局
      await this.closeUnfinishedSessions(stu.id, now, 'match', session.id);
      await this.db
        .update(student)
        .set({ lastActiveAt: now, updatedAt: now })
        .where(eq(student.id, stu.id));
    }

    return {
      sessionId: session.id,
      mode: 'match',
      scopeText,
      plannedCount: MATCH_TOTAL_PAIRS,
      startTime: toIsoRequired(session.startTime),
      screens: finalScreens,
    };
  }

  /**
   * 一屏 5 对一起提交（4.2）：逐对走 `submitAnswer`，唯一的索引兜底保证
   * 重复提交不会二次计分（A19）。不做"5 行一个大事务"，是因为 `submitAnswer`
   * 已经把明细、答对数、错题本、错题来源的先后顺序编排好了，劈成两份实现迟早会漂；
   * 中途断掉也只是少写几对，重提同一批是幂等的。
   */
  async submitMatchAnswer(
    studentId: string | undefined,
    sessionId: string,
    body: MatchSubmitRequest,
  ): Promise<MatchSubmitResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const rawPairs = Array.isArray(body?.pairs) ? body.pairs : [];
    if (rawPairs.length === 0) throw new BadRequestException('请先把这一屏连完');
    if (rawPairs.length > MATCH_PAIRS_PER_SCREEN) {
      throw new BadRequestException('一次最多提交 5 对');
    }
    const pairs: MatchSubmitPair[] = [];
    const seen = new Set<number>();
    for (const item of rawPairs) {
      const questionId = Number(item?.questionId);
      const selectedSense = String(item?.selectedSense ?? '').trim();
      if (!Number.isInteger(questionId) || questionId <= 0) {
        throw new BadRequestException('题目参数不正确');
      }
      if (!selectedSense) throw new BadRequestException('每一句都要选一个义项');
      if (seen.has(questionId)) throw new BadRequestException('同一句不能提交两次');
      seen.add(questionId);
      pairs.push({ questionId, selectedSense });
    }

    // R8-21（决策 220 / X6）：match 局在入口先做无状态校验（不新建什么"成池表"），
    // 任一违反直接 400、一对都不写；非 match 模式的局不受影响（沿用旧行为：逐对走 submitAnswer）。
    if (!UUID_PATTERN.test(sessionId)) throw new NotFoundException('练习记录不存在');
    const sessionRows = await this.db
      .select({ id: practiceSession.id, mode: practiceSession.mode })
      .from(practiceSession)
      .where(and(eq(practiceSession.id, sessionId), eq(practiceSession.studentId, stu.id)))
      .limit(1);
    if (sessionRows.length === 0) throw new NotFoundException('练习记录不存在');
    if (sessionRows[0].mode === 'match') {
      await this.assertMatchBatch(stu.classId, sessionId, pairs);
    }

    const results: MatchPairResult[] = [];
    for (const pair of pairs) {
      const answer = await this.submitAnswer(stu.id, sessionId, {
        questionId: pair.questionId,
        selectedOption: pair.selectedSense,
      });
      results.push({
        questionId: pair.questionId,
        selectedSense: pair.selectedSense,
        correctSense: answer.correctAnswer,
        isCorrect: answer.isCorrect,
        explain: answer.explain,
        wrongCount: answer.wrongCount,
        alreadyAnswered: answer.alreadyAnswered,
        // 每一对原样带出 submitAnswer 的 creditGained，一屏 5 对由前端求和 → 飘 +5（决策 179）
        creditGained: answer.creditGained ?? 0,
        creditReason: answer.creditReason,
        workId: answer.workId ?? null,
        workTitle: answer.workTitle ?? null,
      });
    }

    const [aggregate] = await this.db
      .select({
        total: count(),
        correct: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = true)::int`,
      })
      .from(answerDetail)
      .where(eq(answerDetail.sessionId, sessionId));
    const totalAnswered = Number(aggregate?.total ?? 0);
    const totalCorrect = Number(aggregate?.correct ?? 0);
    return {
      results,
      totalAnswered,
      totalCorrect,
      finished: totalAnswered >= MATCH_TOTAL_PAIRS,
    };
  }

  /**
   * R8-21（X6）：match 局外提交拦截。六条全在写库前判完，任一不满足 → 400：
   *   ① 本批必须 5 对（MATCH_PAIRS_PER_SCREEN）
   *   ② 5 题同一实词，且都属本班题库
   *   ③ 5 题都有出处（extractExcerpt 能取到「引文」（出处））
   *   ④ 该词仍满足进池门槛：该班带出处的题里答案 distinct ≥ 5（与 startMatch 同口径，复算一次）
   *   ⑤ 一屏 5 个所选义项互不相同
   *   ⑥ 本局已提交 + 5 ≤ 15 对（MATCH_TOTAL_PAIRS），且本局已提交过的实词不能再出现
   *
   * R8 补丁（决策 223）：幂等重放放行——同一批 5 对在本局作答明细里
   * 已全部存在且所选义项逐一相同 → 直接放行（不是越界提交，是老判据 A19 要求的
   * 「重复提交同一屏 → 200 + alreadyAnswered 全 true + totalAnswered 不变」）。
   * 不满足重放条件的（同词换题、换义项、超量）照旧落到后面的校验返回 400。
   *
   * R8 补丁（决策 227，A18 间歇 400）：网关会把一次 POST 投递两遍，两份各写各的、没有互相等待。
   * 投递②做校验时投递①可能只写下了这一屏的前 k 对（k = 1..4）——旧判据要求「5 对全在才算重放」，
   * 于是一份合法的重复投递反而被 ⑥「这一屏的实词本局已经练过了」拦成 400。
   * 现在把「是不是同一屏的重放」的判断放宽成两条，并且和 ⑥ 共用**同一条 SQL 读出来的一致性快照**
   * （不再先读一次 prior 再读一次 count —— 两次读数之间投递①又写了几行的话，旧写法照样会误判）：
   *   A. 本局里与本批 5 题重合的作答行非空，且每一行都与本批「同题同选项」（有任一行选项不同 → 不是重放）；
   *   B. 本局里这个实词已经写下的作答行全部落在这 5 题之内
   *      （有落在外面的 → 是本局练过这个词的另一屏，X6 ⑥ 照拦）。
   * 两条都成立 → 视为 in-flight 重放直接放行：已写的行由 submitAnswer 走 alreadyAnswered（不重复计分、
   * 不多出行），还没写的行两条投递谁先插谁写，5 行最终各落一次。
   * 整屏 5 行都在的重放（决策 223 原判据）是 k = 5 的特例，同一套判据覆盖。
   */
  private async assertMatchBatch(
    classId: string,
    sessionId: string,
    pairs: MatchSubmitPair[],
  ): Promise<void> {
    if (pairs.length !== MATCH_PAIRS_PER_SCREEN) {
      throw new BadRequestException(`一屏必须一次提交 ${MATCH_PAIRS_PER_SCREEN} 对`);
    }
    const ids = pairs.map((pair) => pair.questionId);
    const rows = await this.db
      .select({ id: question.id, word: question.word, stem: question.stem })
      .from(question)
      .where(and(eq(question.classId, classId), inArray(question.id, ids)));
    if (rows.length !== ids.length) {
      throw new BadRequestException('题目不存在或不属于本班');
    }
    const words = new Set(rows.map((row) => row.word));
    if (words.size !== 1) {
      throw new BadRequestException('一屏里的 5 句必须是同一个实词');
    }
    const word = rows[0]?.word ?? '';
    if (rows.some((row) => !extractExcerpt(row.stem))) {
      throw new BadRequestException('这一屏里有例句缺少出处，不能提交');
    }
    if (new Set(pairs.map((pair) => pair.selectedSense)).size !== pairs.length) {
      throw new BadRequestException('同一屏的 5 个义项不能重复');
    }
    const senseRows = await this.db
      .select({ stem: question.stem, answer: question.answer })
      .from(question)
      .where(and(eq(question.classId, classId), eq(question.word, word)));
    const senses = new Set(
      senseRows
        .filter((row) => extractExcerpt(row.stem))
        .map((row) => row.answer.trim())
        .filter(Boolean),
    );
    if (senses.size < MATCH_MIN_EXCERPTED_QUESTIONS) {
      throw new BadRequestException('该实词暂不满足配对条件');
    }

    // 决策 227：条数、本批命中的行、本词已练的行，全部来自下面这一条 SQL 的一致性快照。
    const sessionRows = await this.db
      .select({
        questionId: answerDetail.questionId,
        selectedOption: answerDetail.selectedOption,
        word: question.word,
      })
      .from(answerDetail)
      .innerJoin(question, eq(question.id, answerDetail.questionId))
      .where(eq(answerDetail.sessionId, sessionId));
    const submittedCount = sessionRows.length;
    if (submittedCount === 0) return;
    const inBatchRows = sessionRows.filter((row) => ids.includes(row.questionId));
    const sameWordRows = sessionRows.filter((row) => row.word === word);
    const allSameOption =
      inBatchRows.length > 0 &&
      inBatchRows.every((row) =>
        pairs.some(
          (pair) => pair.questionId === row.questionId && pair.selectedSense === row.selectedOption,
        ),
      );
    const sameWordOnlyInBatch = sameWordRows.every((row) => ids.includes(row.questionId));
    if (allSameOption && sameWordOnlyInBatch) return;

    if (submittedCount + pairs.length > MATCH_TOTAL_PAIRS) {
      throw new BadRequestException(`本局最多提交 ${MATCH_TOTAL_PAIRS} 对，这一屏超出了上限`);
    }
    if (sameWordRows.length > 0) {
      throw new BadRequestException('这一屏的实词本局已经练过了');
    }
  }

  async submitAnswer(
    studentId: string | undefined,
    sessionId: string,
    body: SubmitAnswerRequest,
  ): Promise<SubmitAnswerResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const questionId = Number(body?.questionId);
    const selectedOption = String(body?.selectedOption ?? '');
    if (!Number.isInteger(questionId) || questionId <= 0) {
      throw new BadRequestException('题目参数不正确');
    }
    if (!selectedOption) {
      throw new BadRequestException('请选择答案');
    }

    return this.db.transaction(async (tx) => {
      const sessionRows = await tx
        .select()
        .from(practiceSession)
        .where(
          and(eq(practiceSession.id, sessionId), eq(practiceSession.studentId, stu.id)),
        )
        .limit(1);
      if (sessionRows.length === 0) throw new NotFoundException('练习记录不存在');
      const session = sessionRows[0];
      if (session.endTime) throw new BadRequestException('该次练习已结束');

      const questionRows = await tx
        .select()
        .from(question)
        .where(and(eq(question.id, questionId), eq(question.classId, stu.classId)))
        .limit(1);
      if (questionRows.length === 0) throw new NotFoundException('题目不存在');
      const q = questionRows[0];
      const options = parseOptions(q.options);
      if (session.mode === 'match') {
        // 4.3：配对允许连到"该题 options 里没有的第 5 个义项"，
        // 所以判定口径从"在本题选项里"放宽成"在该词的义项集合里"（与词典 senseMap 同口径）。
        // 其余模式一字不改——普通题选了不在选项里的值仍然是 400。
        const senses = await this.senseSetOf(stu.classId, q.word);
        if (!senses.has(selectedOption)) {
          throw new BadRequestException('所选义项不在该实词的义项中');
        }
      } else if (!options.includes(selectedOption)) {
        throw new BadRequestException('所选选项不在题目选项中');
      }
      const isCorrect = selectedOption === q.answer;
      const now = new Date();

      // 顺序一：先写作答明细。唯一索引 (session_id, question_id) 兜底，连点或重试只会落一条记录
      const inserted = await tx
        .insert(answerDetail)
        .values({
          classId: stu.classId,
          studentId: stu.id,
          sessionId: session.id,
          questionId: q.id,
          selectedOption,
          isCorrect,
          answeredAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({
          target: [answerDetail.sessionId, answerDetail.questionId],
        })
        .returning({ id: answerDetail.id });

      if (inserted.length === 0) {
        // 重复提交：直接返回已记录的结果，不能再次累加错题次数或答对数
        const existingRows = await tx
          .select()
          .from(answerDetail)
          .where(
            and(
              eq(answerDetail.sessionId, session.id),
              eq(answerDetail.questionId, q.id),
            ),
          )
          .limit(1);
        const wrongRows = await tx
          .select()
          .from(wrongQuestion)
          .where(
            and(eq(wrongQuestion.studentId, stu.id), eq(wrongQuestion.questionId, q.id)),
          )
          .limit(1);
        const existing = existingRows[0];
        const dupTitle =
          q.workId != null ? (await this.workTitlesById([q.workId])).get(q.workId) ?? null : null;
        return {
          isCorrect: existing ? existing.isCorrect : isCorrect,
          correctAnswer: q.answer,
          explain: q.explain,
          wrongCount: wrongRows[0]?.wrongCount ?? 0,
          alreadyAnswered: true,
          // 重复提交一律不给分（决策 179：飘字只在真入账时出现）；
          // 原因是「这局已经提交过这一题」，给前端说清用
          creditGained: 0,
          creditReason: 'dup_today' as const,
          workId: q.workId ?? null,
          workTitle: dupTitle,
        };
      }

      // 顺序二：明细成功落库后再更新错题本，两步在同一事务里，避免明细失败却把累计次数加多
      let wrongCount = 0;
      if (isCorrect) {
        await tx
          .update(practiceSession)
          .set({
            correctCount: sql`${practiceSession.correctCount} + 1`,
            updatedAt: now,
          })
          .where(eq(practiceSession.id, session.id));
        // 答对只累加 correct_count，不新建、不移出、不清零错题记录
        const updatedWrong = await tx
          .update(wrongQuestion)
          .set({
            correctCount: sql`${wrongQuestion.correctCount} + 1`,
            updatedAt: now,
          })
          .where(
            and(eq(wrongQuestion.studentId, stu.id), eq(wrongQuestion.questionId, q.id)),
          )
          .returning({ wrongCount: wrongQuestion.wrongCount });
        wrongCount = updatedWrong[0]?.wrongCount ?? 0;
      } else {
        const [priorCorrect] = await tx
          .select({ total: count() })
          .from(answerDetail)
          .where(
            and(
              eq(answerDetail.studentId, stu.id),
              eq(answerDetail.questionId, q.id),
              eq(answerDetail.isCorrect, true),
            ),
          );
        const [upserted] = await tx
          .insert(wrongQuestion)
          .values({
            classId: stu.classId,
            studentId: stu.id,
            questionId: q.id,
            wrongCount: 1,
            correctCount: Number(priorCorrect?.total ?? 0),
            lastWrongAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [wrongQuestion.studentId, wrongQuestion.questionId],
            set: {
              wrongCount: sql`${wrongQuestion.wrongCount} + 1`,
              lastWrongAt: now,
              updatedAt: now,
            },
          })
          .returning({ wrongCount: wrongQuestion.wrongCount });
        wrongCount = upserted?.wrongCount ?? 1;

        // R5-2：错题来源单独记一行（每人 × 每题 × 每模式），和错题本同一个事务。
        // 只增不减：答对不清来源，来源回答的是"这题我在哪错过"，不是"现在还错不错"。
        // class_id 取 student.class_id（不从前端取），冲突时顺手纠正，转班后自动跟随。
        await tx
          .insert(wrongSource)
          .values({
            classId: stu.classId,
            studentId: stu.id,
            questionId: q.id,
            mode: session.mode,
            wrongCount: 1,
            lastWrongAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [wrongSource.studentId, wrongSource.questionId, wrongSource.mode],
            set: {
              wrongCount: sql`${wrongSource.wrongCount} + 1`,
              lastWrongAt: now,
              classId: stu.classId,
              updatedAt: now,
            },
          });
      }

      await tx
        .update(student)
        .set({ lastActiveAt: now, updatedAt: now })
        .where(eq(student.id, stu.id));

      // R7（决策 149/179）：答对就在**同一事务**里给 1 学分。
      // 没入账时把原因带出去（dup_today / daily_cap），前端才能说清是哪一堵墙挡下的；
      // 答错不给分，也就没有原因可讲。
      const credit = isCorrect
        ? await awardAnswerCredit(tx as unknown as DbLike, {
            classId: stu.classId,
            studentId: stu.id,
            questionId: q.id,
            sessionId: session.id,
            now,
          })
        : null;
      const title =
        q.workId != null ? (await this.workTitlesById([q.workId])).get(q.workId) ?? null : null;

      return {
        isCorrect,
        correctAnswer: q.answer,
        explain: q.explain,
        wrongCount,
        alreadyAnswered: false,
        creditGained: credit?.gained ?? 0,
        creditReason: credit?.reason,
        workId: q.workId ?? null,
        workTitle: title,
      };
    });
  }

  async finishPractice(
    studentId: string | undefined,
    sessionId: string,
  ): Promise<PracticeSessionSummary> {
    const stu = await findStudentOrThrow(this.db, studentId);
    return this.finalizePracticeSession(sessionId, stu.id, new Date());
  }

  private async finalizePracticeSession(
    sessionId: string,
    studentId: string,
    now: Date,
  ): Promise<PracticeSessionSummary> {
    return this.db.transaction(async (tx) => {
      const sessionRows = await tx
        .select()
        .from(practiceSession)
        .where(
          and(
            eq(practiceSession.id, sessionId),
            eq(practiceSession.studentId, studentId),
          ),
        )
        .limit(1);
      if (sessionRows.length === 0) throw new NotFoundException('练习记录不存在');
      const session = sessionRows[0];

      const [stat] = await tx
        .select({
          total: count(),
          correct: sql<number>`count(*) filter (where ${answerDetail.isCorrect} = true)::int`,
          lastAnsweredAt: max(answerDetail.answeredAt),
        })
        .from(answerDetail)
        .where(eq(answerDetail.sessionId, session.id));
      const totalAnswered = Number(stat?.total ?? 0);
      const correctCount = Number(stat?.correct ?? 0);
      const lastAnsweredIso = toIso(stat?.lastAnsweredAt ?? null);
      const lastAnsweredAt = lastAnsweredIso ? new Date(lastAnsweredIso) : null;
      // 普通练习沿用 R3 口径：收尾时刻取"最后作答时刻"（中途走掉的人不算在耗时间里）。
      // 限时局不能这么算（决策 92）：限时榜第三键是"用时更长在前"，而计时器走的是墙钟墙。
      // 用最后作答时刻会把"认真答满、最后几秒在想"的人记少，等于惩罚认真玩的人。
      // 所以 timed 一律以服务端收尾这一刻为准。
      // 限时局时长上限：base + 加时封顶（60 局 90 秒、120 局 150 秒）。
      // 收尾时刻要按这个上限夹一下（决策 95）：关页兜底没生效、隔了一夜才被
      // 下一条练习顺手收尾时，`now - start` 会是几个小时，截断后就是"满窗口"，
      // 榜上会凭空多一条「90 秒 0 题」。夹住之后，晚收尾与准时收尾记的是同一个值。
      const timedCapSeconds = parseTimedBaseSeconds(session.scopeText) + TIMED_BONUS_CAP;
      const timedDeadline = new Date(
        session.startTime.getTime() + timedCapSeconds * 1000,
      );
      const endTime =
        session.mode === 'timed'
          ? (session.endTime ??
            new Date(Math.min(now.getTime(), timedDeadline.getTime())))
          : (session.endTime ?? lastAnsweredAt ?? session.startTime);
      const durationRaw =
        session.endTime !== null && session.durationSeconds !== null
          ? session.durationSeconds
          : Math.max(
              0,
              Math.round((endTime.getTime() - session.startTime.getTime()) / 1000),
            );
      // 限时局按 [0, base + 30] 截断（决策 80/82/92）：加时封顶 30 秒写在共享常量里，
      // 表里不加列，base 只从服务端自己写的 scope_text 取。
      // 下限放成 0 而不是 1：零作答就是 0 秒，跟全站"零作答记 0 秒"的口径一致。
      const durationSeconds =
        session.mode === 'timed'
          ? totalAnswered === 0
            ? 0
            : Math.min(Math.max(0, durationRaw), timedCapSeconds)
          : durationRaw;

      await tx
        .update(practiceSession)
        .set({ correctCount, endTime, durationSeconds, updatedAt: now })
        .where(eq(practiceSession.id, session.id));

      return {
        id: session.id,
        mode: isSessionMode(session.mode) ? session.mode : 'group',
        scopeText: session.scopeText,
        plannedCount: session.plannedCount,
        correctCount,
        totalAnswered,
        accuracy: accuracyOf(correctCount, totalAnswered),
        startTime: toIsoRequired(session.startTime),
        endTime: toIsoRequired(endTime),
        durationSeconds,
        // R7（决策 179）：本局实际入账学分，结算页「本局获得学分」用它
        creditGained: await creditsEarnedInSession(tx as unknown as DbLike, session.id),
      };
    });
  }

  /**
   * 全班级扫一遍"早该结束却没结束"的限时局（决策 95）。
   *
   * 为什么必须有这道服务端收敛：关页兜底（pagehide）依赖浏览器肯把请求发出去，
   * iOS 切走、进程被杀、网关 403 都可能失手。只靠客户端的话，一条 end_time 为
   * NULL 的 timed 局会一直挂着，直到这个人下次开练习才被顺手收尾——而那时
   * `now - start` 已经是几小时，被上限夹成"满窗口"，榜上多一条「90 秒 0 题」。
   *
   * 所以每次开局前把本班超窗的 timed 局结算掉：结算时刻在上限处夹住，
   * 晚收尾与准时收尾记同一个时长（零作答记 0 秒）。
   */
  private async sweepStaleTimedSessions(
    classId: string,
    now: Date,
  ): Promise<void> {
    const rows = await this.db
      .select({
        id: practiceSession.id,
        studentId: practiceSession.studentId,
        startTime: practiceSession.startTime,
        scopeText: practiceSession.scopeText,
      })
      .from(practiceSession)
      .where(
        and(
          eq(practiceSession.classId, classId),
          eq(practiceSession.mode, 'timed'),
          isNull(practiceSession.endTime),
        ),
      );
    for (const row of rows) {
      const capSeconds = parseTimedBaseSeconds(row.scopeText) + TIMED_BONUS_CAP;
      const deadline = row.startTime.getTime() + capSeconds * 1000;
      // 还在时间窗内的不动：它可能正被别的设备玩着，收掉就成了抢答
      if (now.getTime() <= deadline) continue;
      await this.finalizePracticeSession(row.id, row.studentId, now);
    }
  }

  /**
   * 收尾该生所有未结束会话。
   *
   * `onlyMode` 只给限时局用（决策 83）：开限时局时只收上一次的限时局，
   * 别把学生正在进行的普通练习顺手结束掉。
   */
  /**
   * 某实词的全部义项文本（题库里该词所有题目的 `answer` 去重后 trim）。
   * 与 `dictionary.service` 的 `senseMap` 同口径：义项 = (word, answer) 去重。
   * 只读参考数据，不参与事务写入，所以直接用连接池查。
   */
  private async senseSetOf(classId: string, word: string): Promise<Set<string>> {
    const rows = await this.db
      .selectDistinct({ answer: question.answer })
      .from(question)
      .where(and(eq(question.classId, classId), eq(question.word, word)));
    const senses = new Set<string>();
    for (const row of rows) {
      const sense = row.answer.trim();
      if (sense) senses.add(sense);
    }
    return senses;
  }

  private async closeUnfinishedSessions(
    studentId: string,
    now: Date,
    onlyMode?: SessionMode,
    excludeId?: string,
  ): Promise<void> {
    const conditions = [
      eq(practiceSession.studentId, studentId),
      isNull(practiceSession.endTime),
    ];
    if (onlyMode) conditions.push(eq(practiceSession.mode, onlyMode));
    // R8 决策 224：开局改成「先插新局、再收旧局」（查重与建局同事务），
    // 所以收旧局时必须把刚插的这一局自己排除掉，否则新局一出生就被自己收尾
    if (excludeId) conditions.push(ne(practiceSession.id, excludeId));
    const rows = await this.db
      .select({ id: practiceSession.id })
      .from(practiceSession)
      .where(and(...conditions));
    for (const row of rows) {
      await this.finalizePracticeSession(row.id, studentId, now);
    }
  }

  private async resolveResumePool(
    stu: typeof student.$inferSelect,
    session: typeof practiceSession.$inferSelect,
    excludedIds: number[],
  ): Promise<QuestionRow[]> {
    // 反解前先剥掉验收账号的展示前缀（`[验收] `），否则下面的正则与全等匹配全部落空，
    // 续做接口会给出一局 0 题的空局（第七轮收尾补，见 helpers 里的说明）
    const scope = stripVerifyScopePrefix(session.scopeText);
    const baseConditions = [eq(question.classId, stu.classId)];
    if (excludedIds.length > 0) {
      baseConditions.push(notInArray(question.id, excludedIds));
    }
    // 决策 229（R8-L3-b 第 2 段）：游戏局（combo / timed / match）不能折成 group 去匹配分组名 ——
    // 它们的 scopeText 是「连击闯关 · 全部实词」「限时冲刺 · … · N 秒」「义项配对 · …」，永远匹配不上
    // WORD_GROUPS / question_group，旧写法落到 `if (!matched) return []` → 续做 remainingQuestions=[] →
    // 客户端拿到 0 题空局、1.5s 后被判「已结束」清掉本地状态（记录页「继续作答」也救不回来）。
    // 现口径：
    //  - combo / timed：开局就把题面快照写进了 start_payload.questionIds（决策 225），按快照原题序还原
    //    （已答题由 excludedIds 滤掉）→ 剩余题 = 原局题面 − 已答，不重新随机、不换题面；
    //  - match：快照存的是 screens 不是 questionIds（没有独立配对续做页）→ 走下面的全题库排除已答兜底。
    if (isGameMode(session.mode)) {
      const snapIds = readQuestionIdSnapshot(session.startPayload);
      if (snapIds) {
        const snapRows = await this.db
          .select()
          .from(question)
          .where(
            and(
              eq(question.classId, stu.classId),
              inArray(question.id, snapIds),
              ...(excludedIds.length > 0 ? [notInArray(question.id, excludedIds)] : []),
            ),
          );
        const byId = new Map(snapRows.map((row) => [row.id, row]));
        const ordered = snapIds
          .map((id) => byId.get(id))
          .filter((row): row is QuestionRow => row !== undefined);
        if (ordered.length > 0) return ordered;
      }
      return this.db.select().from(question).where(and(...baseConditions));
    }
    const mode: PracticeMode = isPracticeMode(session.mode) ? session.mode : 'group';
    if (mode === 'work') {
      // R8-19（决策 212）：反解 `篇目《title》`（先剥了验收前缀）→ work 表按 raw title 找 →
      // 与 start 共用 buildWorkPool，同一池、同一顺序（未命中题置尾，与开局一致）
      const match = /^篇目《(.+)》$/.exec(scope);
      const title = match?.[1]?.trim();
      if (!title) return [];
      const workRows = await this.db
        .select({ id: work.id })
        .from(work)
        .where(eq(work.title, title))
        .limit(1);
      const workId = workRows[0]?.id;
      if (workId == null) return [];
      const workPool = await buildWorkPool(this.db, stu.classId, Number(workId));
      return workPool?.pool ?? [];
    }
    if (mode === 'word') {
      const match = /^实词「(.+)」$/.exec(scope);
      const word = match?.[1]?.trim();
      if (!word) return [];
      return this.db
        .select()
        .from(question)
        .where(and(...baseConditions, eq(question.word, word)));
    }
    if (mode === 'group') {
      const groupDef = WORD_GROUPS.find(
        (group) => `${group.name} ${group.wordRange}` === scope,
      );
      if (groupDef) {
        return this.db
          .select()
          .from(question)
          .where(and(...baseConditions, eq(question.groupNo, groupDef.groupNo)));
      }
      const groups = await this.db
        .select()
        .from(questionGroup)
        .where(eq(questionGroup.classId, stu.classId));
      const matched = groups.find(
        (group) => `${group.name} ${group.wordRange}` === scope,
      );
      if (!matched) return [];
      return this.db
        .select()
        .from(question)
        .where(and(...baseConditions, eq(question.groupNo, matched.groupNo)));
    }
    if (mode === 'wrong_review') {
      const wrongConditions = [
        eq(wrongQuestion.studentId, stu.id),
        eq(wrongQuestion.classId, stu.classId),
        gt(wrongQuestion.wrongCount, 0),
      ];
      if (excludedIds.length > 0) {
        wrongConditions.push(notInArray(question.id, excludedIds));
      }
      const rows = await this.db
        .select({ questionRow: question })
        .from(wrongQuestion)
        .innerJoin(question, eq(question.id, wrongQuestion.questionId))
        .where(and(...wrongConditions));
      return rows.map((row) => row.questionRow);
    }
    return this.db.select().from(question).where(and(...baseConditions));
  }

  async getUnfinishedPractice(
    studentId: string | undefined,
    sessionId?: string,
    includeGames = false,
  ): Promise<UnfinishedPracticeResponse | null> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const conditions = [
      eq(practiceSession.studentId, stu.id),
      isNull(practiceSession.endTime),
    ];
    // 游戏局默认不留断点（决策 83 / 104 / 115）：主菜单这条路径是最后一道强制拦截。
    // 只靠前端 pagehide 的 beacon 不够——浏览器崩溃、iOS 切出界面时发不出去，
    // 一条 end_time 为 NULL 的游戏局就会在主菜单变成"点进去就结束"的卡。
    // 答题页例外（决策 90）：它必须知道"这局还开着没有"，否则刚开局的那一局
    // 查不到自己就会被判成"已结束"并删掉本地状态。所以只有显式 includeGames 才放开。
    //
    // 这里改成白名单（决策 104）：默认只认 PRACTICE_MODES，按名字排除的话，
    // 以后每加一个游戏模式都得回来补一行，漏了就悄悄在主菜单长出一张卡。
    if (!includeGames) {
      conditions.push(inArray(practiceSession.mode, PRACTICE_MODES));
    }
    const targetSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
    if (targetSessionId) {
      if (!UUID_PATTERN.test(targetSessionId)) return null;
      conditions.push(eq(practiceSession.id, targetSessionId));
    }
    const sessionRows = await this.db
      .select()
      .from(practiceSession)
      .where(and(...conditions))
      .orderBy(desc(practiceSession.startTime))
      .limit(1);
    const session = sessionRows[0];
    if (!session) return null;

    const answeredRows = await this.db
      .select({
        questionRow: question,
        selectedOption: answerDetail.selectedOption,
        isCorrect: answerDetail.isCorrect,
        answeredAt: answerDetail.answeredAt,
      })
      .from(answerDetail)
      .innerJoin(question, eq(question.id, answerDetail.questionId))
      .where(eq(answerDetail.sessionId, session.id))
      .orderBy(asc(answerDetail.answeredAt), asc(answerDetail.questionId));
    const answeredIds = answeredRows.map((row) => row.questionRow.id);
    const wrongMap = new Map<number, number>();
    const reportMap = new Map<number, string>();
    if (answeredIds.length > 0) {
      const wrongRows = await this.db
        .select({
          questionId: wrongQuestion.questionId,
          wrongCount: wrongQuestion.wrongCount,
        })
        .from(wrongQuestion)
        .where(
          and(
            eq(wrongQuestion.studentId, stu.id),
            inArray(wrongQuestion.questionId, answeredIds),
          ),
        );
      for (const row of wrongRows) wrongMap.set(row.questionId, row.wrongCount);
      const reportRows = await this.db
        .select({
          questionId: questionReport.questionId,
          note: questionReport.note,
        })
        .from(questionReport)
        .where(
          and(
            eq(questionReport.studentId, stu.id),
            inArray(questionReport.questionId, answeredIds),
          ),
        );
      for (const row of reportRows) reportMap.set(row.questionId, row.note);
    }
    const answered: UnfinishedAnsweredQuestion[] = answeredRows.map((row) => ({
      ...toPracticeQuestion(row.questionRow),
      selectedOption: row.selectedOption,
      isCorrect: row.isCorrect,
      correctAnswer: row.questionRow.answer,
      explain: row.questionRow.explain,
      answeredAt: toIsoRequired(row.answeredAt),
      wrongCount: wrongMap.get(row.questionRow.id) ?? 0,
      reported: reportMap.has(row.questionRow.id),
      reportNote: reportMap.get(row.questionRow.id) ?? '',
    }));
    const remainingCount = Math.max(0, session.plannedCount - answered.length);
    let remainingQuestions: PracticeQuestion[] = [];
    if (remainingCount > 0) {
      const pool = await this.resolveResumePool(stu, session, answeredIds);
      const answeredSet = new Set<number>(answeredIds);
      // R8-19：work 局的出题顺序 = 池顺序（按篇目正文先后），续做不得打乱（验收 B9「池与顺序一致」）；
      // 决策 229：combo / timed 的池是按 start_payload 快照原题序还原的（剩余题 = 原局题面 − 已答），
      // 同样不得 shuffle 打乱；match（无 questionIds 快照，走全题库兜底）与其余练习模式维持先 shuffle。
      const preserveOrder =
        session.mode === 'work' ||
        (isGameMode(session.mode) && readQuestionIdSnapshot(session.startPayload) !== null);
      const ordered = preserveOrder ? pool : shuffle(pool);
      const rest = ordered
        .filter((item) => !answeredSet.has(item.id))
        .slice(0, remainingCount);
      const restTitles = await this.workTitlesById(rest.map((row) => row.workId ?? null));
      remainingQuestions = rest.map((row) =>
        toPracticeQuestion(row, row.workId != null ? restTitles.get(row.workId) : null),
      );
    }
    // 原样返回真实模式（决策 123）：这里折成 'group' 会让续做回来的连击局变成
    // 一个"HUD 是普通进度条、没有档位"的假练习局。
    // 表里存的是 string，过一道 isSessionMode 收窄；认不出才退回 group（脏数据兜底）
    const mode: SessionMode = isSessionMode(session.mode) ? session.mode : 'group';
    return {
      sessionId: session.id,
      mode,
      scopeText: session.scopeText,
      plannedCount: session.plannedCount,
      startTime: toIsoRequired(session.startTime),
      answered,
      remainingQuestions,
    };
  }

  async reportQuestion(
    studentId: string | undefined,
    questionId: number,
    body?: ReportQuestionRequest,
  ): Promise<ReportQuestionResponse> {
    const stu = await findStudentOrThrow(this.db, studentId);
    const qid = Number(questionId);
    if (!Number.isInteger(qid) || qid <= 0) {
      throw new BadRequestException('题目参数不正确');
    }
    const note = typeof body?.note === 'string' ? body.note.trim() : '';
    if (note.length > 200) {
      throw new BadRequestException('备注最多 200 个字');
    }
    const questionRows = await this.db
      .select({ id: question.id })
      .from(question)
      .where(and(eq(question.id, qid), eq(question.classId, stu.classId)))
      .limit(1);
    if (questionRows.length === 0) throw new NotFoundException('题目不存在');
    const now = new Date();
    // 同一用户对同一题只保留一条标记；重复上报更新备注与时间，并重置为待处理
    await this.db
      .insert(questionReport)
      .values({
        classId: stu.classId,
        studentId: stu.id,
        questionId: qid,
        note,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [questionReport.studentId, questionReport.questionId],
        set: { note, status: 'pending', updatedAt: now },
      });
    return {
      reported: true,
      note,
      status: 'pending',
      reportedAt: now.toISOString(),
    };
  }
}
