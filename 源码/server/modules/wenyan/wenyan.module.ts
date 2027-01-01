import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AnnouncementController } from './announcement.controller';
import { AnnouncementService } from './announcement.service';
import { ClassController } from './class.controller';
import { ClassService } from './class.service';
import { CreditService } from './credit.service';
import { DictionaryController } from './dictionary.controller';
import { DictionaryService } from './dictionary.service';
import { PetController } from './pet.controller';
import { PetService } from './pet.service';
import { PracticeController } from './practice.controller';
import { PracticeService } from './practice.service';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';
import { StudentController } from './student.controller';
import { StudentService } from './student.service';
import { WorkController } from './work.controller';
import { WorkService } from './work.service';

@Module({
  controllers: [
    ClassController,
    DictionaryController,
    PracticeController,
    StudentController,
    StatsController,
    AdminController,
    PetController,
    WorkController,
    AnnouncementController,
  ],
  providers: [
    ClassService,
    DictionaryService,
    StudentService,
    PracticeService,
    StatsService,
    AdminService,
    CreditService,
    PetService,
    WorkService,
    AnnouncementService,
  ],
})
export class WenyanModule {}
