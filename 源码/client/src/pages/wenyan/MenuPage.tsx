import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  BookMarked,
  BookOpen,
  BookText,
  ChartColumn,
  ChevronRight,
  Gamepad2,
  Map as MapIcon,
  Play,
  RotateCcw,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { wenyan } from '@client/src/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatAnnouncementDay, readAnnSeen } from '@/lib/announcements';
import { STALE_TIME } from '@/lib/query-options';
import {
  clearQuizState,
  clearStudentSession,
  formatDateTime,
  loadQuizState,
  QuizState,
  saveQuizState,
} from '@/lib/wenyan';
import { buildResumeQuizState } from '@/lib/quiz-flow';
import {
  formatLastPracticeRelativeTime,
  getLastPracticeCardTitle,
  getLastPracticeTarget,
  loadLastPracticeConfig,
} from '@/lib/last-practice';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';

interface MenuEntry {
  to: string;
  title: string;
  description: string;
  icon: LucideIcon;
  highlight?: boolean;
}

/** 小格：只有图标 + 标题，不带描述（决策 108） */
interface MenuCell {
  to: string;
  title: string;
  icon: LucideIcon;
}

/**
 * 主菜单三组（决策 108 / 117 / 119）：练 / 查 / 看。
 *
 * 入口总数 **8** 个（9 → 8）：砍掉的两张正是内容重复的入口——「我的记录」降级为
 * 「我的统计」的子页，「班级错题本」并入 `/wrong-book` 的班级 tab，能力一个没砍。
 * 「限时冲刺」不再单独占格，收进「游戏模式」，后面两种玩法也在那一页里加。
 * 整屏高度从 756px 压到约 320px，手机上一屏能看完。
 */
const practiceEntries: MenuEntry[] = [
  {
    to: '/select',
    title: '开始刷题',
    description: '按分组、单字或全部实词练习',
    icon: BookOpen,
    highlight: true,
  },
  {
    to: '/games',
    title: '游戏模式',
    description: '限时冲刺等玩法，答错有代价',
    icon: Gamepad2,
  },
];

// 「看错题」和「练错题」是同一件事的两半，并排放（决策 119）
const practiceCells: MenuCell[] = [
  { to: '/wrong-book', title: '错题本', icon: BookMarked },
  { to: '/wrong-review', title: '错题重做', icon: RotateCcw },
];

const lookupCells: MenuCell[] = [
  { to: '/dictionary', title: '实词词典', icon: BookText },
];

const viewCells: MenuCell[] = [
  { to: '/map', title: '掌握地图', icon: MapIcon },
  { to: '/stats', title: '我的统计', icon: ChartColumn },
  { to: '/leaderboard', title: '排行榜', icon: Trophy },
];

const BigEntryCard = ({ item }: { item: MenuEntry }) => {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      className={`flex min-h-[72px] w-full items-center gap-3 rounded-2xl border p-4 text-left transition-colors ${
        item.highlight
          ? 'border-wy-primary-hover/60 bg-wy-primary/35 hover:bg-wy-primary/50'
          : 'border-white/10 bg-wy-card hover:border-wy-primary-hover/60 hover:bg-white/5'
      }`}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{item.title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-wy-muted">
          {item.description}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-wy-muted" />
    </Link>
  );
};

const SmallEntryCard = ({ item, wide }: { item: MenuCell; wide?: boolean }) => {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      className={`flex min-h-[52px] items-center gap-2 rounded-xl border border-white/10 bg-wy-card px-3 text-left transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5 ${
        wide ? 'col-span-2' : ''
      }`}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1 text-sm font-medium">{item.title}</span>
    </Link>
  );
};

