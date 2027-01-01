import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { AxiosRequestConfig } from 'axios';
import type {
  AdminClearRequest,
  AdminClearResponse,
  AdminExportRequest,
  AdminExportResponse,
  AdminHealthResponse,
  AdminLeaderboardResetStatus,
  AdminLoginResponse,
  AdminOverviewResponse,
  AdminResetLeaderboardRequest,
  AdminQuestionChangeLogItem,
  AdminQuestionListResponse,
  AdminQuestionReportItem,
  AdminQuestionStat,
  AdminSessionItem,
  AdminUpdateClassRequest,
  AdminUpdateQuestionRequest,
  AdminUpdateQuestionResponse,
  AdminUpdateReportStatusRequest,
  AdminUpdateReportStatusResponse,
  AdminUserItem,
  ClassWrongQuestion,
  DictionaryWordDetail,
  DictionaryWordListResponse,
  EnterClassRequest,
  EnterClassResponse,
  GroupSummary,
  LeaderboardResponse,
  MasteryMapResponse,
  MatchStartResponse,
  MatchSubmitRequest,
  MatchSubmitResponse,
  PracticeSessionDetail,
  PracticeSessionListItem,
  PracticeSessionSummary,
  ReportQuestionRequest,
  ReportQuestionResponse,
  ReportStatus,
  SenseMasteryResponse,
  StartPracticeRequest,
  StartPracticeResponse,
  UnfinishedPracticeResponse,
  StudentOverview,
  StudentStatsResponse,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
  WrongQuestionItem,
} from '@shared/api.interface';

export interface AdminSessionDetail extends PracticeSessionDetail {
  nickname: string;
}

async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await axiosForBackend({
    ...config,
    meta: { autoJumpToLogin: false },
  });
  // 统一 API 层保留 403 原响应并抛错，业务层据此展示后端业务原因
  if (response.status === 403) {
    throw Object.assign(new Error('HTTP 403'), { status: 403, response });
  }
  return response.data;
}

function studentRequest<T>(
  studentId: string,
  config: AxiosRequestConfig,
): Promise<T> {
  return request<T>({
    ...config,
    headers: { ...(config.headers ?? {}), 'x-student-id': studentId },
  });
}

function adminRequest<T>(
  password: string,
  config: AxiosRequestConfig,
): Promise<T> {
  return request<T>({
    ...config,
    headers: { ...(config.headers ?? {}), 'x-admin-password': password },
  });
}

export function enterClass(body: EnterClassRequest): Promise<EnterClassResponse> {
  return request({ url: '/api/class/enter', method: 'POST', data: body });
}

export function fetchGroups(): Promise<GroupSummary[]> {
  return request({ url: '/api/meta/groups', method: 'GET' });
}

export function fetchDictionaryWords(): Promise<DictionaryWordListResponse> {
  return request({ url: '/api/dictionary/words', method: 'GET' });
}

export function fetchDictionaryWordDetail(
  word: string,
): Promise<DictionaryWordDetail> {
  return request({
    url: `/api/dictionary/words/${encodeURIComponent(word)}`,
    method: 'GET',
  });
}

/** 义项级掌握度：传 word 只看该实词的义项，不传返回全部 */
export function fetchSenseMastery(
  studentId: string,
  word?: string,
): Promise<SenseMasteryResponse> {
  return studentRequest(studentId, {
    url: '/api/dictionary/sense-mastery',
    method: 'GET',
    params: word ? { word } : undefined,
  });
}

/** 掌握地图：6 组 × 20 词的掌握度投影（只读） */
export function fetchMasteryMap(studentId: string): Promise<MasteryMapResponse> {
  return studentRequest(studentId, {
    url: '/api/dictionary/mastery-map',
    method: 'GET',
  });
}

export function startPractice(
  studentId: string,
  body: StartPracticeRequest,
): Promise<StartPracticeResponse> {
  return studentRequest(studentId, {
    url: '/api/practice/start',
    method: 'POST',
    data: body,
  });
}

export function submitAnswer(
  studentId: string,
  sessionId: string,
  body: SubmitAnswerRequest,
): Promise<SubmitAnswerResponse> {
  return studentRequest(studentId, {
    url: `/api/practice/${sessionId}/answer`,
    method: 'POST',
    data: body,
  });
}

