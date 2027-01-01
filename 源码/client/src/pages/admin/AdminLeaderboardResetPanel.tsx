import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { RotateCcw, Trophy, Undo2 } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { AdminLeaderboardResetStatus } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatDateTime } from '@/lib/wenyan';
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

interface AdminLeaderboardResetPanelProps {
  password: string;
}

const AdminLeaderboardResetPanel = ({
  password,
}: AdminLeaderboardResetPanelProps) => {
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const statusQuery = useQuery({
    queryKey: ['admin', 'leaderboardReset', password],
    queryFn: () => wenyan.adminFetchLeaderboardReset(password),
    enabled: !!password,
  });

  const refreshAfterChange = (data: AdminLeaderboardResetStatus) => {
    queryClient.setQueryData(['admin', 'leaderboardReset', password], data);
    void queryClient.invalidateQueries({
      queryKey: ['admin', 'leaderboardReset', password],
    });
    void queryClient.invalidateQueries({ queryKey: ['wenyan', 'leaderboard'] });
  };

  const resetMutation = useMutation({
    mutationFn: () => wenyan.adminResetLeaderboard(password),
    retry: false,
    onSuccess: (data) => {
      refreshAfterChange(data);
      setConfirmOpen(false);
      toast.success('排行榜已重置');
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '重置排行榜失败，请重试'));
    },
  });

  const undoMutation = useMutation({
    mutationFn: () => wenyan.adminUndoLeaderboardReset(password),
    retry: false,
    onSuccess: (data) => {
      refreshAfterChange(data);
      toast.success('已撤销上次重置');
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '撤销重置失败，请重试'));
    },
  });

  return (
    <Panel className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-semibold">排行榜管理</p>
          <p className="mt-1 text-xs leading-relaxed text-wy-muted">
            重置只影响排行榜展示，不会删除任何作答记录；个人统计、错题本、班级错题本、管理端概览与 CSV 导出仍按全量数据统计。
          </p>
        </div>
        <Trophy className="mt-0.5 size-5 shrink-0 text-wy-warning" />
      </div>

      {statusQuery.isLoading ? (
        <div className="mt-3">
          <LoadingSkeleton />
        </div>
      ) : null}

      {statusQuery.isError ? (
        <div className="mt-3">
          <ErrorState
            message={getApiErrorMessage(
              statusQuery.error,
              '排行榜重置状态加载失败',
            )}
            onRetry={() => statusQuery.refetch()}
          />
        </div>
      ) : null}

      {statusQuery.data ? (
        <>
          <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs text-wy-muted">当前赛季起始时间</p>
            <p className="mt-1 text-sm font-semibold">
              {statusQuery.data.currentResetAt
                ? formatDateTime(statusQuery.data.currentResetAt)
                : '从未重置'}
            </p>
            <p className="mt-1 text-xs text-wy-muted">
              已重置 {statusQuery.data.resetCount} 次
            </p>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <PrimaryButton
              type="button"
              tone="danger"
              onClick={() => setConfirmOpen(true)}
              disabled={resetMutation.isPending}
            >
              <RotateCcw className="size-4" />
              重置排行榜
            </PrimaryButton>
            <PrimaryButton
              type="button"
              tone="secondary"
              disabled={!statusQuery.data.canUndo || undoMutation.isPending}
              onClick={() => {
                if (!undoMutation.isPending) undoMutation.mutate();
              }}
            >
              <Undo2 className="size-4" />
              {undoMutation.isPending ? '正在撤销…' : '撤销上次重置'}
            </PrimaryButton>
          </div>
        </>
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] border-white/15 bg-wy-card text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>确认重置排行榜？</DialogTitle>
            <DialogDescription className="text-wy-muted">
              重置后排行榜只统计此刻之后的作答。只影响排行榜展示，不会删除任何作答记录；个人统计、错题本、班级错题本、管理端概览与 CSV 导出仍按全量数据统计。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <PrimaryButton
              tone="secondary"
              className="sm:w-auto"
              onClick={() => setConfirmOpen(false)}
            >
              取消
            </PrimaryButton>
            <PrimaryButton
              tone="danger"
              className="sm:w-auto"
              disabled={resetMutation.isPending}
              onClick={() => {
                if (!resetMutation.isPending) resetMutation.mutate();
              }}
            >
              {resetMutation.isPending ? '正在重置…' : '确认重置'}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
};

export default AdminLeaderboardResetPanel;
