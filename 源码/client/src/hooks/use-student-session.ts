import { getStudentSession, StudentSession } from '@/lib/wenyan';

/**
 * 当前学生会话（每次渲染现读 localStorage）。
 *
 * R8-24（决策 214）：原来用 `useMemo(() => getStudentSession(), [])` 缓存整局 ——
 * 切账号不卸载页面时（菜单里点「切换」走的是整页跳转，但其它入口不保证）空依赖 memo
 * 会一直把旧会话交出去，是串台诱因之一。读 localStorage 很便宜，不做缓存。
 */
export function useStudentSession(): StudentSession | null {
  return getStudentSession();
}
