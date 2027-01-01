import { Link } from 'react-router-dom';
import { WORD_GROUPS } from '@shared/api.interface';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';

const WordSelectPage = () => {
  return (
    <PageShell title="选择实词" subtitle="点击某个实词，进入题量选择" backTo="/select">
      <div className="space-y-4">
        {WORD_GROUPS.map((group) => (
          <Panel key={group.groupNo} className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {group.name} {group.wordRange}
              </h2>
              <span className="text-xs text-wy-muted">
                {group.words.length} 字
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {group.words.map((word) => (
                <Link
                  key={word}
                  to={`/amount?mode=word&word=${encodeURIComponent(word)}`}
                  className="flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-base font-medium text-white transition-colors hover:border-wy-primary-hover hover:bg-wy-primary/35"
                >
                  {word}
                </Link>
              ))}
            </div>
          </Panel>
        ))}
      </div>
    </PageShell>
  );
};

export default WordSelectPage;
