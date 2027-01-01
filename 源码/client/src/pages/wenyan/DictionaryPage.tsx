import { useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ScrollText, Search } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type {
  DictionaryWordGroup,
  DictionaryWordSummary,
  WorkListItem,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { backState } from '@/lib/back-target';
import { STALE_TIME } from '@/lib/query-options';
import { scrollOnFocus } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import { Input } from '@/components/ui/input';

type Tab = 'words' | 'works';

const DictionaryPage = () => {
  const session = useStudentSession();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [keyword, setKeyword] = useState('');

  // tab 存 URL：从篇目页返回时能落回「按篇目」，刷新也不丢
  const tab: Tab = searchParams.get('tab') === 'works' ? 'works' : 'words';
  const switchTab = (next: Tab) => {
    setKeyword('');
    setSearchParams(next === 'works' ? { tab: 'works' } : {}, { replace: true });
  };

  const wordsQuery = useQuery({
    queryKey: ['wenyan', 'dictionaryWords'],
    queryFn: () => wenyan.fetchDictionaryWords(),
    enabled: !!session && tab === 'words',
    staleTime: STALE_TIME.dictionaryWords,
  });

  const worksQuery = useQuery({
    queryKey: ['wenyan', 'works'],
    queryFn: () => wenyan.fetchWorks(),
    enabled: !!session && tab === 'works',
    staleTime: STALE_TIME.workList,
  });

  const trimmed = keyword.trim();
  const filteredGroups: DictionaryWordGroup[] = useMemo(() => {
    if (!wordsQuery.data) return [];
    if (!trimmed) return wordsQuery.data.groups;
    return wordsQuery.data.groups
      .map((group: DictionaryWordGroup) => ({
        ...group,
        words: group.words.filter((item: DictionaryWordSummary) =>
          item.word.includes(trimmed),
        ),
      }))
      .filter((group: DictionaryWordGroup) => group.words.length > 0);
  }, [wordsQuery.data, trimmed]);

  const matchedCount: number = useMemo(
    () =>
      filteredGroups.reduce(
        (sum: number, group: DictionaryWordGroup) => sum + group.words.length,
        0,
      ),
    [filteredGroups],
  );

  // 篇目：按 标题 / 作者 / 朝代 搜，标题优先（合并项的主名也在 displayTitle 里）
  const filteredWorks: WorkListItem[] = useMemo(() => {
    const items = worksQuery.data?.items ?? [];
    if (!trimmed) return items;
    return items.filter(
      (item) =>
        item.displayTitle.includes(trimmed) ||
        (item.author ?? '').includes(trimmed) ||
        (item.dynasty ?? '').includes(trimmed) ||
        (item.mergedInto ?? '').includes(trimmed),
    );
  }, [worksQuery.data, trimmed]);

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const handleKeywordChange = (value: string) => {
    setKeyword(value.slice(0, 16));
  };

  const tabButtonClass = (value: Tab) =>
    `min-h-10 flex-1 rounded-xl text-sm font-semibold transition-colors ${
      tab === value ? 'bg-wy-primary text-white' : 'text-wy-muted hover:text-white'
    }`;

  return (
    <PageShell
      title="实词词典"
      subtitle={tab === 'words' ? '按义项查例句，课后随时背诵' : '按篇目读原文，答题遇到的句子能直接定位'}
      backTo="/menu"
    >
      <div className="mb-3 flex gap-1 rounded-2xl bg-white/6 p-1">
        <button type="button" onClick={() => switchTab('words')} className={tabButtonClass('words')}>
          按实词
        </button>
        <button type="button" onClick={() => switchTab('works')} className={tabButtonClass('works')}>
          按篇目
        </button>
      </div>

      <div className="mb-4">
        <label htmlFor="dictionarySearch" className="sr-only">
          {tab === 'words' ? '搜索实词' : '搜索篇目'}
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-wy-muted" />
          <Input
            id="dictionarySearch"
            value={keyword}
            onChange={(event) => handleKeywordChange(event.target.value)}
            onFocus={scrollOnFocus}
            placeholder={tab === 'words' ? '输入实词，如「爱」' : '输入篇目或作者，如「鸿门宴」'}
            autoComplete="off"
            className="wy-input w-full pl-9"
          />
        </div>
      </div>

      {tab === 'words' ? (
        <>
          {wordsQuery.isLoading ? <LoadingSkeleton /> : null}

          {wordsQuery.isError ? (
            <ErrorState
              message={getApiErrorMessage(wordsQuery.error, '实词词典加载失败，请重试')}
              onRetry={() => wordsQuery.refetch()}
            />
          ) : null}

          {wordsQuery.data && trimmed && matchedCount === 0 ? (
            <Panel className="py-8 text-center">
              <p className="text-base font-semibold text-white">该字不在本题库 120 实词内</p>
              <p className="mt-2 text-sm leading-relaxed text-wy-muted">
                请检查输入是否正确，或清空搜索查看全部实词。
              </p>
            </Panel>
          ) : null}

          {wordsQuery.data && (!trimmed || matchedCount > 0) ? (
            <>
              <Panel className="mb-4 border-white/5 bg-white/3 p-3">
                <p className="text-xs leading-relaxed text-wy-muted">
                  {trimmed
                    ? `找到 ${matchedCount} 个实词`
                    : `共 ${wordsQuery.data.totalWords} 个实词 · ${wordsQuery.data.totalQuestions} 道例题。点任意实词查看义项与例句。`}
                </p>
              </Panel>

              <div className="space-y-4">
                {filteredGroups.map((group: DictionaryWordGroup) => (
                  <Panel key={group.groupNo}>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h2 className="min-w-0 truncate text-base font-semibold">
                        {group.name} {group.wordRange}
                      </h2>
                      <span className="shrink-0 text-xs text-wy-muted">
                        {group.words.length} 字 · {group.questionCount} 题
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {group.words.map((item: DictionaryWordSummary) => (
                        <Link
                          key={item.word}
                          to={`/dictionary/${encodeURIComponent(item.word)}`}
                          state={backState(location)}
                          className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 px-1 py-2 text-center transition-colors hover:border-wy-primary-hover hover:bg-wy-primary/35"
                        >
                          <span className="text-lg font-semibold leading-none">
                            {item.word}
                          </span>
                          <span className="text-[11px] leading-tight text-wy-muted">
                            {item.senseCount} 义项
                          </span>
                          <span className="text-[11px] leading-tight text-wy-muted">
                            {item.questionCount} 题
                          </span>
                        </Link>
                      ))}
                    </div>
                  </Panel>
                ))}
              </div>
            </>
          ) : null}
        </>
      ) : (
        <>
          {worksQuery.isLoading ? <LoadingSkeleton /> : null}

          {worksQuery.isError ? (
            <ErrorState
              message={getApiErrorMessage(worksQuery.error, '篇目列表加载失败，请重试')}
              onRetry={() => worksQuery.refetch()}
            />
          ) : null}

          {worksQuery.data && trimmed && filteredWorks.length === 0 ? (
            <Panel className="py-8 text-center">
              <p className="text-base font-semibold text-white">没找到这篇</p>
              <p className="mt-2 text-sm leading-relaxed text-wy-muted">
                试试只输篇名里的两个字，或清空搜索看全部篇目。
              </p>
            </Panel>
          ) : null}

          {worksQuery.data && (!trimmed || filteredWorks.length > 0) ? (
            <>
              <Panel className="mb-4 border-white/5 bg-white/3 p-3">
                <p className="text-xs leading-relaxed text-wy-muted">
                  {trimmed
                    ? `找到 ${filteredWorks.length} 篇`
                    : `共 ${worksQuery.data.total} 篇（题库原 ${worksQuery.data.rawTotal} 篇，同名异体已合并）。点任意一篇读原文与译文。`}
                </p>
              </Panel>

              <div className="space-y-2">
                {filteredWorks.map((item: WorkListItem) => (
                  <Link
                    key={item.id}
                    to={`/works/${item.id}`}
                    state={backState(location)}
                    className="flex min-h-[64px] items-center gap-3 rounded-2xl border border-white/10 bg-wy-card px-3 py-2.5 transition-colors hover:border-wy-primary-hover hover:bg-wy-primary/25"
                  >
                    <ScrollText className="size-4 shrink-0 text-wy-muted" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">
                        {item.displayTitle}
                        {item.isExcerpt ? (
                          <span className="ml-1 text-[11px] font-normal text-wy-muted">
                            选段
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-wy-muted">
                        {[item.dynasty, item.author].filter(Boolean).join(' · ') || '佚名'}
                        {' · '}
                        {item.charCount} 字 · {item.questionCount} 题
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          ) : null}
        </>
      )}
    </PageShell>
  );
};

export default DictionaryPage;
