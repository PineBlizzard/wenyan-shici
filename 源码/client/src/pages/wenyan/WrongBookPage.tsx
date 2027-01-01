import { useSearchParams } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { useStudentSession } from '@/hooks/use-student-session';
import PageShell from '@/components/wenyan/PageShell';
import WrongQuestionsPanel from '@/components/wenyan/WrongQuestionsPanel';
import ClassWrongPanel from '@/components/wenyan/ClassWrongPanel';

type WrongBookTab = 'personal' | 'class';

const TABS: { key: WrongBookTab; label: string }[] = [
  { key: 'personal', label: '个人' },
  { key: 'class', label: '班级' },
];

const isTab = (value: string | null): value is WrongBookTab =>
  value === 'personal' || value === 'class';

/**
 * 错题本（决策 118）。
 *
 * 个人 / 班级两个 tab 合成一个入口，tab 写进 URL（`?tab=class`）：刷新、分享、
 * 从浏览器历史退回来都还落在同一个 tab。两个面板各自沿用原 `queryKey`，
 * 来回切走缓存不重拉（R16）。
 *
 * 旧路由 `/wrong-questions`、`/class-wrong` 仍在 `app.tsx` 里重定向到这儿（决策 118）。
 */
const WrongBookPage = () => {
  const session = useStudentSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: WrongBookTab = isTab(tabParam) ? tabParam : 'personal';

  if (!session) {
    return <Navigate to="/" replace />;
  }

  const handleTab = (next: WrongBookTab) => {
    if (next === tab) return;
    // replace：切 tab 不往浏览器历史里堆垃圾，返回键仍是「回上一页」
    setSearchParams(next === 'personal' ? {} : { tab: next }, { replace: true });
  };

  return (
    <PageShell title="错题本" subtitle="看错题，再练错题" backTo="/menu">
      <div
        role="tablist"
        aria-label="错题本范围"
        className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1"
      >
        {TABS.map((item) => {
          const active = item.key === tab;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTab(item.key)}
              className={`min-h-11 rounded-lg text-sm font-semibold transition-colors ${
                active
                  ? 'bg-wy-primary/50 text-white'
                  : 'text-wy-muted hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'personal' ? <WrongQuestionsPanel /> : <ClassWrongPanel />}
    </PageShell>
  );
};

export default WrongBookPage;