const MenuPage = () => {
  const session = useStudentSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [localQuiz, setLocalQuiz] = useState<QuizState | null>(() =>
    session ? loadQuizState(session.studentId) : null,
  );

  const unfinishedQuery = useQuery({
    queryKey: ['wenyan', 'unfinished', session?.studentId],
    queryFn: () => wenyan.fetchUnfinishedPractice(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.unfinished,
    retry: false,
  });

  // R8-09 公告首卡（决策 198）：与 /announcements 共用同一份缓存（queryKey 前缀 ['wenyan','announcements']）
  const announcementsQuery = useQuery({
    queryKey: ['wenyan', 'announcements', session?.studentId],
    queryFn: () => wenyan.fetchAnnouncements(session?.studentId ?? '', 30),
    enabled: !!session,
    staleTime: STALE_TIME.announcements,
    retry: false,
  });

  // R8-07 签到条 + 宠物快照：与 PetCompanion 的 ['wenyan','pet',studentId] 是同一个 key，
  // 任一处签到 / 喂养成功 invalidate 之后两边同时刷新（两处联动）
  const petQuery = useQuery({
    queryKey: ['wenyan', 'pet', session?.studentId],
    queryFn: () => wenyan.fetchPet(session?.studentId ?? ''),
    enabled: !!session,
    staleTime: STALE_TIME.pet,
    retry: false,
  });

  // R5-1：主菜单是移动端停留最久的一屏，趁空闲把接下来最可能点的 5 个页面代码包预取下，
  // 用户点进去时就不用再等一次分包下载（这几个 chunk 与 app.tsx 里 lazy() 的路径完全一致，
  // 命中的是同一份产物）。idle 不回调用 setTimeout 兜底，离开菜单时取消，避免白跑。
  useEffect(() => {
    const idleHost = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    let idleHandle: number | null = null;
    let timerHandle: number | null = null;

    const warm = () => {
      void import('@client/src/pages/wenyan/GroupSelectPage');
      void import('@client/src/pages/wenyan/QuizPage');
      void import('@client/src/pages/wenyan/GamesPage');
      void import('@client/src/pages/wenyan/MatchPage');
      void import('@client/src/pages/wenyan/WrongBookPage');
      void import('@client/src/pages/wenyan/DictionaryPage');
    };

    if (typeof idleHost.requestIdleCallback === 'function') {
      idleHandle = idleHost.requestIdleCallback(warm, { timeout: 1500 });
    } else {
      timerHandle = window.setTimeout(warm, 1200);
    }

    return () => {
      if (idleHandle !== null && typeof idleHost.cancelIdleCallback === 'function') {
        idleHost.cancelIdleCallback(idleHandle);
      }
      if (timerHandle !== null) window.clearTimeout(timerHandle);
    };
  }, []);

  const serverUnfinished = unfinishedQuery.data ?? null;
  const lastPractice = session ? loadLastPracticeConfig(session) : null;
  const activePractice = serverUnfinished
    ? {
        sessionId: serverUnfinished.sessionId,
        scopeText: serverUnfinished.scopeText,
        startTime: serverUnfinished.startTime,
        answeredCount: serverUnfinished.answered.length,
        plannedCount: serverUnfinished.plannedCount,
      }
    : localQuiz
      ? {
          sessionId: localQuiz.sessionId,
          scopeText: localQuiz.scopeText,
          startTime: localQuiz.startTime,
          answeredCount: Object.keys(localQuiz.answers).length,
          plannedCount: localQuiz.plannedCount,
        }
      : null;

  const abandonMutation = useMutation({
    mutationFn: async () => {
      if (!session) return;
      let targetSessionId = serverUnfinished?.sessionId;
      if (!targetSessionId) {
        const latest = await wenyan.fetchUnfinishedPractice(session.studentId);
        targetSessionId = latest?.sessionId;
      }
      if (targetSessionId) {
        await wenyan.finishPractice(session.studentId, targetSessionId);
      }
    },
    retry: false,
    onSuccess: () => {
      clearQuizState();
      setLocalQuiz(null);
      queryClient.setQueryData(
        ['wenyan', 'unfinished', session?.studentId],
        null,
      );
      toast.success('已放弃这次练习');
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'unfinished', session?.studentId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['wenyan', 'sessions', session?.studentId],
      });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '放弃练习失败，请重试'));
    },
  });

  // R8-06 每日签到（+10 固定、不占 200 日上限；判定全在服务端，这里只消费结果）
  const checkinMutation = useMutation({
    mutationFn: () => wenyan.fetchPetCheckin(session?.studentId ?? ''),
    retry: false,
    onSuccess: (result) => {
      queryClient.setQueryData(['wenyan', 'pet', session?.studentId], result);
      if (result.gained > 0) {
        toast.success('签到成功，学分 +10');
      } else {
        toast.info(result.line.trim() || '今天已经签过啦，明天再来～');
      }
      void queryClient.invalidateQueries({ queryKey: ['wenyan', 'pet'] });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '签到失败，请稍后重试'));
    },
  });

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const latestAnnouncement = announcementsQuery.data?.items[0] ?? null;
  const announcementTotal = announcementsQuery.data?.total ?? 0;
  const annSeen = readAnnSeen();
  const announcementUnread =
    !!latestAnnouncement && (!annSeen || latestAnnouncement.publishedAt > annSeen);
  const petSnap = petQuery.data ?? null;

  const handleSwitch = () => {
    clearStudentSession();
    navigate('/', { replace: true });
  };

  const handleContinue = () => {
    if (!session || !activePractice) return;
    if (serverUnfinished) {
      const local = loadQuizState(session.studentId);
      if (!local || local.sessionId !== serverUnfinished.sessionId) {
        const state = buildResumeQuizState(serverUnfinished, session.studentId);
        saveQuizState(state);
      }
    }
    navigate('/quiz');
  };

  return (
    <PageShell
      title="文言实词刷题"
      subtitle={`${session.nickname} · ${session.className}`}
      hideHome
      right={
        <button
          type="button"
          onClick={handleSwitch}
          className="min-h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-wy-muted transition-colors hover:bg-white/10 hover:text-white"
        >
          切换
        </button>
      }
    >
      {/* R8-08 公告首卡：公告小字 + 日期 + 标题（未读带「新」点）+ 正文两行 + 查看全部 N 条 ›；
          无公告 / 拉失败整卡不渲染（公告是锦上添花，不能挡主菜单） */}
      {latestAnnouncement ? (
        <Link
          to="/announcements"
          className="mb-3 block rounded-2xl border border-white/10 bg-wy-card p-4 transition-colors hover:border-wy-primary-hover/60 hover:bg-white/5"
        >
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold tracking-wide text-wy-primary-hover">公告</span>
            <span className="tnum text-[11px] text-wy-muted">
              {formatAnnouncementDay(latestAnnouncement.publishedAt)}
            </span>
          </div>
          <div className="mt-1.5 flex items-start gap-2">
            <h2 className="min-w-0 flex-1 break-words text-base font-semibold text-white">
              {latestAnnouncement.title}
            </h2>
            {announcementUnread ? (
              <span className="mt-1 shrink-0 rounded-full bg-wy-danger px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                新
              </span>
            ) : null}
          </div>
          <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-wy-muted">
            {latestAnnouncement.body}
          </p>
          <p className="mt-2 text-right text-xs text-wy-muted">查看全部 {announcementTotal} 条 ›</p>
        </Link>
      ) : null}

      {/* R8-07 签到条：公告卡正下方一条 slim 行（不是入口格，主菜单 8 个入口格一个没动）。
          未签 → 「已连签 N 天 · 签到领 +10 学分 [签到]」；已签 → 灰字「今日已签 · 已连签 N 天」 */}
      {petSnap ? (
        <div className="mb-3 flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
          {petSnap.checkedInToday ? (
            <p className="flex-1 text-xs text-wy-muted">
              今日已签 · 已连签 {petSnap.checkinStreak} 天
            </p>
          ) : (
            <>
              <p className="min-w-0 flex-1 text-xs text-wy-muted">
                已连签 {petSnap.checkinStreak} 天 · 签到领{' '}
                <span className="font-semibold text-wy-gold">+{petSnap.checkinReward} 学分</span>
              </p>
              <button
                type="button"
                onClick={() => checkinMutation.mutate()}
                disabled={checkinMutation.isPending}
                className="min-h-8 shrink-0 rounded-lg bg-wy-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-wy-primary-hover disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-wy-muted"
              >
                {checkinMutation.isPending ? '签到中…' : '签到'}
              </button>
            </>
          )}
        </div>
      ) : null}

      {activePractice ? (
        <Panel className="mb-4 border-wy-warning/40 bg-wy-warning/10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">有一次未完成的练习</h2>
            <span className="rounded-lg bg-wy-warning/20 px-2 py-0.5 text-xs font-semibold text-wy-warning">
              进行中
            </span>
          </div>
          <div className="mt-2 space-y-1 text-sm">
            <p className="break-words">范围：{activePractice.scopeText}</p>
            <p className="text-wy-muted">
              开始时间：{formatDateTime(activePractice.startTime)}
            </p>
            <p className="tnum text-wy-muted">
              已答 {activePractice.answeredCount} 道 / 共{' '}
              {activePractice.plannedCount} 道
            </p>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <PrimaryButton
              onClick={handleContinue}
              disabled={abandonMutation.isPending}
            >
              继续这次练习
            </PrimaryButton>
            <PrimaryButton
              tone="secondary"
              disabled={abandonMutation.isPending}
              onClick={() => abandonMutation.mutate()}
            >
              {abandonMutation.isPending ? '正在放弃…' : '放弃这次练习'}
            </PrimaryButton>
          </div>
        </Panel>
      ) : null}

      {lastPractice ? (
        <Link
          to={getLastPracticeTarget(lastPractice)}
          className={`mb-4 flex min-h-[72px] w-full items-center gap-3 rounded-2xl border p-4 text-left transition-colors ${
            activePractice
              ? 'border-white/10 bg-white/5 opacity-85 hover:bg-white/10'
              : 'border-wy-primary-hover/60 bg-wy-primary/30 hover:bg-wy-primary/45'
          }`}
        >
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
              activePractice
                ? 'bg-white/10 text-wy-muted'
                : 'bg-wy-primary/50 text-white'
            }`}
          >
            <Play className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span
              className={`block text-base font-semibold ${
                activePractice ? 'text-wy-muted' : 'text-white'
              }`}
            >
              {getLastPracticeCardTitle(lastPractice)}
            </span>
            <span className="mt-0.5 block text-xs text-wy-muted">
              {formatLastPracticeRelativeTime(lastPractice.savedAt)}
            </span>
            {activePractice ? (
              <span className="mt-1 block text-xs leading-relaxed text-wy-muted">
                开始新练习会先结束上面那次未完成的练习
              </span>
            ) : null}
          </span>
          <ChevronRight className="size-5 shrink-0 text-wy-muted" />
        </Link>
      ) : null}

      <Panel className="mb-4 border-wy-primary-hover/40 bg-wy-primary/20">
        <p className="text-sm font-semibold text-white">
          当前班级：{session.className}
        </p>
        <p className="mt-1 text-xs text-wy-muted">
          班级码 {session.classCode} · 昵称 {session.nickname}
        </p>
      </Panel>

      <div className="space-y-5">
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-wy-muted">
            练
          </h2>
          <div className="space-y-2">
            {practiceEntries.map((item) => (
              <BigEntryCard key={item.title} item={item} />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {practiceCells.map((item) => (
              <SmallEntryCard key={item.title} item={item} />
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-wy-muted">
            查
          </h2>
          <div className="space-y-2">
            {lookupCells.map((item) => (
              <SmallEntryCard key={item.title} item={item} />
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-wy-muted">
            看
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {viewCells.map((item, index) => (
              <SmallEntryCard
                key={item.title}
                item={item}
                wide={viewCells.length % 2 === 1 && index === viewCells.length - 1}
              />
            ))}
          </div>
        </section>
      </div>

      <p className="mt-6 text-center text-xs text-wy-muted">
        刷题记录会进班级排行榜与班级错题本；游戏局的成绩不进榜
      </p>
    </PageShell>
  );
};

export default MenuPage;
