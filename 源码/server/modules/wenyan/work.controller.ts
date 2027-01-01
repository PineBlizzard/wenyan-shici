import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import {
  type WorkAnchorResponse,
  type WorkDetail,
  type WorkListResponse,
  type WorkQuestionAnchorsResponse,
} from '@shared/api.interface';
import { WorkService } from './work.service';

@Controller('api')
export class WorkController {
  constructor(private readonly workService: WorkService) {}

  /** 轻量列表：109 个入口，不带正文（决策 178） */
  @Get('works')
  async list(): Promise<WorkListResponse> {
    return this.workService.list();
  }

  /** 单篇全文 + 译文（体量按 ≤24 KB，最长报任安书实测 21,665 B） */
  @Get('works/:id')
  async detail(@Param('id', ParseIntPipe) id: number): Promise<WorkDetail> {
    return this.workService.detail(id);
  }

  /** 该题引文在这一篇里的位置：level 5 + matches 空数组 = 未能定位 */
  @Get('works/:id/anchors')
  async anchors(
    @Param('id', ParseIntPipe) id: number,
    @Query('questionId', ParseIntPipe) questionId: number,
  ): Promise<WorkAnchorResponse> {
    return this.workService.anchors(id, questionId);
  }

  /** R8-11 全篇出题句高亮块 + 题目（运行时算不落库；0 块返回 blocks: []，不是 404） */
  @Get('works/:id/question-anchors')
  async questionAnchors(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<WorkQuestionAnchorsResponse> {
    return this.workService.questionAnchors(id);
  }
}
