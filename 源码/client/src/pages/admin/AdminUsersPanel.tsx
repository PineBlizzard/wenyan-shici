import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { wenyan } from '@client/src/api';
import type { AdminUserItem } from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { formatAccuracy, formatDateTime } from '@/lib/wenyan';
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

interface AdminUsersPanelProps {
  password: string;
  onViewSessions: (student: { id: string; nickname: string }) => void;
}

const AdminUsersPanel = ({ password, onViewSessions }: AdminUsersPanelProps) => {
  const queryClient = useQueryClient();
  const [deleteTarget, setDeleteTarget] = useState<AdminUserItem | null>(null);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', password],
    queryFn: () => wenyan.adminFetchUsers(password),
    enabled: !!password,
  });

  const deleteMutation = useMutation({
    mutationFn: (studentId: string) => wenyan.adminDeleteUser(password, studentId),
    retry: false,
    onSuccess: () => {
      toast.success('用户及其作答数据已删除');
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '删除用户失败'));
    },
  });

  if (usersQuery.isLoading) return <LoadingSkeleton />;
  if (usersQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(usersQuery.error, '用户列表加载失败')}
        onRetry={() => usersQuery.refetch()}
      />
    );
  }

  const users = usersQuery.data ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-wy-muted">共 {users.length} 位同学</p>
      </div>

      {users.length === 0 ? (
        <Panel className="py-8 text-center text-sm text-wy-muted">
          还没有同学进入班级
        </Panel>
      ) : (
        users.map((user: AdminUserItem) => (
          <Panel key={user.id} className="p-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold">{user.nickname}</p>
                <p className="mt-1 text-xs text-wy-muted">
                  首次进入：{formatDateTime(user.firstSeenAt)}
                </p>
                <p className="mt-0.5 text-xs text-wy-muted">
                  最后活跃：{formatDateTime(user.lastActiveAt)}
                </p>
                <p className="tnum mt-1 text-xs text-wy-muted">
                  累计作答 {user.totalAnswered} 道 · 答对 {user.correctCount} 道 · 正确率{' '}
                  {formatAccuracy(user.accuracy)}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => onViewSessions({ id: user.id, nickname: user.nickname })}
                  className="min-h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  查看练习
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(user)}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl border border-wy-danger/40 bg-wy-danger/10 px-4 text-sm font-medium text-wy-danger transition-colors hover:bg-wy-danger/20"
                >
                  <Trash2 className="size-4" />
                  删除
                </button>
              </div>
            </div>
          </Panel>
        ))
      )}

      <Dialog open={!!deleteTarget} onOpenChange={(open) => (!open ? setDeleteTarget(null) : null)}>
        <DialogContent className="max-w-[calc(100%-2rem)] border-white/15 bg-wy-card text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>删除用户</DialogTitle>
            <DialogDescription className="text-wy-muted">
              将删除「{deleteTarget?.nickname}」的全部练习记录、作答明细、错题本和标记，操作不可恢复。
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

export default AdminUsersPanel;
