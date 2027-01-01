import { Controller, Get, Headers, Query } from '@nestjs/common';
import { type AnnouncementListResponse } from '@shared/api.interface';
import { AnnouncementService } from './announcement.service';

/**
 * R8-08 学生端公告（决策 195）：无登录鉴权，但**必须带 studentId**（`x-student-id` 头优先、query 兜底），
 * 凭 studentId 解析所在班级后只返回本班公告；缺 / 非法 studentId → findStudentOrThrow 抛 404。
 * 后台四条路由（GET/POST/PATCH/DELETE /api/admin/announcements）挂在 AdminController，共用 x-admin-password 鉴权。
 */
@Controller('api')
export class AnnouncementController {
  constructor(private readonly announcementService: AnnouncementService) {}

  @Get('announcements')
  async list(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Query('limit') limit: string | undefined,
  ): Promise<AnnouncementListResponse> {
    return this.announcementService.listForStudent(studentId ?? queryStudentId, limit);
  }
}
