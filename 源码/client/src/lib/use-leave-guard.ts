import { useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { wenyan } from '@client/src/api';
import { isGameMode, type SessionMode } from '@shared/api.interface';
import { clearQuizState } from './wenyan';

interface LeaveGuardOptions {
  mode?: SessionMode | null;
  sessionId?: string | null;
  studentId?: string | null;
  /** 返回键的目标；默认回主菜单 */
  backTo?: string;
  /**
   * 收尾之后、跳转之前的额外清理。
   *
   * 目前只有义项配对用：它的题面与连线存在 `wenyan_match_state`（决策 126），
   * 这局既然结算了，本地那份也得一起清掉，否则下次进 `/match` 会恢复出一局
   * 服务端已经结束的配对。
   */
  onLeaved?: () => void;
}

/**
 * 离场收尾的统一出口（决策 111）。
 *
 * 加了「回首页」之后，离开一局的路径从 1 条变 2 条（返回 / 首页）。两条都走这里，
 * 否则第五轮那个「主菜单冒出打不开的续做卡」会从新入口重演。
 *
 * - `timed` / `combo` / `match`：先调 `finish` 再走，本地状态一并清掉；
 * - 老四样（`group` / `word` / `all` / `wrong_review`）：**不收尾**，保留会话，
 *   主菜单照常显示续做卡（这是现状行为，也是对的）。
 *
 * `finish` 失败不拦人：可能这局已经被结算过（刷新即结算）、或者断网。客户端兜了一层
 * `pagehide` 的 keepalive 请求，服务端还有扫窗（决策 95 / 116），不会永久悬空。
 */
export const useLeaveGuard = ({
  mode,
  sessionId,
  studentId,
  backTo = '/menu',
  onLeaved,
}: LeaveGuardOptions = {}) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const leavingRef = useRef(false);

  const leave = useCallback(
    async (target: string) => {
      if (leavingRef.current) return;
      const isGame = !!mode && isGameMode(mode);
      if (!isGame || !sessionId || !studentId) {
        onLeaved?.();
        navigate(target);
        return;
      }
      leavingRef.current = true;
      try {
        await wenyan.finishPractice(studentId, sessionId);
      } catch {
        // 已结算 / 断网 / 被拦：交给 pagehide 兜底与服务端扫窗，不拦人
      }
      clearQuizState();
      onLeaved?.();
      void queryClient.invalidateQueries({ queryKey: ['wenyan'] });
      navigate(target, { replace: true });
    },
    [mode, sessionId, studentId, navigate, queryClient, onLeaved],
  );

  const onBack = useCallback(() => {
    void leave(backTo);
  }, [leave, backTo]);

  const onHome = useCallback(() => {
    void leave('/menu');
  }, [leave]);

  return { onBack, onHome };
};
