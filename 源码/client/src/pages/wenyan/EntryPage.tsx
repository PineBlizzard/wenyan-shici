import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { wenyan } from '@client/src/api';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  CLASS_CODE_MAX_LENGTH,
  NICKNAME_MAX_LENGTH,
  stripInvisibleChars,
  truncateGraphemes,
  validateClassCode,
  validateNickname,
} from '@shared/text';
import { saveStudentSession, scrollOnFocus } from '@/lib/wenyan';
import { useStudentSession } from '@/hooks/use-student-session';
import Panel from '@/components/wenyan/Panel';
import PrimaryButton from '@/components/wenyan/PrimaryButton';
import { Input } from '@/components/ui/input';

const EntryPage = () => {
  const existing = useStudentSession();
  const navigate = useNavigate();
  const [classCode, setClassCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [classCodeError, setClassCodeError] = useState('');
  const [nicknameError, setNicknameError] = useState('');
  const [formError, setFormError] = useState('');

  const enterMutation = useMutation({
    mutationFn: (body: { classCode: string; nickname: string }) =>
      wenyan.enterClass(body),
    retry: false,
    onSuccess: (data) => {
      saveStudentSession({
        studentId: data.studentId,
        nickname: data.nickname,
        classId: data.classId,
        className: data.className,
        classCode: data.classCode,
      });
      navigate('/menu', { replace: true });
    },
    onError: (error: unknown) => {
      const message = getApiErrorMessage(error, '进入班级失败，请重试');
      if (message.includes('班级码')) {
        setClassCodeError(message);
      } else if (message.includes('昵称')) {
        setNicknameError(message);
      } else {
        setFormError(message);
      }
    },
  });

  if (existing) {
    return <Navigate to="/menu" replace />;
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const codeResult = validateClassCode(classCode);
    const nickResult = validateNickname(nickname);
    setClassCodeError(codeResult.ok ? '' : codeResult.message);
    setNicknameError(nickResult.ok ? '' : nickResult.message);
    if (!codeResult.ok || !nickResult.ok) return;
    setFormError('');
    setClassCode(codeResult.value);
    setNickname(nickResult.value);
    enterMutation.mutate({
      classCode: codeResult.value,
      nickname: nickResult.value,
    });
  };

  return (
    <div className="wy-min-screen flex w-full flex-col bg-wy-bg text-white">
      <div className="wy-page-bottom mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center px-4 pt-10">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-wy-card">
            <BookOpen className="size-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">文言实词在线刷题</h1>
          <p className="mt-2 text-sm text-wy-muted">
            输入班级码和昵称即可开始
          </p>
        </div>

        <Panel className="p-5">
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label
                htmlFor="classCode"
                className="mb-2 block text-sm font-medium text-wy-muted"
              >
                班级码
              </label>
              <Input
                id="classCode"
                value={classCode}
                onChange={(event) => {
                  setClassCodeError('');
                  setFormError('');
                  setClassCode(
                    truncateGraphemes(
                      stripInvisibleChars(event.target.value),
                      CLASS_CODE_MAX_LENGTH,
                    ),
                  );
                }}
                onFocus={scrollOnFocus}
                placeholder="请输入班级码"
                autoComplete="off"
                aria-invalid={!!classCodeError}
                aria-describedby={classCodeError ? 'classCodeError' : undefined}
                className="wy-input w-full"
              />
              {classCodeError ? (
                <p
                  id="classCodeError"
                  role="alert"
                  className="mt-1.5 text-sm text-wy-danger"
                >
                  {classCodeError}
                </p>
              ) : null}
            </div>
            <div>
              <label
                htmlFor="nickname"
                className="mb-2 block text-sm font-medium text-wy-muted"
              >
                昵称
              </label>
              <Input
                id="nickname"
                value={nickname}
                onChange={(event) => {
                  setNicknameError('');
                  setFormError('');
                  setNickname(
                    truncateGraphemes(
                      stripInvisibleChars(event.target.value),
                      NICKNAME_MAX_LENGTH,
                    ),
                  );
                }}
                onFocus={scrollOnFocus}
                placeholder="同一昵称会继续之前的记录"
                autoComplete="off"
                aria-invalid={!!nicknameError}
                aria-describedby={nicknameError ? 'nicknameError' : undefined}
                className="wy-input w-full"
              />
              {nicknameError ? (
                <p
                  id="nicknameError"
                  role="alert"
                  className="mt-1.5 text-sm text-wy-danger"
                >
                  {nicknameError}
                </p>
              ) : null}
            </div>
            {formError ? (
              <p className="rounded-lg border border-wy-danger/40 bg-wy-danger/10 px-3 py-2 text-sm text-wy-danger">
                {formError}
              </p>
            ) : null}
            <PrimaryButton
              type="submit"
              className="min-h-12"
              disabled={enterMutation.isPending}
            >
              {enterMutation.isPending ? '正在进入…' : '进入班级'}
            </PrimaryButton>
          </form>
        </Panel>

        <p className="mt-4 text-center text-xs leading-relaxed text-wy-muted">
          无需注册，同一班级内昵称相同即共用同一份记录
        </p>
      </div>
    </div>
  );
};

export default EntryPage;
