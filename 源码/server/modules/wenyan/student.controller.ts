import { Controller, Get, Headers, Param, Query } from '@nestjs/common';
import {
  PracticeSessionDetail,
  PracticeSessionListItem,
  StudentOverview,
  StudentStatsResponse,
  WrongQuestionItem,
} from '@shared/api.interface';
import { StudentService } from './student.service';

@Controller('api/student')
export class StudentController {
  constructor(private readonly studentService: StudentService) {}

  @Get('overview')
  async overview(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<StudentOverview> {
    return this.studentService.getOverview(studentId ?? queryStudentId);
  }

  @Get('stats')
  async stats(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<StudentStatsResponse> {
    return this.studentService.getMyStats(studentId ?? queryStudentId);
  }

  @Get('sessions')
  async sessions(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<PracticeSessionListItem[]> {
    return this.studentService.listSessions(studentId ?? queryStudentId);
  }

  @Get('sessions/:sessionId')
  async sessionDetail(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Param('sessionId') sessionId: string,
  ): Promise<PracticeSessionDetail> {
    return this.studentService.getSessionDetail(studentId ?? queryStudentId, sessionId);
  }

  @Get('wrong-questions')
  async wrongQuestions(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<WrongQuestionItem[]> {
    return this.studentService.getWrongQuestions(studentId ?? queryStudentId);
  }
}
