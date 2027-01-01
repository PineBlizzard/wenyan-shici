import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  BarChart3,
  ClipboardList,
  Download,
  Flag,
  Lock,
  Megaphone,
  Pencil,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { wenyan } from '@client/src/api';
import { getApiErrorMessage } from '@/lib/api-error';
import { scrollOnFocus } from '@/lib/wenyan';
import PageShell from '@/components/wenyan/PageShell';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import { Input } from '@/components/ui/input';
import AdminOverviewPanel from './AdminOverviewPanel';
import AdminUsersPanel from './AdminUsersPanel';
import AdminSessionsPanel from './AdminSessionsPanel';
import AdminStatsPanel from './AdminStatsPanel';
import AdminQuestionsPanel from './AdminQuestionsPanel';
import AdminExportPanel from './AdminExportPanel';
import AdminSettingsPanel from './AdminSettingsPanel';
import AdminHealthPanel from './AdminHealthPanel';
import AdminAnnouncementsPanel from './AdminAnnouncementsPanel';

const ADMIN_PASSWORD_KEY = 'wenyan_admin_password';

type AdminTabKey =
  | 'overview'
  | 'users'
  | 'sessions'
  | 'stats'
  | 'questions'
  | 'announcements'
  | 'health'
  | 'export'
  | 'settings';

const adminTabs: { key: AdminTabKey; label: string; icon: typeof Users }[] = [
  { key: 'overview', label: '概览', icon: BarChart3 },
  { key: 'users', label: '用户', icon: Users },
  { key: 'sessions', label: '练习记录', icon: ClipboardList },
  { key: 'stats', label: '错误排行与标记', icon: Flag },
  { key: 'questions', label: '题库编辑', icon: Pencil },
  { key: 'announcements', label: '公告', icon: Megaphone },
  { key: 'health', label: '数据自检', icon: ShieldCheck },
  { key: 'export', label: '导出与清空', icon: Download },
  { key: 'settings', label: '班级设置', icon: Settings },
];

const AdminPage = () => {
  const storedPassword = sessionStorage.getItem(ADMIN_PASSWORD_KEY) ?? '';
  const [password, setPassword] = useState(storedPassword);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTabKey>('overview');
  const [filterStudent, setFilterStudent] = useState<{
    id: string;
    nickname: string;
  } | null>(null);

  const loginMutation = useMutation({
    mutationFn: (pwd: string) => wenyan.adminLogin(pwd),
    retry: false,
    onSuccess: (_result, pwd) => {
      sessionStorage.setItem(ADMIN_PASSWORD_KEY, pwd);
      setPassword(pwd);
      setPasswordInput('');
      setLoginError('');
      setActiveTab('overview');
    },
    onError: (error: unknown) => {
      setLoginError(getApiErrorMessage(error, '管理口令错误，请重试'));
    },
  });

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const pwd = passwordInput.trim();
    if (!pwd) {
      setLoginError('请输入管理口令');
      return;
    }
    setLoginError('');
    loginMutation.mutate(pwd);
  };

  const handleLogout = () => {
    sessionStorage.removeItem(ADMIN_PASSWORD_KEY);
    setPassword('');
    setPasswordInput('');
    setFilterStudent(null);
  };

  const handleViewSessions = (student: { id: string; nickname: string }) => {
    setFilterStudent(student);
    setActiveTab('sessions');
  };

  const handlePasswordChanged = (newPassword: string) => {
    setPassword(newPassword);
  };

  if (!password) {
    return (
      <div className="wy-min-screen flex w-full flex-col bg-wy-bg text-white">
        <div className="wy-page-bottom mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center px-4 pt-10">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-wy-card">
              <Lock className="size-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">管理后台</h1>
            <p className="mt-2 text-sm text-wy-muted">请输入管理口令</p>
          </div>

          <Panel className="p-5">
            <form className="space-y-4" onSubmit={handleLogin}>
              <div>
                <label htmlFor="adminPassword" className="mb-2 block text-sm text-wy-muted">
                  管理口令
                </label>
                <Input
                  id="adminPassword"
                  value={passwordInput}
                  onChange={(event) => setPasswordInput(event.target.value)}
                  onFocus={scrollOnFocus}
                  type="password"
                  autoComplete="off"
                  placeholder="请输入管理口令"
                  className="wy-input w-full"
                />
              </div>
              {loginError ? (
                <p className="rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-3 py-2 text-sm text-wy-danger">
                  {loginError}
                </p>
              ) : null}
              <PrimaryButton
                type="submit"
                className="min-h-12"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? '正在验证…' : '进入管理后台'}
              </PrimaryButton>
            </form>
          </Panel>
        </div>
      </div>
    );
  }

  return (
    <PageShell
      wide
      title="管理后台"
      subtitle="班级数据管理"
      right={
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-11 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-wy-muted transition-colors hover:bg-white/10 hover:text-white"
        >
          退出管理
        </button>
      }
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {adminTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium transition-colors ${
                active
                  ? 'border-wy-primary-hover bg-wy-primary text-white'
                  : 'border-white/10 bg-white/5 text-wy-muted hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="size-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' ? <AdminOverviewPanel password={password} /> : null}

      {activeTab === 'users' ? (
        <AdminUsersPanel password={password} onViewSessions={handleViewSessions} />
      ) : null}

      {activeTab === 'sessions' ? (
        <AdminSessionsPanel
          password={password}
          filterStudent={filterStudent}
          onClearFilter={() => setFilterStudent(null)}
        />
      ) : null}

      {activeTab === 'stats' ? <AdminStatsPanel password={password} /> : null}

      {activeTab === 'questions' ? <AdminQuestionsPanel password={password} /> : null}

      {activeTab === 'announcements' ? <AdminAnnouncementsPanel password={password} /> : null}

      {activeTab === 'health' ? <AdminHealthPanel password={password} /> : null}

      {activeTab === 'export' ? <AdminExportPanel password={password} /> : null}

      {activeTab === 'settings' ? (
        <AdminSettingsPanel
          password={password}
          onPasswordChanged={handlePasswordChanged}
        />
      ) : null}
    </PageShell>
  );
};

export default AdminPage;