/** 义项配对开局：3 屏 × 5 对，服务端不告诉前端哪句配哪个义项 */
export function startMatch(studentId: string): Promise<MatchStartResponse> {
  return studentRequest(studentId, {
    url: '/api/practice/match/start',
    method: 'POST',
    data: {},
  });
}

/** 一屏 5 对一次提交；同一个 answer 路由，body 带 pairs 就走批量分支 */
export function submitMatch(
  studentId: string,
  sessionId: string,
  body: MatchSubmitRequest,
): Promise<MatchSubmitResponse> {
  return studentRequest(studentId, {
    url: `/api/practice/${sessionId}/answer`,
    method: 'POST',
    data: body,
  });
}

export function fetchUnfinishedPractice(
  studentId: string,
  sessionId?: string,
  includeGames = false,
): Promise<UnfinishedPracticeResponse | null> {
  const params = new URLSearchParams();
  if (sessionId) params.set('sessionId', sessionId);
  // 答题页专用：它要能看见自己刚开的游戏局（决策 90 / 115）；主菜单不传，继续排除
  if (includeGames) params.set('includeGames', '1');
  const query = params.toString() ? `?${params.toString()}` : '';
  return studentRequest(studentId, {
    url: `/api/practice/unfinished${query}`,
    method: 'GET',
  });
}

export function finishPractice(
  studentId: string,
  sessionId: string,
): Promise<PracticeSessionSummary> {
  return studentRequest(studentId, {
    url: `/api/practice/${sessionId}/finish`,
    method: 'POST',
    data: {},
  });
}

export function fetchPracticeSession(
  studentId: string,
  sessionId: string,
): Promise<PracticeSessionDetail> {
  return studentRequest(studentId, {
    url: `/api/practice/${sessionId}`,
    method: 'GET',
  });
}

export function reportQuestion(
  studentId: string,
  questionId: number,
  note?: string,
): Promise<ReportQuestionResponse> {
  const body: ReportQuestionRequest = { note: note ?? '' };
  return studentRequest(studentId, {
    url: `/api/questions/${questionId}/report`,
    method: 'POST',
    data: body,
  });
}

export function fetchStudentOverview(studentId: string): Promise<StudentOverview> {
  return studentRequest(studentId, { url: '/api/student/overview', method: 'GET' });
}

export function fetchMyStats(studentId: string): Promise<StudentStatsResponse> {
  return studentRequest(studentId, { url: '/api/student/stats', method: 'GET' });
}

export function fetchStudentSessions(
  studentId: string,
): Promise<PracticeSessionListItem[]> {
  return studentRequest(studentId, { url: '/api/student/sessions', method: 'GET' });
}

export function fetchStudentSessionDetail(
  studentId: string,
  sessionId: string,
): Promise<PracticeSessionDetail> {
  return studentRequest(studentId, {
    url: `/api/student/sessions/${sessionId}`,
    method: 'GET',
  });
}

export function fetchWrongQuestions(
  studentId: string,
): Promise<WrongQuestionItem[]> {
  return studentRequest(studentId, {
    url: '/api/student/wrong-questions',
    method: 'GET',
  });
}

export function fetchLeaderboard(studentId: string): Promise<LeaderboardResponse> {
  return studentRequest(studentId, { url: '/api/leaderboard', method: 'GET' });
}

export function fetchClassWrongQuestions(
  studentId: string,
): Promise<ClassWrongQuestion[]> {
  return studentRequest(studentId, {
    url: '/api/class/wrong-questions',
    method: 'GET',
  });
}

export function adminLogin(password: string): Promise<AdminLoginResponse> {
  return request({
    url: '/api/admin/login',
    method: 'POST',
    data: { password },
  });
}

export function adminFetchOverview(password: string): Promise<AdminOverviewResponse> {
  return adminRequest(password, { url: '/api/admin/overview', method: 'GET' });
}

export function adminFetchHealth(password: string): Promise<AdminHealthResponse> {
  return adminRequest(password, { url: '/api/admin/health', method: 'GET' });
}

