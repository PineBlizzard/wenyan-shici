import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  EnterClassRequest,
  EnterClassResponse,
  GroupSummary,
} from '@shared/api.interface';
import { ClassService } from './class.service';

@Controller('api')
export class ClassController {
  constructor(private readonly classService: ClassService) {}

  @Post('class/enter')
  async enter(@Body() body: EnterClassRequest): Promise<EnterClassResponse> {
    return this.classService.enterClass(body);
  }

  @Get('meta/groups')
  async groups(): Promise<GroupSummary[]> {
    return this.classService.getGroups();
  }
}
