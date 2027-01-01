import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, ShieldAlert } from 'lucide-react';
import { wenyan } from '@client/src/api';
import {
  ADMIN_EXPORT_LABELS,
  ADMIN_EXPORT_TYPES,
  type AdminExportType,
} from '@shared/api.interface';
import { getApiErrorMessage } from '@/lib/api-error';
import { downloadCsvFile } from '@/lib/wenyan';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface AdminExportPanelProps {
  password: string;
}

const singleExportTypes = ADMIN_EXPORT_TYPES.filter(
  (type: AdminExportType): type is Exclude<AdminExportType, 'all'> => type !== 'all',
);

const AdminExportPanel = ({ password }: AdminExportPanelProps) => {
  const queryClient = useQueryClient();
  const [exportId, setExportId] = useState<string | null>(null);
  const [exportSummary, setExportSummary] = useState<{ filename: string; rowCount: number } | null>(
    null,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);

  const singleExportMutation = useMutation({
    mutationFn: (type: Exclude<AdminExportType, 'all'>) =>
      wenyan.adminExportData(password, { type }),
    retry: false,
    onSuccess: (result) => {
      downloadCsvFile(result.filename, result.csv);
      toast.success(`已导出 ${result.rowCount} 行`);
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '导出失败，请重试'));
    },
  });

  const allExportMutation = useMutation({
    mutationFn: () => wenyan.adminExportData(password, { type: 'all' }),
    retry: false,
    onSuccess: (result) => {
      downloadCsvFile(result.filename, result.csv);
      setExportId(result.exportId);
      setExportSummary({ filename: result.filename, rowCount: result.rowCount });
      toast.success(`全部数据已导出（${result.rowCount} 行），现在可以执行清空`);
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '导出全部数据失败，请重试'));
    },
  });

  const clearMutation = useMutation({
    mutationFn: (targetExportId: string) =>
      wenyan.adminClearData(password, { exportId: targetExportId }),
    retry: false,
    onSuccess: (result) => {
      toast.success(
        `已清空：练习 ${result.deletedSessions} 条、作答 ${result.deletedAnswers} 条、错题 ${result.deletedWrongQuestions} 条、标记 ${result.deletedReports} 条`,
      );
      setExportId(null);
      setExportSummary(null);
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error: unknown) => {
      toast.error(getApiErrorMessage(error, '清空失败，请先重新导出全部数据'));
      setConfirmOpen(false);
    },
  });

  const handleSingleExport = (type: Exclude<AdminExportType, 'all'>) => {
    if (singleExportMutation.isPending) return;
    singleExportMutation.mutate(type);
  };

  const handleExportAll = () => {
    if (allExportMutation.isPending) return;
    allExportMutation.mutate();
  };

  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-1 text-base font-semibold">单表导出 CSV</h2>
        <p className="mb-3 text-xs text-wy-muted">
          导出文件为 UTF-8 带 BOM 的 CSV，WPS 和 Excel 打开中文都不乱码
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {singleExportTypes.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => handleSingleExport(type)}
              disabled={singleExportMutation.isPending}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-medium text-white transition-colors hover:border-wy-primary-hover hover:bg-wy-primary/25 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="size-4" />
              {ADMIN_EXPORT_LABELS[type]}
            </button>
          ))}
        </div>
      </section>

      <Panel className="border-wy-danger/35 bg-wy-danger/5">
        <div className="mb-2 flex items-center gap-2">
          <ShieldAlert className="size-5 text-wy-danger" />
          <h2 className="text-base font-semibold text-wy-danger">清空全班作答数据</h2>
        </div>
        <p className="text-sm leading-relaxed text-wy-muted">
          清空会删除全部练习记录、作答明细、个人错题本计数和题目有错标记，操作不可恢复。
          必须先成功导出一次「全部数据」CSV，导出完成后清空按钮才会解锁。
        </p>

        <div className="mt-4 space-y-3">
          <PrimaryButton
            tone="secondary"
            className="min-h-12"
            onClick={handleExportAll}
            disabled={allExportMutation.isPending}
          >
            <Download className="size-4" />
            {allExportMutation.isPending ? '正在导出…' : '第一步：导出全部数据 CSV'}
          </PrimaryButton>

          {exportId && exportSummary ? (
            <p className="rounded-lg border border-wy-success/35 bg-wy-success/10 px-3 py-2 text-xs leading-relaxed text-wy-success">
              已成功导出：{exportSummary.filename}（{exportSummary.rowCount} 行），可以继续清空。
            </p>
          ) : (
            <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-wy-muted">
              尚未成功导出全部数据，清空按钮处于锁定状态。
            </p>
          )}

          <PrimaryButton
            tone="danger"
            className="min-h-12"
            disabled={!exportId || clearMutation.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            {exportId ? '第二步：清空全班作答数据' : '清空全班作答数据（需先导出）'}
          </PrimaryButton>
        </div>
      </Panel>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] border-white/15 bg-wy-card text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>确认清空全班作答数据？</DialogTitle>
            <DialogDescription className="text-wy-muted">
              将清空全部练习记录、作答明细、错题本计数和题目标记。用户账号会保留，但作答统计归零；操作不可恢复。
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
              disabled={clearMutation.isPending || !exportId}
              onClick={() => {
                if (exportId) clearMutation.mutate(exportId);
              }}
            >
              {clearMutation.isPending ? '正在清空…' : '确认清空'}
            </PrimaryButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminExportPanel;