export function adminFetchLeaderboardReset(
  password: string,
): Promise<AdminLeaderboardResetStatus> {
  return adminRequest(password, {
    url: '/api/admin/leaderboard-reset',
    method: 'GET',
  });
}

export function adminResetLeaderboard(
  password: string,
  note?: string,
): Promise<AdminLeaderboardResetStatus> {
  const body: AdminResetLeaderboardRequest = { note: note ?? '' };
  return adminRequest(password, {
    url: '/api/admin/leaderboard-reset',
    method: 'POST',
    data: body,
  });
}

export function adminUndoLeaderboardReset(
  password: string,
): Promise<AdminLeaderboardResetStatus> {
  return adminRequest(password, {
    url: '/api/admin/leaderboard-reset/latest',
    method: 'DELETE',
  });
}

export function adminFetchUsers(password: string): Promise<AdminUserItem[]> {
  return adminRequest(password, { url: '/api/admin/users', method: 'GET' });
}

export function adminDeleteUser(
  password: string,
  studentId: string,
): Promise<{ deleted: boolean }> {
  return adminRequest(password, {
    url: `/api/admin/users/${studentId}`,
    method: 'DELETE',
  });
}

export function adminFetchSessions(
  password: string,
  studentId?: string,
): Promise<AdminSessionItem[]> {
  return adminRequest(password, {
    url: '/api/admin/sessions',
    method: 'GET',
    params: studentId ? { studentId } : undefined,
  });
}

export function adminFetchSessionDetail(
  password: string,
  sessionId: string,
): Promise<AdminSessionDetail> {
  return adminRequest(password, {
    url: `/api/admin/sessions/${sessionId}/detail`,
    method: 'GET',
  });
}

export function adminDeleteSession(
  password: string,
  sessionId: string,
): Promise<{ deleted: boolean }> {
  return adminRequest(password, {
    url: `/api/admin/sessions/${sessionId}`,
    method: 'DELETE',
  });
}

export function adminFetchQuestionStats(
  password: string,
): Promise<AdminQuestionStat[]> {
  return adminRequest(password, { url: '/api/admin/question-stats', method: 'GET' });
}

export function adminFetchQuestionReports(
  password: string,
): Promise<AdminQuestionReportItem[]> {
  return adminRequest(password, {
    url: '/api/admin/question-reports',
    method: 'GET',
  });
}

export function adminUpdateQuestionReportStatus(
  password: string,
  reportId: string,
  status: ReportStatus,
): Promise<AdminUpdateReportStatusResponse> {
  const body: AdminUpdateReportStatusRequest = { status };
  return adminRequest(password, {
    url: `/api/admin/question-reports/${reportId}/status`,
    method: 'PATCH',
    data: body,
  });
}

export function adminFetchQuestions(
  password: string,
  params: { keyword?: string; groupNo?: string; page?: number; pageSize?: number },
): Promise<AdminQuestionListResponse> {
  return adminRequest(password, {
    url: '/api/admin/questions',
    method: 'GET',
    params,
  });
}

export function adminUpdateQuestion(
  password: string,
  questionId: number,
  body: AdminUpdateQuestionRequest,
): Promise<AdminUpdateQuestionResponse> {
  return adminRequest(password, {
    url: `/api/admin/questions/${questionId}`,
    method: 'PATCH',
    data: body,
  });
}

export function adminFetchQuestionChangeLogs(
  password: string,
  questionId: number,
): Promise<AdminQuestionChangeLogItem[]> {
  return adminRequest(password, {
    url: `/api/admin/questions/${questionId}/change-logs`,
    method: 'GET',
  });
}

export function adminExportData(
  password: string,
  body: AdminExportRequest,
): Promise<AdminExportResponse> {
  return adminRequest(password, {
    url: '/api/admin/export',
    method: 'POST',
    data: body,
  });
}

export function adminClearData(
  password: string,
  body: AdminClearRequest,
): Promise<AdminClearResponse> {
  return adminRequest(password, {
    url: '/api/admin/clear',
    method: 'POST',
    data: body,
  });
}

