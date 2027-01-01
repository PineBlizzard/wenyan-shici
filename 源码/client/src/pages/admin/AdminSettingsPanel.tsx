import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { wenyan } from '@client/src/api';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  CLASS_CODE_MAX_LENGTH,
  normalizeTextInput,
  stripInvisibleChars,
  truncateGraphemes,
} from '@shared/text';
import { scrollOnFocus } from '@/lib/wenyan';
import Panel from '@/components/wenyan/Panel';
import LoadingSkeleton from '@/components/wenyan/LoadingSkeleton';
import ErrorState from '@/components/wenyan/ErrorState';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import { Input } from '@/components/ui/input';
import AdminLeaderboardResetPanel from './AdminLeaderboardResetPanel';

interface AdminSettingsPanelProps {
  password: string;
  onPasswordChanged: (newPassword: string) => void;
}

interface SettingsFormProps {
  password: string;
  initialClassCode: string;
  onPasswordChanged: (newPassword: string) => void;
}

const SettingsForm = ({
  password,
  initialClassCode,
  onPasswordChanged,
}: SettingsFormProps) => {
  const queryClient = useQueryClient();
  const [classCode, setClassCode] = useState(initialClassCode);
  const [newPassword, setNewPassword] = useState('');
  const [formError, setFormError] = useState('');

  const updateMutation = useMutation({
    mutationFn: (body: { classCode?: string; adminPassword?: string }) =>
      wenyan.adminUpdateClass(password, body),
    retry: false,
    onSuccess: (_result, variables) => {
      toast.success('班级设置已保存');
      if (variables.adminPassword) {
        sessionStorage.setItem('wenyan_admin_password', variables.adminPassword);
        onPasswordChanged(variables.adminPassword);
        setNewPassword('');
      }
      setFormError('');
      void queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (error: unknown) => {
      setFormError(getApiErrorMessage(error, '保存班级设置失败'));
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextCode = normalizeTextInput(classCode);
    const nextPassword = newPassword.trim();
    if (!nextCode) {
      setFormError('班级码不能为空');
      return;
    }
    if (nextPassword && nextPassword.length < 4) {
      setFormError('管理口令至少 4 位');
      return;
    }
    if (nextCode === initialClassCode && !nextPassword) {
      setFormError('没有需要修改的内容');
      return;
    }
    const body: { classCode?: string; adminPassword?: string } = {};
    if (nextCode !== initialClassCode) body.classCode = nextCode;
    if (nextPassword) body.adminPassword = nextPassword;
    setFormError('');
    updateMutation.mutate(body);
  };

  return (
    <Panel>
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="adminClassCode" className="mb-2 block text-sm text-wy-muted">
            班级码
          </label>
          <Input
            id="adminClassCode"
            value={classCode}
            onChange={(event) =>
              setClassCode(
                truncateGraphemes(
                  stripInvisibleChars(event.target.value),
                  CLASS_CODE_MAX_LENGTH,
                ),
              )
            }
            onFocus={scrollOnFocus}
            autoComplete="off"
            className="wy-input w-full"
          />
          <p className="mt-1 text-xs text-wy-muted">
            修改后新同学需使用新班级码进入，已进入的同学记录不受影响
          </p>
        </div>

        <div>
          <label htmlFor="adminNewPassword" className="mb-2 block text-sm text-wy-muted">
            新管理口令（留空表示不修改）
          </label>
          <Input
            id="adminNewPassword"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            onFocus={scrollOnFocus}
            autoComplete="new-password"
            placeholder="至少 4 位"
            maxLength={64}
            className="wy-input w-full"
          />
        </div>

        {formError ? (
          <p className="rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-3 py-2 text-sm text-wy-danger">
            {formError}
          </p>
        ) : null}

        <PrimaryButton type="submit" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? '保存中…' : '保存班级设置'}
        </PrimaryButton>
      </form>
    </Panel>
  );
};

const AdminSettingsPanel = ({
  password,
  onPasswordChanged,
}: AdminSettingsPanelProps) => {
  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview', password],
    queryFn: () => wenyan.adminFetchOverview(password),
    enabled: !!password,
  });

  if (overviewQuery.isLoading) return <LoadingSkeleton />;
  if (overviewQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(overviewQuery.error, '班级信息加载失败')}
        onRetry={() => overviewQuery.refetch()}
      />
    );
  }

  const data = overviewQuery.data;
  if (!data) return null;

  return (
    <div className="space-y-3">
      <Panel className="p-4">
        <p className="text-sm text-wy-muted">当前班级</p>
        <p className="mt-1 text-base font-semibold">{data.className}</p>
        <p className="mt-1 text-xs text-wy-muted">班级码：{data.classCode}</p>
      </Panel>
      <SettingsForm
        key={data.classCode}
        password={password}
        initialClassCode={data.classCode}
        onPasswordChanged={onPasswordChanged}
      />
      <AdminLeaderboardResetPanel password={password} />
    </div>
  );
};

export default AdminSettingsPanel;
