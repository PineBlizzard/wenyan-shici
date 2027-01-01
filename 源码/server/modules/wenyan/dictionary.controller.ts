import { Controller, Get, Headers, Param, Query } from '@nestjs/common';
import {
  DictionaryWordDetail,
  DictionaryWordListResponse,
  MasteryMapResponse,
  SenseMasteryResponse,
} from '@shared/api.interface';
import { DictionaryService } from './dictionary.service';

@Controller('api/dictionary')
export class DictionaryController {
  constructor(private readonly dictionaryService: DictionaryService) {}

  @Get('words')
  async words(): Promise<DictionaryWordListResponse> {
    return this.dictionaryService.getWordList();
  }

  /** 义项级掌握度：不传 word 返回全部实词的义项统计，传 word 只看这一个字 */
  @Get('sense-mastery')
  async senseMastery(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
    @Query('word') word: string | undefined,
  ): Promise<SenseMasteryResponse> {
    return this.dictionaryService.getSenseMastery(
      studentId ?? queryStudentId,
      word,
    );
  }

  /** 掌握地图：6 组 × 20 词的掌握度投影（只读，不产生作答记录） */
  @Get('mastery-map')
  async masteryMap(
    @Headers('x-student-id') studentId: string | undefined,
    @Query('studentId') queryStudentId: string | undefined,
  ): Promise<MasteryMapResponse> {
    return this.dictionaryService.getMasteryMap(studentId ?? queryStudentId);
  }

  @Get('words/:word')
  async wordDetail(@Param('word') word: string): Promise<DictionaryWordDetail> {
    return this.dictionaryService.getWordDetail(word);
  }
}
