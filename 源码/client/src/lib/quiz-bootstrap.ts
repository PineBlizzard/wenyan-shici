import type { UnfinishedPracticeResponse } from '@shared/api.interface';
import type { QuizState } from './wenyan';

export type BootDecision =
  /** 本地状态还在、服务端也说这局开着：直接接着答 */
  | { kind: 'ready'; quiz: QuizState }
  /** 本地状态还在、服务端说这局没了（已结算 / beacon 已收 / 被同模式收尾） */
  | { kind: 'ended'; sessionId: string; mode: string | null }
  /** 本地状态没了、服务端还有未完成局：问一句续不续 */
  | { kind: 'ask'; server: UnfinishedPracticeResponse }
  /** 两边都没有：空状态页 */
  | { kind: 'empty' };

/**
 * 答题页开局的四种结局（决策 118 / 122 / 123）。
 *
 * 为什么抽成纯函数：这段判定原来写在 `QuizPage` 的 effect 里，四个分支各自
 * `setState` 又各自清本地状态，页面破千行后没人敢动。抽出来以后它不依赖 React，
 * 顺序读一遍就能核对"哪种情况进哪个分支"。
 */
export function decideBoot(
  local: QuizState | null,
  server: UnfinishedPracticeResponse | null,
): BootDecision {
  if (local) {
    if (server && server.sessionId === local.sessionId) {
      return { kind: 'ready', quiz: local };
    }
    return { kind: 'ended', sessionId: local.sessionId, mode: local.mode };
  }
  if (server) return { kind: 'ask', server };
  return { kind: 'empty' };
}