export function adminUpdateClass(
  password: string,
  body: AdminUpdateClassRequest,
): Promise<{ className: string; classCode: string }> {
  return adminRequest(password, {
    url: '/api/admin/class',
    method: 'PATCH',
    data: body,
  });
}

/* ===================== R7：宠物与篇目 ===================== */

import type {
  AdminAnnouncementDeleteResponse,
  AdminAnnouncementRequest,
  AdminAnnouncementResponse,
  AnnouncementListResponse,
  PetCheckinResponse,
  PetFeedResponse,
  PetSnapshot,
  WorkAnchorResponse,
  WorkDetail,
  WorkListResponse,
  WorkQuestionAnchorsResponse,
} from '@shared/api.interface';

/** 取宠物（服务端无则自动建档） */
export function fetchPet(studentId: string): Promise<PetSnapshot> {
  return studentRequest(studentId, { url: '/api/pet', method: 'GET' });
}

/** 喂养一次：成功返回新快照 + 本次成长值 + 是否升级 + 一句台词 */
export function feedPet(studentId: string): Promise<PetFeedResponse> {
  return studentRequest(studentId, { url: '/api/pet/feed', method: 'POST' });
}

/** 篇目轻量列表（109 个入口） */
export function fetchWorks(): Promise<WorkListResponse> {
  return request({ url: '/api/works', method: 'GET' });
}

/** 单篇全文 + 译文 */
export function fetchWorkDetail(workId: number): Promise<WorkDetail> {
  return request({ url: `/api/works/${workId}`, method: 'GET' });
}

/** 该题引文在该篇里的位置（level 5 时 matches 为空数组） */
export function fetchWorkAnchors(
  workId: number,
  questionId: number,
): Promise<WorkAnchorResponse> {
  return request({
    url: `/api/works/${workId}/anchors?questionId=${questionId}`,
    method: 'GET',
  });
}

/** R8-11 全篇出题句高亮块 + 被块引用的题（运行时算；0 块返回 blocks: []，不是 404） */
export function fetchWorkQuestionAnchors(
  workId: number,
): Promise<WorkQuestionAnchorsResponse> {
  return request({
    url: `/api/works/${workId}/question-anchors`,
    method: 'GET',
  });
}

/* ===================== R8：签到与公告栏（决策 190–222，第 3 步消费） ===================== */

/** 每日签到：+10 学分（固定，不占 200 日上限）；重复签到 gained=0、余额不变 */
export function fetchPetCheckin(studentId: string): Promise<PetCheckinResponse> {
  return studentRequest(studentId, { url: '/api/pet/checkin', method: 'POST' });
}

/** 本班公告（倒序，items 为前 limit 条，total 为本班总数） */
export function fetchAnnouncements(
  studentId: string,
  limit?: number,
): Promise<AnnouncementListResponse> {
  return studentRequest(studentId, {
    url: '/api/announcements',
    method: 'GET',
    params: limit ? { limit } : undefined,
  });
}

/** 后台：公告列表（最新的在前，≤50 条） */
export function adminFetchAnnouncements(
  password: string,
): Promise<AnnouncementListResponse> {
  return adminRequest(password, { url: '/api/admin/announcements', method: 'GET' });
}

/** 后台：发布公告 */
export function adminCreateAnnouncement(
  password: string,
  body: AdminAnnouncementRequest,
): Promise<AdminAnnouncementResponse> {
  return adminRequest(password, {
    url: '/api/admin/announcements',
    method: 'POST',
    data: body,
  });
}

/** 后台：编辑公告（title / body 两项都可省） */
export function adminUpdateAnnouncement(
  password: string,
  announcementId: string,
  body: AdminAnnouncementRequest,
): Promise<AdminAnnouncementResponse> {
  return adminRequest(password, {
    url: `/api/admin/announcements/${announcementId}`,
    method: 'PATCH',
    data: body,
  });
}

/** 后台：删除公告 */
export function adminDeleteAnnouncement(
  password: string,
  announcementId: string,
): Promise<AdminAnnouncementDeleteResponse> {
  return adminRequest(password, {
    url: `/api/admin/announcements/${announcementId}`,
    method: 'DELETE',
  });
}
