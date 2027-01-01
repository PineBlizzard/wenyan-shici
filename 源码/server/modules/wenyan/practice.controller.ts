import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import {
  MatchStartResponse,
  MatchSubmitRequest,
  MatchSubmitResponse,
  PracticeSessionDetail,
  PracticeSessionSummary,
  ReportQuestionRequest,
  ReportQuestionResponse,
  StartPracticeRequest,
  StartPracticeResponse,
  SubmitAnswerRequest,
  SubmitAnswerResponse,
  UnfinishedPracticeResponse,
} from '@shared/api.interface';
import { PracticeService } from './practice.service';
import { StudentService } from './student.service';

@Controller('api')
export class PracticeController {
  constructor(
    private readonly practiceService: PracticeService,
    private readonly studentService: StudentService,
  ) {}

  @Post('practice/start')
  async start(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Body() body: StartPracticeRequest,
  ): Promise<StartPracticeResponse> {
    return this.practiceService.startPractice(studentId ?? queryStudentId, body);
  }

  /** 义项配对开局（R6-2）：独立入口，不污染 `/practice/start` */
  @Post('practice/match/start')
  async startMatch(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<MatchStartResponse> {
    return this.practiceService.startMatch(studentId ?? queryStudentId);
  }

  @Post('practice/:sessionId/answer')
  async answer(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Param('sessionId') sessionId: string,
    @Body() body: SubmitAnswerRequest | MatchSubmitRequest,
  ): Promise<SubmitAnswerResponse | MatchSubmitResponse> {
    // 配对一屏 5 对一起交：body 带 `pairs` 走批量，其余仍是单题（同一个 URL，两条分支）
    const pairsBody = body as MatchSubmitRequest;
    if (Array.isArray(pairsBody?.pairs)) {
      return this.practiceService.submitMatchAnswer(
        studentId ?? queryStudentId,
        sessionId,
        pairsBody,
      );
    }
    return this.practiceService.submitAnswer(
      studentId ?? queryStudentId,
      sessionId,
      body as SubmitAnswerRequest,
    );
  }

  @Post('practice/:sessionId/finish')
  async finish(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Param('sessionId') sessionId: string,
  ): Promise<PracticeSessionSummary> {
    return this.practiceService.finishPractice(studentId ?? queryStudentId, sessionId);
  }

  @Get('practice/unfinished')
  async unfinished(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Query('sessionId') sessionId: string | undefined,
    @Query('includeGames') includeGames: string | undefined,
  ): Promise<UnfinishedPracticeResponse | null> {
    return this.practiceService.getUnfinishedPractice(
      studentId ?? queryStudentId,
      sessionId,
      // 只有答题页会传 1（决策 90 / 115）；主菜单不传，任何游戏局都进不了断点卡
      includeGames === '1' || includeGames === 'true',
    );
  }

  @Get('practice/:sessionId')
  async detail(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Param('sessionId') sessionId: string,
  ): Promise<PracticeSessionDetail> {
    return this.studentService.getSessionDetail(studentId ?? queryStudentId, sessionId);
  }

  @Post('questions/:id/report')
  async report(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Param('id') id: string,
    @Body() body: ReportQuestionRequest,
  ): Promise<ReportQuestionResponse> {
    return this.practiceService.reportQuestion(
      studentId ?? queryStudentId,
      Number(id),
      body,
    );
  }
}
