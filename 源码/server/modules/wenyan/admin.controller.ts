import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  AdminAnnouncementDeleteResponse,
  AdminAnnouncementRequest,
  AdminAnnouncementResponse,
  AdminClearRequest,
  AdminClearResponse,
  AdminExportRequest,
  AdminExportResponse,
  AdminHealthResponse,
  AdminLeaderboardResetStatus,
  AdminLoginResponse,
  AdminOverviewResponse,
  AdminQuestionChangeLogItem,
  AdminQuestionListResponse,
  AdminQuestionReportItem,
  AdminQuestionStat,
  AdminResetLeaderboardRequest,
  AdminSessionItem,
  AdminUpdateClassRequest,
  AdminUpdateQuestionRequest,
  AdminUpdateQuestionResponse,
  AdminUpdateReportStatusRequest,
  AdminUpdateReportStatusResponse,
  AdminUserItem,
  AnnouncementListResponse,
  isAdminExportType,
  PracticeSessionDetail,
} from '@shared/api.interface';
import { AdminService } from './admin.service';
import { AnnouncementService } from './announcement.service';
import { StatsService } from './stats.service';

interface AdminSessionDetailResponse extends PracticeSessionDetail {
  nickname: string;
}

@Controller('api/admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly statsService: StatsService,
    private readonly announcementService: AnnouncementService,
  ) {}

  private async auth(password: string | undefined, queryPassword?: string) {
    return this.adminService.requireAdmin(password ?? queryPassword);
  }

  @Post('login')
  async login(@Body() body: { password?: string }): Promise<AdminLoginResponse> {
    return this.adminService.login(body?.password);
  }

  @Get('overview')
  async overview(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AdminOverviewResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.getAdminOverview(cls.id);
  }

  @Get('health')
  async health(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AdminHealthResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.getHealth(cls.id);
  }

  @Get('users')
  async users(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AdminUserItem[]> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.getAdminUsers(cls.id);
  }

  @Delete('users/:id')
  async deleteUser(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
  ) {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.deleteUser(cls.id, id);
  }

  @Get('sessions')
  async sessions(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Query('studentId') studentId?: string,
  ): Promise<AdminSessionItem[]> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.getAdminSessions(cls.id, studentId);
  }

  @Get('sessions/:id/detail')
  async sessionDetail(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
  ): Promise<AdminSessionDetailResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.getAdminSessionDetail(cls.id, id);
  }

  @Delete('sessions/:id')
  async deleteSession(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
  ) {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.deleteSession(cls.id, id);
  }

  @Get('leaderboard-reset')
  async leaderboardResetStatus(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AdminLeaderboardResetStatus> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.getLeaderboardResetStatus(cls.id);
  }

  @Post('leaderboard-reset')
  async resetLeaderboard(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Body() body: AdminResetLeaderboardRequest,
  ): Promise<AdminLeaderboardResetStatus> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.resetLeaderboard(cls.id, body ?? {});
  }

  @Delete('leaderboard-reset/latest')
  async undoLeaderboardReset(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AdminLeaderboardResetStatus> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.undoLastLeaderboardReset(cls.id);
  }

  @Get('question-stats')
  async questionStats(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AdminQuestionStat[]> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.getAdminQuestionStats(cls.id);
  }

  @Get('question-reports')
  async questionReports(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AdminQuestionReportItem[]> {
    const cls = await this.auth(password, queryPassword);
    return this.statsService.getAdminReports(cls.id);
  }

  @Patch('question-reports/:id/status')
  async updateReportStatus(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
    @Body() body: Partial<AdminUpdateReportStatusRequest>,
  ): Promise<AdminUpdateReportStatusResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.updateReportStatus(cls.id, id, body ?? {});
  }

  @Get('questions')
  async questions(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Query('keyword') keyword?: string,
    @Query('groupNo') groupNo?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<AdminQuestionListResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.listQuestions(cls.id, keyword, groupNo, page, pageSize);
  }

  @Patch('questions/:id')
  async updateQuestion(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
    @Body() body: AdminUpdateQuestionRequest,
  ): Promise<AdminUpdateQuestionResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.updateQuestion(cls.id, Number(id), body);
  }

  @Get('questions/:id/change-logs')
  async questionChangeLogs(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
  ): Promise<AdminQuestionChangeLogItem[]> {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.listQuestionChangeLogs(cls.id, Number(id));
  }

  @Post('export')
  async exportData(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Body() body: AdminExportRequest,
  ): Promise<AdminExportResponse> {
    const cls = await this.auth(password, queryPassword);
    const type = String(body?.type ?? '');
    if (!isAdminExportType(type)) throw new BadRequestException('导出类型不正确');
    return this.adminService.exportData(cls, type);
  }

  @Post('clear')
  async clearData(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Body() body: AdminClearRequest,
  ): Promise<AdminClearResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.clearPracticeData(cls, body?.exportId);
  }

  @Patch('class')
  async updateClass(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Body() body: AdminUpdateClassRequest,
  ): Promise<{ className: string; classCode: string }> {
    const cls = await this.auth(password, queryPassword);
    return this.adminService.updateClass(cls, body ?? {});
  }

  /* ---- R8-09 公告 CRUD（决策 196）：鉴权同其它后台接口（x-admin-password 头或 ?adminPassword=） ---- */

  @Get('announcements')
  async announcements(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
  ): Promise<AnnouncementListResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.announcementService.listForAdmin(cls.id);
  }

  @Post('announcements')
  async createAnnouncement(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Body() body: AdminAnnouncementRequest,
  ): Promise<AdminAnnouncementResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.announcementService.create(cls.id, body ?? {});
  }

  @Patch('announcements/:id')
  async updateAnnouncement(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
    @Body() body: AdminAnnouncementRequest,
  ): Promise<AdminAnnouncementResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.announcementService.update(cls.id, id, body ?? {});
  }

  @Delete('announcements/:id')
  async deleteAnnouncement(
    @Headers('x-admin-password') password: string | undefined,
    @Query('adminPassword') queryPassword: string | undefined,
    @Param('id') id: string,
  ): Promise<AdminAnnouncementDeleteResponse> {
    const cls = await this.auth(password, queryPassword);
    return this.announcementService.remove(cls.id, id);
  }
}
