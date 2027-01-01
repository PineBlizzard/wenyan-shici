import { Controller, Get, Headers, Post, Query } from '@nestjs/common';
import {
  type PetCheckinResponse,
  type PetFeedResponse,
  type PetSnapshot,
} from '@shared/api.interface';
import { PetService } from './pet.service';

@Controller('api')
export class PetController {
  constructor(private readonly petService: PetService) {}

  /** 取宠物（无则建档）。不新增 /pet 路由挂页面，只给浮层用（决策 157） */
  @Get('pet')
  async getPet(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<PetSnapshot> {
    return this.petService.getPet(studentId ?? queryStudentId);
  }

  @Post('pet/feed')
  async feed(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<PetFeedResponse> {
    return this.petService.feed(studentId ?? queryStudentId);
  }

  /** R8-06 签到：+10 学分/天（不占 200 上限），今日重复签到幂等返回 gained=0；800ms 内的网关重复投递回放首次成功语义（决策 226） */
  @Post('pet/checkin')
  async checkin(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<PetCheckinResponse> {
    return this.petService.checkin(studentId ?? queryStudentId);
  }
}
