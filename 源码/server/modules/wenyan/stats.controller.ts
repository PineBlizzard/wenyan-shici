import { Controller, Get, Headers, Query } from '@nestjs/common';
import {
  ClassWrongQuestion,
  LeaderboardResponse,
} from '@shared/api.interface';
import { StatsService } from './stats.service';

@Controller('api')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('leaderboard')
  async leaderboard(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<LeaderboardResponse> {
    return this.statsService.getLeaderboard(studentId ?? queryStudentId);
  }

  @Get('class/wrong-questions')
  async classWrongQuestions(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<ClassWrongQuestion[]> {
    return this.statsService.getClassWrongQuestions(studentId ?? queryStudentId);
  }
}
