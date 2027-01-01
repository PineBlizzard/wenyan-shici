import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Trash2, X } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  getSessionModeLabel,
  type AdminSessionItem,
  type AnswerRecordItem,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  formatAccuracy,
  formatDateTime,
  formatDuration,
} from '@/lib/wenyan';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface AdminSessionsPanelProps {
  password: string;
  filterStudent: { id: string; nickname: string } | null;
  onClearFilter: () => void;
}

const AdminSessionsPanel = ({
  password,
  filterStudent,
  onClearFilter,
}: AdminSessionsPanelProps) => {
  const queryClient = useQueryClient();
  const [detailSession, setDetailSession] = useState<AdminSessionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminSessionItem | null>(null);

  const sessionsQuery = useQuery({
    queryKey: ['admin', 'sessions', password, filterStudent?.id ?? 'all'],
    queryFn: () => wenyan.adminFetchSessions(password, filterStudent?.id),
    enabled: !!password,
  });

  const detailQuery = useQuery({
    queryKey: ['admin', 'sessionDetail', password, detailSession?.id],
    queryFn: () =>
      wenyan.adminFetchSessionDetail(password, detailSession?.id ?? ''),
    enabled: !!password && !!detailSession,
  });

  const deleteMutation = useMutation({
    mutationFn: (sessionId: string) => wenyan.adminDeleteSession(password, sessionId),
    retry: false,
    onSuccess: () => {
      toast.success('练习记录已删除');
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '删除练习记录失败'));
    },
  });

  if (sessionsQuery.isLoading) return <LoadingSkeleton />;
  if (sessionsQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(sessionsQuery.error, '练习记录加载失败')}
        onRetry={() => sessionsQuery.refetch()}
      />
    );
  }

  const sessions = sessionsQuery.data ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-wy-muted">共 {sessions.length} 条练习记录</p>
        {filterStudent ? (
          <button
            type="button"
            onClick={onClearFilter}
            className="min-h-11 rounded-xl border border-wy-primary-hover/60 bg-wy-primary/30 px-3 text-xs text-white transition-colors hover:bg-wy-primary/50"
          >
            只看：{filterStudent.nickname} · 点击清除筛选
          </button>
        ) : null}
      </div>

      {sessions.length === 0 ? (
        <Panel className="py-8 text-center text-sm text-wy-muted">
          暂无练习记录
        </Panel>
      ) : (
        sessions.map((item: AdminSessionItem) => {
          const inProgress = !item.endTime;
          const unfinished = !inProgress && item.totalAnswered === 0;
          return (
          <Panel
            key={item.id}
            className={`p-4 ${
              inProgress
                ? 'border-wy-info/40 bg-wy-card'
                : unfinished
                  ? 'border-white/5 bg-wy-card/60 opacity-75'
                  : ''
            }`}
          >
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{item.nickname}</span>
                  <span className="rounded-lg bg-wy-primary/40 px-2 py-0.5 text-xs">
                    {getSessionModeLabel(item.mode)}
                  </span>
                  {inProgress ? (
                    <span className="rounded-lg border border-wy-info/40 bg-wy-info/15 px-2 py-0.5 text-xs font-semibold text-wy-info">
                      进行中
                    </span>
                  ) : unfinished ? (
                    <span className="rounded-lg border border-wy-warning/40 bg-wy-warning/15 px-2 py-0.5 text-xs font-semibold text-wy-warning">
                      未完成
                    </span>
                  ) : (
                    <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-xs font-semibold text-wy-muted">
                      已结束
                    </span>
                  )}
                  <span className="text-sm">{item.scopeText}</span>
                </div>
                <p className="tnum mt-1 text-xs text-wy-muted">
                  {formatDateTime(item.startTime)} · 耗时 {formatDuration(item.durationSeconds)}
                </p>
                <p className="tnum mt-0.5 text-xs text-wy-muted">
                  答对 {item.correctCount} / {item.totalAnswered} · 正确率 {formatAccuracy(item.accuracy)}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => setDetailSession(item)}
                  className="min-h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  查看逐题明细
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl border border-wy-danger/40 bg-wy-danger/10 px-4 text-sm font-medium text-wy-danger transition-colors hover:bg-wy-danger/20"
                >
                  <Trash2 className="size-4" />
                  删除
                </button>
              </div>
            </div>
          </Panel>
          );
        })
      )}

      <Dialog
        open={!!detailSession}
        onOpenChange={(open) => (!open ? setDetailSession(null) : null)}
      >
        <DialogContent className="max-h-[85dvh] max-w-[calc(100%-2rem)] overflow-y-auto border-white/15 bg-wy-card text-white sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {detailSession?.nickname} · {detailSession?.scopeText}
            </DialogTitle>
            <DialogDescription className="text-wy-muted">
              {detailSession ? formatDateTime(detailSession.startTime) : ''} · 答对{' '}
              {detailSession?.correctCount} / {detailSession?.totalAnswered}
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading ? <LoadingSkeleton /> : null}
          {detailQuery.isError ? (
            <ErrorState
              message={getApiErrorMessage(detailQuery.error, '明细加载失败')}
              onRetry={() => detailQuery.refetch()}
            />
          ) : null}
          {detailQuery.data ? (
            <div className="space-y-3">
              {detailQuery.data.answers.map((answer: AnswerRecordItem, index: number) => (
                <div
                  key={answer.questionId}
                  className="rounded-xl border border-white/10 bg-white/5 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium">
                      {index + 1}. [{answer.word}] {answer.stem}
                    </p>
                    <span
                      className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                        answer.isCorrect
                          ? 'bg-wy-success/20 text-wy-success'
                          : 'bg-wy-danger/20 text-wy-danger'
                      }`}
                    >
                      {answer.isCorrect ? (
                        <Check className="size-3.5" />
                      ) : (
                        <X className="size-3.5" />
                      )}
                      {answer.isCorrect ? '正确' : '错误'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-wy-muted">
                    选择：<span className="text-white">{answer.selectedOption}</span>
                  </p>
                  {!answer.isCorrect ? (
                    <p className="mt-1 text-xs text-wy-muted">
                      正确答案：<span className="text-wy-success">{answer.correctAnswer}</span>
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-wy-muted">解析：{answer.explain}</p>
                </div>
              ))}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => (!open ? setDeleteTarget(null) : null)}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] border-white/15 bg-wy-card text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>删除练习记录</DialogTitle>
            <DialogDescription className="text-wy-muted">
              将删除「{deleteTarget?.nickname}」这次练习的逐题明细，并重新计算其错题本计数。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <PrimaryButton
              tone="secondary"
              className="sm:w-auto"
              onClick={() => setDeleteTarget(null)}
            >
              取消
            </PrimaryButton>
            <PrimaryButton
              tone="danger"
              className="sm:w-auto"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
              }}
            >
              {deleteMutation.isPending ? '删除中…' : '确认删除'}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminSessionsPanel;
