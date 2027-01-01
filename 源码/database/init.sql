-- 文言实词在线刷题：建表与基础数据初始化脚本（可重建版）
-- 生成方式：python scripts/09_生成init_sql.py（不要手改，改 schema.ts 或种子后重跑）
-- 适用：PostgreSQL 14+
-- 内容：16 张表 + 全部索引 + 1 个班级 + 6 个分组 + 574 道题（不含学生/作答等运行数据）
-- 幂等：可对空库执行，也可对已有库重复执行（不覆盖已存在对象与行）

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_profile') THEN
    CREATE TYPE user_profile AS (user_id text);
  END IF;
END $$;

-- study_class
CREATE TABLE IF NOT EXISTS study_class (
id uuid NOT NULL DEFAULT gen_random_uuid(),
name character varying(100) NOT NULL,
class_code character varying(32) NOT NULL,
admin_password character varying(100) NOT NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT study_class_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_study_class_class_code ON study_class USING btree (class_code);

-- question_group
CREATE TABLE IF NOT EXISTS question_group (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
group_no integer NOT NULL,
name character varying(64) NOT NULL,
word_range character varying(64) NOT NULL,
words text[] NOT NULL DEFAULT '{}'::text[],
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT question_group_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_question_group_class_no ON question_group USING btree (class_id, group_no);

-- work
CREATE TABLE IF NOT EXISTS work (
id integer NOT NULL,
title text NOT NULL,
author text NULL,
dynasty text NULL,
genre text NULL,
full_text text NOT NULL,
translation text NOT NULL,
paragraph_count integer NOT NULL,
char_count integer NOT NULL,
is_excerpt boolean NOT NULL DEFAULT false,
notes text NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT work_pkey PRIMARY KEY (id)
);

-- question
CREATE TABLE IF NOT EXISTS question (
id integer NOT NULL,
class_id uuid NOT NULL,
word character varying(16) NOT NULL,
group_no integer NOT NULL,
stem text NOT NULL,
options jsonb NOT NULL,
option_count integer NOT NULL,
answer text NOT NULL,
explain text NOT NULL,
type character varying(16) NOT NULL DEFAULT 'choice',
patched boolean NOT NULL DEFAULT false,
work_id integer NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT question_pkey PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_question_class_group ON question USING btree (class_id, group_no);
CREATE INDEX IF NOT EXISTS idx_question_word ON question USING btree (class_id, word);
CREATE INDEX IF NOT EXISTS idx_question_work ON question USING btree (work_id);

-- student
CREATE TABLE IF NOT EXISTS student (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
nickname character varying(64) NOT NULL,
first_seen_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
last_active_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT student_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_student_class_nickname ON student USING btree (class_id, nickname);
CREATE INDEX IF NOT EXISTS idx_student_class ON student USING btree (class_id);

-- pet
CREATE TABLE IF NOT EXISTS pet (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
student_id uuid NOT NULL,
level integer NOT NULL DEFAULT 1,
exp integer NOT NULL DEFAULT 0,
credits integer NOT NULL DEFAULT 0,
last_fed_at timestamp(3) with time zone NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT pet_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pet_student ON pet USING btree (student_id);
CREATE INDEX IF NOT EXISTS idx_pet_class ON pet USING btree (class_id);

-- credit_ledger
CREATE TABLE IF NOT EXISTS credit_ledger (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
student_id uuid NOT NULL,
delta integer NOT NULL,
reason character varying(16) NOT NULL,
question_id integer NULL,
award_date date NULL,
session_id uuid NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT credit_ledger_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_credit_student_question_day ON credit_ledger USING btree (student_id, question_id, award_date) WHERE (question_id IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS uq_credit_checkin_day ON credit_ledger USING btree (student_id, award_date) WHERE (reason = 'checkin'::text);
CREATE INDEX IF NOT EXISTS idx_credit_student_created ON credit_ledger USING btree (student_id, _created_at);
COMMENT ON COLUMN credit_ledger.reason IS 'answer=答题给分，feed=喂养消耗，checkin=每日签到 +10';

-- practice_session
CREATE TABLE IF NOT EXISTS practice_session (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
student_id uuid NOT NULL,
mode character varying(24) NOT NULL,
scope_text character varying(255) NOT NULL,
planned_count integer NOT NULL,
correct_count integer NOT NULL DEFAULT 0,
start_time timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
end_time timestamp(3) with time zone NULL,
duration_seconds integer NULL,
start_payload jsonb NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT practice_session_pkey PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_session_class_student ON practice_session USING btree (class_id, student_id);
CREATE INDEX IF NOT EXISTS idx_session_student_start ON practice_session USING btree (student_id, start_time);
CREATE INDEX IF NOT EXISTS idx_session_class_start ON practice_session USING btree (class_id, start_time);
CREATE INDEX IF NOT EXISTS idx_session_class_mode ON practice_session USING btree (class_id, mode);

-- answer_detail
CREATE TABLE IF NOT EXISTS answer_detail (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
student_id uuid NOT NULL,
session_id uuid NOT NULL,
question_id integer NOT NULL,
selected_option text NOT NULL,
is_correct boolean NOT NULL,
answered_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT answer_detail_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_answer_session_question ON answer_detail USING btree (session_id, question_id);
CREATE INDEX IF NOT EXISTS idx_answer_student_question ON answer_detail USING btree (student_id, question_id);
CREATE INDEX IF NOT EXISTS idx_answer_class_question ON answer_detail USING btree (class_id, question_id);
CREATE INDEX IF NOT EXISTS idx_answer_student ON answer_detail USING btree (student_id);
CREATE INDEX IF NOT EXISTS idx_answer_session ON answer_detail USING btree (session_id);

-- wrong_question
CREATE TABLE IF NOT EXISTS wrong_question (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
student_id uuid NOT NULL,
question_id integer NOT NULL,
wrong_count integer NOT NULL DEFAULT 0,
correct_count integer NOT NULL DEFAULT 0,
last_wrong_at timestamp(3) with time zone NULL,
source character varying(16) NOT NULL DEFAULT 'normal',
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT wrong_question_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_wrong_student_question ON wrong_question USING btree (student_id, question_id);
CREATE INDEX IF NOT EXISTS idx_wrong_student_sort ON wrong_question USING btree (student_id, wrong_count DESC, last_wrong_at DESC);
COMMENT ON COLUMN wrong_question.source IS '来源：normal=正常答题产生，import=历史错题导入';

-- wrong_source
CREATE TABLE IF NOT EXISTS wrong_source (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
student_id uuid NOT NULL,
question_id integer NOT NULL,
mode character varying(24) NOT NULL,
wrong_count integer NOT NULL DEFAULT 0,
last_wrong_at timestamp(3) with time zone NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT wrong_source_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_wrong_source_student_question_mode ON wrong_source USING btree (student_id, question_id, mode);
CREATE INDEX IF NOT EXISTS idx_wrong_source_class_question ON wrong_source USING btree (class_id, question_id);
COMMENT ON COLUMN wrong_source.mode IS '该错题发生在哪种模式下：group/word/all/wrong_review/timed';

-- question_report
CREATE TABLE IF NOT EXISTS question_report (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
student_id uuid NOT NULL,
question_id integer NOT NULL,
note character varying(200) NOT NULL DEFAULT '',
status character varying(16) NOT NULL DEFAULT 'pending',
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT question_report_pkey PRIMARY KEY (id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_report_student_question ON question_report USING btree (student_id, question_id);
CREATE INDEX IF NOT EXISTS idx_report_class ON question_report USING btree (class_id, question_id);

-- question_change_log
CREATE TABLE IF NOT EXISTS question_change_log (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
question_id integer NOT NULL,
question_no integer NOT NULL,
group_no integer NOT NULL,
word character varying(16) NOT NULL DEFAULT '',
change_type character varying(16) NOT NULL DEFAULT 'update',
before_stem text NULL,
before_options jsonb NULL,
before_answer text NULL,
before_explain text NULL,
after_stem text NOT NULL,
after_options jsonb NOT NULL,
after_answer text NOT NULL,
after_explain text NOT NULL,
changed_fields text[] NOT NULL DEFAULT '{}'::text[],
reason character varying(500) NOT NULL,
operator_name character varying(64) NOT NULL DEFAULT '管理端',
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT question_change_log_pkey PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_question_change_log_class_question ON question_change_log USING btree (class_id, question_id, _created_at);
CREATE INDEX IF NOT EXISTS idx_question_change_log_class_time ON question_change_log USING btree (class_id, _created_at);

-- leaderboard_reset
CREATE TABLE IF NOT EXISTS leaderboard_reset (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
reset_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
note character varying(255) NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT leaderboard_reset_pkey PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_leaderboard_reset_class_time ON leaderboard_reset USING btree (class_id, reset_at);

-- admin_export_log
CREATE TABLE IF NOT EXISTS admin_export_log (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
kind character varying(32) NOT NULL,
row_count integer NOT NULL DEFAULT 0,
used_at timestamp(3) with time zone NULL,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT admin_export_log_pkey PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_export_log_class_kind ON admin_export_log USING btree (class_id, kind, _created_at DESC);

-- announcement
CREATE TABLE IF NOT EXISTS announcement (
id uuid NOT NULL DEFAULT gen_random_uuid(),
class_id uuid NOT NULL,
title character varying(60) NOT NULL,
body text NOT NULL,
published_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _created_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  _updated_at timestamp(3) with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  _updated_by user_profile DEFAULT (
    CASE
      WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL::user_profile
      ELSE (concat('(', current_setting('app.user_id'::text, true), ')'))::user_profile
    END
  ),
  CONSTRAINT announcement_pkey PRIMARY KEY (id)
);
CREATE INDEX IF NOT EXISTS idx_announcement_class_published ON announcement USING btree (class_id, published_at);

-- 基础数据：班级、分组、题库
BEGIN;

INSERT INTO "study_class" ("id","name","class_code","admin_password","_created_by","_updated_by") VALUES ('11111111-1111-4111-8111-111111111111','文言实词·第四版','CLASS_CODE_PLACEHOLDER','ADMIN_PASSWORD_PLACEHOLDER',NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;

INSERT INTO "question_group" ("id","class_id","group_no","name","word_range","words","_created_by","_updated_by") VALUES
('a5ca9ec7-47c8-573c-a9dc-f1d8dd42e502','11111111-1111-4111-8111-111111111111',1,'第1组','爱~得','{"爱","安","被","倍","本","鄙","兵","病","察","朝","曾","乘","诚","除","辞","从","殆","当","道","得"}'::text[],NULL::user_profile,NULL::user_profile),
('70fb7872-4bf2-5d21-b922-3637704ffd47','11111111-1111-4111-8111-111111111111',2,'第2组','度~间','{"度","非","复","负","盖","故","顾","归","国","何","恨","胡","患","或","疾","及","即","既","假","间"}'::text[],NULL::user_profile,NULL::user_profile),
('3484b99a-1704-576c-a912-ea2dbb311346','11111111-1111-4111-8111-111111111111',3,'第3组','见~劝','{"见","解","就","举","绝","堪","克","类","怜","弥","莫","乃","内","期","奇","迁","请","穷","去","劝"}'::text[],NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question_group" ("id","class_id","group_no","name","word_range","words","_created_by","_updated_by") VALUES
('658f7f2c-f446-58ac-abcd-45525c7b1218','11111111-1111-4111-8111-111111111111',4,'第4组','却~汤','{"却","如","若","善","少","涉","胜","识","使","是","适","书","孰","属","数","率","说","私","素","汤"}'::text[],NULL::user_profile,NULL::user_profile),
('5e2b824f-aa78-57e3-a66a-0bf0cd75082d','11111111-1111-4111-8111-111111111111',5,'第5组','涕~遗','{"涕","徒","亡","望","恶","微","悉","相","谢","信","兴","行","幸","修","徐","许","阳","要","宜","遗"}'::text[],NULL::user_profile,NULL::user_profile),
('3950b3cb-10be-5897-8995-dd64aafec2e3','11111111-1111-4111-8111-111111111111',6,'第6组','贻~黜','{"贻","易","阴","右","再","造","贼","知","致","质","治","诸","逐","族","卒","走","左","坐","陟","黜"}'::text[],NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;

INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(1,'11111111-1111-4111-8111-111111111111','爱',1,'「爱其子，择师而教之」（韩愈《师说》）中「爱」的正确释义是？','["疼爱，爱护", "喜欢，爱好", "吝惜", "同情，怜惜"]'::jsonb,4,'疼爱，爱护','句意为：疼爱自己的孩子，选择老师来教导他。此处「爱」作疼爱、爱护讲。','choice',false,NULL::user_profile,NULL::user_profile),
(2,'11111111-1111-4111-8111-111111111111','爱',1,'「秦爱纷奢，人亦念其家」（杜牧《阿房宫赋》）中「爱」的正确释义是？','["疼爱，爱护", "喜欢，爱好", "吝惜", "同“薆”，隐藏"]'::jsonb,4,'喜欢，爱好','句意为：秦始皇喜爱繁华奢侈，别人也顾念自己的家。此处「爱」作喜欢、爱好讲。','choice',false,NULL::user_profile,NULL::user_profile),
(3,'11111111-1111-4111-8111-111111111111','爱',1,'「不爱珍器重宝肥饶之地，以致天下之士」（贾谊《过秦论》）中「爱」的正确释义是？','["疼爱，爱护", "喜欢，爱好", "吝惜", "喜爱，深爱"]'::jsonb,4,'吝惜','句意为：不吝惜珍贵的器物、贵重的宝物和肥沃富饶的土地，用来招纳天下的贤士。此处「爱」作吝惜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(4,'11111111-1111-4111-8111-111111111111','爱',1,'「齐国虽褊小，吾何爱一牛」（《齐桓晋文之事》）中「爱」的正确释义是？','["疼爱，爱护", "吝惜", "同情，怜惜", "喜爱，深爱"]'::jsonb,4,'同情，怜惜','句意为：齐国虽然狭小，我怎么会怜惜一头牛呢？此处「爱」作同情、怜惜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(5,'11111111-1111-4111-8111-111111111111','爱',1,'「吾至爱汝，即此爱汝一念」（林觉民《与妻书》）中「爱」的正确释义是？','["疼爱，爱护", "喜欢，爱好", "吝惜", "喜爱，深爱"]'::jsonb,4,'喜爱，深爱','句意为：我非常爱你，就是这爱你的念头。此处「爱」作喜爱、深爱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(6,'11111111-1111-4111-8111-111111111111','爱',1,'「爱而不见，搔首踟蹰」（《诗经·静女》）中「爱」的正确释义是？','["疼爱，爱护", "同“薆”，隐藏", "吝惜", "喜爱，深爱"]'::jsonb,4,'同“薆”，隐藏','句意为：（她）躲藏起来不露面，（我）挠着头徘徊犹豫。此处「爱」同“薆”，作隐藏讲。','choice',false,NULL::user_profile,NULL::user_profile),
(7,'11111111-1111-4111-8111-111111111111','爱',1,'「三五之夜，明月半墙，桂影斑驳，风移影动，珊珊可爱」（归有光《项脊轩志》）中「爱」的正确释义是？','["疼爱，爱护", "喜欢，爱好", "可爱", "喜爱，深爱"]'::jsonb,4,'可爱','句意为：十五的夜晚，明月照在半截墙上，桂树的影子错落有致，风吹影动，美好可爱。此处「爱」作可爱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(8,'11111111-1111-4111-8111-111111111111','安',1,'「审容膝之易安」（陶渊明《归去来兮辞并序》）中「安」的正确释义是？','["安宁，安适", "安抚，抚慰", "哪里，什么地方", "安身"]'::jsonb,4,'安宁，安适','句意为：深知这狭小之地容易使我心安。此处「安」作安宁、安适讲。','choice',false,NULL::user_profile,NULL::user_profile),
(9,'11111111-1111-4111-8111-111111111111','安',1,'「时时为安慰，久久莫相忘」（《孔雀东南飞并序》）中「安」的正确释义是？','["安宁，安适", "安抚，抚慰", "哪里，什么地方", "安逸"]'::jsonb,4,'安抚，抚慰','句意为：时时用这些来安慰自己，永远不要忘记我。此处「安」作安抚、抚慰讲。','choice',false,NULL::user_profile,NULL::user_profile),
(10,'11111111-1111-4111-8111-111111111111','安',1,'「沛公安在」（司马迁《鸿门宴》）中「安」的正确释义是？','["安宁，安适", "安抚，抚慰", "哪里，什么地方", "安身"]'::jsonb,4,'哪里，什么地方','句意为：沛公在哪里？此处「安」作哪里、什么地方讲。','choice',false,NULL::user_profile,NULL::user_profile),
(11,'11111111-1111-4111-8111-111111111111','安',1,'「衣食所安」（《曹刿论战》）中「安」的正确释义是？','["安宁，安适", "安抚，抚慰", "哪里，什么地方", "安身"]'::jsonb,4,'安身','句意为：衣食这类用来安身的东西。此处「安」作安身讲。','choice',false,NULL::user_profile,NULL::user_profile),
(12,'11111111-1111-4111-8111-111111111111','安',1,'「不念居安思危，戒奢以俭」（魏征《谏太宗十思疏》）中「安」的正确释义是？','["安宁，安适", "安逸", "哪里，什么地方", "安身"]'::jsonb,4,'安逸','句意为：不在安逸的环境中想着危难，戒奢侈而行节俭。此处「安」作安逸讲。','choice',false,NULL::user_profile,NULL::user_profile),
(13,'11111111-1111-4111-8111-111111111111','安',1,'「安见方六七十如五六十而非邦也者」（《子路、曾皙、冉有、公西华侍坐》）中「安」的正确释义是？','["安宁，安适", "怎么", "哪里，什么地方", "安身"]'::jsonb,4,'怎么','句意为：怎么见得方圆六七十里或五六十里的地方就不是国家呢？此处「安」作怎么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(14,'11111111-1111-4111-8111-111111111111','被',1,'「仍更被驱遣，何言复来还」（《孔雀东南飞并序》）中「被」的正确释义是？','["表被动", "同“披”，穿", "覆盖，遮盖", "同“披”，披散"]'::jsonb,4,'表被动','句意为：终究还是被驱赶，还说什么再回来呢？此处「被」表被动。','choice',false,NULL::user_profile,NULL::user_profile),
(15,'11111111-1111-4111-8111-111111111111','被',1,'「公退之暇，被鹤氅衣」（王禹偁《黄冈竹楼记》）中「被」的正确释义是？','["表被动", "同“披”，穿", "覆盖，遮盖", "同“披”，披散"]'::jsonb,4,'同“披”，穿','句意为：公务办完后的空闲时间，披着鹤氅衣。此处「被」同“披”，作穿讲。','choice',false,NULL::user_profile,NULL::user_profile),
(16,'11111111-1111-4111-8111-111111111111','被',1,'「成归，闻妻言，如被冰雪」（蒲松龄《促织》）中「被」的正确释义是？','["表被动", "同“披”，穿", "覆盖，遮盖", "同“披”，披散"]'::jsonb,4,'覆盖，遮盖','句意为：成名回家，听了妻子的话，好像被冰雪覆盖一样。此处「被」作覆盖、遮盖讲。','choice',false,NULL::user_profile,NULL::user_profile),
(17,'11111111-1111-4111-8111-111111111111','被',1,'「屈原至于江滨，被发行吟泽畔」（司马迁《屈原列传》）中「被」的正确释义是？','["表被动", "同“披”，穿", "覆盖，遮盖", "同“披”，披散"]'::jsonb,4,'同“披”，披散','句意为：屈原来到江边，披散着头发在水边边走边吟唱。此处「被」同“披”，作披散讲。','choice',false,NULL::user_profile,NULL::user_profile),
(18,'11111111-1111-4111-8111-111111111111','被',1,'「妆成每被秋娘妒」（白居易《琵琶行并序》）中「被」的正确释义是？','["表被动", "同“披”，穿", "覆盖，遮盖", "同“披”，披散"]'::jsonb,4,'表被动','句意为：梳妆打扮后常常被秋娘嫉妒。此处「被」表被动。','choice',false,NULL::user_profile,NULL::user_profile),
(19,'11111111-1111-4111-8111-111111111111','倍',1,'「愿伯具言臣之不敢倍德也」（司马迁《鸿门宴》）中「倍」的正确释义是？','["同“背”，背弃、违背", "倍数"]'::jsonb,2,'同“背”，背弃、违背','句意为：希望您详细说明我不敢背弃恩德。此处「倍」同“背”，作背弃、违背讲。','choice',false,NULL::user_profile,NULL::user_profile),
(20,'11111111-1111-4111-8111-111111111111','倍',1,'「其实百倍」（苏洵《六国论》）中「倍」的正确释义是？','["同“背”，背弃、违背", "倍数"]'::jsonb,2,'倍数','句意为：它实际上（得到的土地）是（贿赂的）百倍。此处「倍」作倍数讲。','choice',false,NULL::user_profile,NULL::user_profile),
(21,'11111111-1111-4111-8111-111111111111','本',1,'「抑本其成败之迹」（欧阳修《五代史伶官传序》）中「本」的正确释义是？','["推究", "本来", "根本，指王道仁政", "树根"]'::jsonb,4,'推究','句意为：或者推究他成功与失败的事迹。此处「本」作推究讲。','choice',false,NULL::user_profile,NULL::user_profile),
(22,'11111111-1111-4111-8111-111111111111','本',1,'「本自无教训，兼愧贵家子」（《孔雀东南飞并序》）中「本」的正确释义是？','["推究", "本来", "根本，指王道仁政", "树根"]'::jsonb,4,'本来','句意为：我本来就没有受过好的教养，又很惭愧配不上贵家公子。此处「本」作本来讲。','choice',false,NULL::user_profile,NULL::user_profile),
(23,'11111111-1111-4111-8111-111111111111','本',1,'「盖亦反其本矣」（《齐桓晋文之事》）中「本」的正确释义是？','["推究", "本来", "根本，指王道仁政", "树根"]'::jsonb,4,'根本，指王道仁政','句意为：为什么不回到根本上来呢？此处「本」作根本，指王道仁政讲。','choice',false,NULL::user_profile,NULL::user_profile),
(24,'11111111-1111-4111-8111-111111111111','本',1,'「凡植木之性，其本欲舒」（柳宗元《种树郭橐驼传》）中「本」的正确释义是？','["推究", "本来", "根本，指王道仁政", "树根"]'::jsonb,4,'树根','句意为：大凡种树的规律，它的树根要舒展。此处「本」作树根讲。','choice',false,NULL::user_profile,NULL::user_profile),
(25,'11111111-1111-4111-8111-111111111111','鄙',1,'「越国以鄙远，君知其难也」（《烛之武退秦师》）中「鄙」的正确释义是？','["把……当作边邑", "谦辞，我", "轻贱", "见识短浅"]'::jsonb,4,'把……当作边邑','句意为：越过别国而把远地当作边邑，您知道这是困难的。此处「鄙」作把……当作边邑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(26,'11111111-1111-4111-8111-111111111111','鄙',1,'「敢竭鄙怀，恭疏短引」（王勃《滕王阁序》）中「鄙」的正确释义是？','["把……当作边邑", "谦辞，我", "轻贱", "见识短浅"]'::jsonb,4,'谦辞，我','句意为：冒昧地竭尽我微薄的心意，恭敬地写下这篇短序。此处「鄙」作谦辞，我讲。','choice',false,NULL::user_profile,NULL::user_profile),
(27,'11111111-1111-4111-8111-111111111111','鄙',1,'「人贱物亦鄙」（《孔雀东南飞并序》）中「鄙」的正确释义是？','["把……当作边邑", "谦辞，我", "轻贱", "见识短浅"]'::jsonb,4,'轻贱','句意为：人地位低贱，东西也轻贱。此处「鄙」作轻贱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(28,'11111111-1111-4111-8111-111111111111','鄙',1,'「肉食者鄙，未能远谋」（《曹刿论战》）中「鄙」的正确释义是？','["把……当作边邑", "谦辞，我", "轻贱", "见识短浅"]'::jsonb,4,'见识短浅','句意为：当权的人见识短浅，不能深谋远虑。此处「鄙」作见识短浅讲。','choice',false,NULL::user_profile,NULL::user_profile),
(29,'11111111-1111-4111-8111-111111111111','兵',1,'「六国破灭，非兵不利」（苏洵《六国论》）中「兵」的正确释义是？','["兵器", "军队", "战争，战事", "士兵"]'::jsonb,4,'兵器','句意为：六国灭亡，不是因为兵器不锋利。此处「兵」作兵器讲。','choice',false,NULL::user_profile,NULL::user_profile),
(30,'11111111-1111-4111-8111-111111111111','兵',1,'「起视四境，而秦兵又至矣」（苏洵《六国论》）中「兵」的正确释义是？','["兵器", "军队", "战争，战事", "士兵"]'::jsonb,4,'军队','句意为：起来看看四周边境，秦国的军队又来了。此处「兵」作军队讲。','choice',false,NULL::user_profile,NULL::user_profile),
(31,'11111111-1111-4111-8111-111111111111','兵',1,'「废池乔木，犹厌言兵」（姜夔《扬州慢》）中「兵」的正确释义是？','["兵器", "军队", "战争，战事", "士兵"]'::jsonb,4,'战争，战事','句意为：废弃的城池和古老的大树，还厌恶谈论战争。此处「兵」作战争、战事讲。','choice',false,NULL::user_profile,NULL::user_profile),
(32,'11111111-1111-4111-8111-111111111111','兵',1,'「行军用兵之道，非及向时之士也」（贾谊《过秦论》）中「兵」的正确释义是？','["兵器", "军队", "战争，战事", "士兵"]'::jsonb,4,'士兵','句意为：行军用兵的方法，也比不上先前的谋士。此处「兵」作士兵讲。','choice',false,NULL::user_profile,NULL::user_profile),
(33,'11111111-1111-4111-8111-111111111111','兵',1,'「收天下之兵，聚之咸阳」（贾谊《过秦论》）中「兵」的正确释义是？','["兵器", "军队", "战争，战事", "士兵"]'::jsonb,4,'兵器','句意为：收缴天下的兵器，集中到咸阳。此处「兵」作兵器讲。','choice',false,NULL::user_profile,NULL::user_profile),
(34,'11111111-1111-4111-8111-111111111111','病',1,'「三岁余，王病」（班固《苏武传》）中「病」的正确释义是？','["生病", "担心，忧虑", "感到痛苦", "使……成病态"]'::jsonb,4,'生病','句意为：过了三年多，单于生病了。此处「病」作生病讲。','choice',false,NULL::user_profile,NULL::user_profile),
(35,'11111111-1111-4111-8111-111111111111','病',1,'「君子病无能焉，不病人之不己知也」（《论语》）中「病」的正确释义是？','["生病", "担心，忧虑", "感到痛苦", "困苦不堪"]'::jsonb,4,'担心，忧虑','句意为：君子担心自己没有能力，不担心别人不了解自己。此处「病」作担心、忧虑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(36,'11111111-1111-4111-8111-111111111111','病',1,'「饥冻虽切，违己交病」（陶渊明《归去来兮辞并序》）中「病」的正确释义是？','["生病", "担心，忧虑", "感到痛苦", "使……成病态"]'::jsonb,4,'感到痛苦','句意为：饥寒虽然急迫，但违背自己的意志更使我感到痛苦。此处「病」作感到痛苦讲。','choice',false,NULL::user_profile,NULL::user_profile),
(37,'11111111-1111-4111-8111-111111111111','病',1,'「以夭梅、病梅为业以求钱也」（龚自珍《病梅馆记》）中「病」的正确释义是？','["生病", "担心，忧虑", "感到痛苦", "使……成病态"]'::jsonb,4,'使……成病态','句意为：把弄弯梅树、使梅树成病态作为职业来赚钱。此处「病」作使……成病态讲。','choice',false,NULL::user_profile,NULL::user_profile),
(38,'11111111-1111-4111-8111-111111111111','病',1,'「向吾不为斯役，则久已病矣」（柳宗元《捕蛇者说》）中「病」的正确释义是？','["生病", "担心，忧虑", "困苦不堪", "使……成病态"]'::jsonb,4,'困苦不堪','句意为：假使我不干这个差使，早就困苦不堪了。此处「病」作困苦不堪讲。','choice',false,NULL::user_profile,NULL::user_profile),
(39,'11111111-1111-4111-8111-111111111111','察',1,'「终不察夫民心」（屈原《离骚（节选）》）中「察」的正确释义是？','["体察", "考察后予以推荐", "明察，了解清楚", "观察"]'::jsonb,4,'体察','句意为：始终不能体察人民的心意。此处「察」作体察讲。','choice',false,NULL::user_profile,NULL::user_profile),
(40,'11111111-1111-4111-8111-111111111111','察',1,'「前太守臣逵察臣孝廉」（李密《陈情表》）中「察」的正确释义是？','["体察", "考察后予以推荐", "明察，了解清楚", "观察"]'::jsonb,4,'考察后予以推荐','句意为：从前太守逵考察后推荐我为孝廉。此处「察」作考察后予以推荐讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(41,'11111111-1111-4111-8111-111111111111','察',1,'「悔相道之不察兮」（屈原《离骚（节选）》）中「察」的正确释义是？','["体察", "考察后予以推荐", "明察，了解清楚", "观察"]'::jsonb,4,'明察，了解清楚','句意为：后悔选择道路时没有看清楚。此处「察」作明察、了解清楚讲。','choice',false,NULL::user_profile,NULL::user_profile),
(42,'11111111-1111-4111-8111-111111111111','察',1,'「徐而察之，则山下皆石穴罅」（苏轼《石钟山记》）中「察」的正确释义是？','["体察", "考察后予以推荐", "明察，了解清楚", "观察"]'::jsonb,4,'观察','句意为：慢慢地观察，原来山下都是石洞和裂缝。此处「察」作观察讲。','choice',false,NULL::user_profile,NULL::user_profile),
(43,'11111111-1111-4111-8111-111111111111','察',1,'「人又谁能以身之察察」（司马迁《屈原列传》）中「察」的正确释义是？','["体察", "洁净的样子", "明察，了解清楚", "观察"]'::jsonb,4,'洁净的样子','句意为：一个人谁又能用自己洁净的身体。此处「察察」作洁净的样子讲。','choice',false,NULL::user_profile,NULL::user_profile),
(44,'11111111-1111-4111-8111-111111111111','察',1,'「小大之狱，虽不能察，必以情」（《曹刿论战》）中「察」的正确释义是？','["体察", "考察后予以推荐", "了解，明察", "观察"]'::jsonb,4,'了解，明察','句意为：大大小小的案件，虽然不能一一明察，但一定根据实情处理。此处「察」作了解、明察讲。','choice',false,NULL::user_profile,NULL::user_profile),
(45,'11111111-1111-4111-8111-111111111111','察',1,'「明足以察秋毫之末，而不见舆薪」（《齐桓晋文之事》）中「察」的正确释义是？','["体察", "考察后予以推荐", "明察，了解清楚", "看清楚"]'::jsonb,4,'看清楚','句意为：视力足够看清楚秋天鸟兽新长的细毛的尖端，却看不见一车柴草。此处「察」作看清楚讲。','choice',false,NULL::user_profile,NULL::user_profile),
(46,'11111111-1111-4111-8111-111111111111','朝',1,'「序八州而朝同列」（贾谊《过秦论》）中「朝」的正确释义是？','["使……朝见、朝拜", "朝代", "朝廷", "早晨"]'::jsonb,4,'使……朝见、朝拜','句意为：统辖八州而使同列的诸侯来朝拜。此处「朝」作使……朝见、朝拜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(47,'11111111-1111-4111-8111-111111111111','朝',1,'「两朝开济老臣心」（杜甫《蜀相》）中「朝」的正确释义是？','["使……朝见、朝拜", "朝代", "朝廷", "早晨"]'::jsonb,4,'朝代','句意为：辅佐两朝开国与继业忠诚满腔。此处「朝」作朝代讲。','choice',false,NULL::user_profile,NULL::user_profile),
(48,'11111111-1111-4111-8111-111111111111','朝',1,'「逮奉圣朝，沐浴清化」（李密《陈情表》）中「朝」的正确释义是？','["使……朝见、朝拜", "朝代", "朝廷", "早晨"]'::jsonb,4,'朝廷','句意为：到了晋朝建立，我蒙受着清明的政治教化。此处「朝」作朝廷讲。','choice',false,NULL::user_profile,NULL::user_profile),
(49,'11111111-1111-4111-8111-111111111111','朝',1,'「朝济而夕设版焉」（《烛之武退秦师》）中「朝」的正确释义是？','["使……朝见、朝拜", "朝代", "朝廷", "早晨"]'::jsonb,4,'早晨','句意为：早晨渡过黄河，晚上就修筑防御工事。此处「朝」作早晨讲。','choice',false,NULL::user_profile,NULL::user_profile),
(50,'11111111-1111-4111-8111-111111111111','朝',1,'「此吾祖太常公宣德间执此以朝」（归有光《项脊轩志》）中「朝」的正确释义是？','["使……朝见、朝拜", "上朝", "朝廷", "早晨"]'::jsonb,4,'上朝','句意为：这是我的祖父太常公宣德年间拿着它去上朝用的。此处「朝」作上朝讲。','choice',false,NULL::user_profile,NULL::user_profile),
(51,'11111111-1111-4111-8111-111111111111','曾',1,'「臣侍汤药，未曾废离」（李密《陈情表》）中「曾」的正确释义是？','["曾经", "竟、简直", "通“增”，增加"]'::jsonb,3,'曾经','句意为：我侍奉汤药，从来没有停止和离开过。此处「曾」作曾经讲。','choice',false,NULL::user_profile,NULL::user_profile),
(52,'11111111-1111-4111-8111-111111111111','曾',1,'「则天地曾不能以一瞬」（苏轼《赤壁赋》）中「曾」的正确释义是？','["曾经", "竟、简直", "通“增”，增加"]'::jsonb,3,'竟、简直','句意为：那么天地间的一切事物，竟然连一眨眼的工夫都不停止。此处「曾」作竟、简直讲。','choice',false,NULL::user_profile,NULL::user_profile),
(53,'11111111-1111-4111-8111-111111111111','曾',1,'「所以动心忍性，曾益其所不能」（《生于忧患，死于安乐》）中「曾」的正确释义是？','["曾经", "竟、简直", "通“增”，增加"]'::jsonb,3,'通“增”，增加','句意为：用来使他的心受到震撼，使他的性格坚忍起来，增加他所不具备的能力。此处「曾」通“增”，作增加讲。','choice',false,NULL::user_profile,NULL::user_profile),
(54,'11111111-1111-4111-8111-111111111111','乘',1,'「因利乘便，宰割天下」（贾谊《过秦论》）中「乘」的正确释义是？','["趁着，凭借", "骑，乘坐", "登上", "顺随"]'::jsonb,4,'趁着，凭借','句意为：凭借有利的形势，分割天下。此处「乘」作趁着、凭借讲。','choice',false,NULL::user_profile,NULL::user_profile),
(55,'11111111-1111-4111-8111-111111111111','乘',1,'「乘纤离之马，建翠凤之旗」（李斯《谏逐客书》）中「乘」的正确释义是？','["趁着，凭借", "骑，乘坐", "登上", "顺随"]'::jsonb,4,'骑，乘坐','句意为：乘坐纤离马，树立翠凤旗。此处「乘」作骑、乘坐讲。','choice',false,NULL::user_profile,NULL::user_profile),
(56,'11111111-1111-4111-8111-111111111111','乘',1,'「乘彼垝垣」（《氓》）中「乘」的正确释义是？','["趁着，凭借", "骑，乘坐", "登上", "顺随"]'::jsonb,4,'登上','句意为：登上那倒塌的墙。此处「乘」作登上讲。','choice',false,NULL::user_profile,NULL::user_profile),
(57,'11111111-1111-4111-8111-111111111111','乘',1,'「聊乘化以归尽」（陶渊明《归去来兮辞并序》）中「乘」的正确释义是？','["趁着，凭借", "骑，乘坐", "登上", "顺随"]'::jsonb,4,'顺随','句意为：姑且顺随自然的变化，度到生命的尽头。此处「乘」作顺随讲。','choice',false,NULL::user_profile,NULL::user_profile),
(58,'11111111-1111-4111-8111-111111111111','乘',1,'「千乘之国，摄乎大国之间」（《子路、曾皙、冉有、公西华侍坐》）中「乘」的正确释义是？','["趁着，凭借", "古时一车四马为一乘", "登上", "顺随"]'::jsonb,4,'古时一车四马为一乘','句意为：拥有一千辆兵车的国家，夹在大国之间。此处「乘」作古时一车四马为一乘讲。','choice',false,NULL::user_profile,NULL::user_profile),
(59,'11111111-1111-4111-8111-111111111111','乘',1,'「自京师乘风雪……至于泰安」（姚鼐《登泰山记》）中「乘」的正确释义是？','["冒着", "骑，乘坐", "登上", "顺随"]'::jsonb,4,'冒着','句意为：从京城冒着风雪……到达泰安。此处「乘」作冒着讲。','choice',false,NULL::user_profile,NULL::user_profile),
(60,'11111111-1111-4111-8111-111111111111','乘',1,'「独与迈乘小舟至绝壁下」（苏轼《石钟山记》）中「乘」的正确释义是？','["趁着，凭借", "驾，乘坐", "登上", "顺随"]'::jsonb,4,'驾，乘坐','句意为：我单独和苏迈坐着小船到断壁下面。此处「乘」作驾、乘坐讲。','choice',false,NULL::user_profile,NULL::user_profile),
(61,'11111111-1111-4111-8111-111111111111','乘',1,'「然秦以区区之地，致万乘之势」（贾谊《过秦论》）中「乘」的正确释义是？','["趁着，凭借", "古时一车四马为一乘", "登上", "顺随"]'::jsonb,4,'古时一车四马为一乘','句意为：然而秦凭借着它的小小的地方，发展到兵车万乘的国势。此处「乘」作古时一车四马为一乘讲。','choice',false,NULL::user_profile,NULL::user_profile),
(62,'11111111-1111-4111-8111-111111111111','诚',1,'「吾诚愿与汝相守以死」（林觉民《与妻书》）中「诚」的正确释义是？','["诚心，诚意", "实在，的确", "果真，如果"]'::jsonb,3,'诚心，诚意','句意为：我确实愿意和你相依为命直到老死。此处「诚」作诚心、诚意讲。','choice',false,NULL::user_profile,NULL::user_profile),
(63,'11111111-1111-4111-8111-111111111111','诚',1,'「战败而亡，诚不得已」（苏洵《六国论》）中「诚」的正确释义是？','["诚心，诚意", "实在，的确", "果真，如果", "诚心诚意"]'::jsonb,4,'实在，的确','句意为：战败而亡国，实在是不得已的事。此处「诚」作实在、的确讲。','choice',false,NULL::user_profile,NULL::user_profile),
(64,'11111111-1111-4111-8111-111111111111','诚',1,'「今将军诚能命猛将统兵数万」（司马光《赤壁之战》）中「诚」的正确释义是？','["诚心，诚意", "实在，的确", "果真，如果", "诚心诚意"]'::jsonb,4,'果真，如果','句意为：现在将军如果真能命令猛将统领几万军队。此处「诚」作果真、如果讲。','choice',false,NULL::user_profile,NULL::user_profile),
(65,'11111111-1111-4111-8111-111111111111','诚',1,'「帝感其诚，命夸娥氏二子负二山」（《愚公移山》）中「诚」的正确释义是？','["实在，的确", "果真，如果", "诚心诚意"]'::jsonb,3,'诚心诚意','句意为：天帝被他的诚心诚意所感动，命令夸娥氏的两个儿子背走了那两座山。此处「诚」作诚心诚意讲。','choice',false,NULL::user_profile,NULL::user_profile),
(66,'11111111-1111-4111-8111-111111111111','诚',1,'「臣诚知不如徐公美」（《邹忌讽齐王纳谏》）中「诚」的正确释义是？','["诚心，诚意", "的确，确实", "果真，如果", "诚心诚意"]'::jsonb,4,'的确，确实','句意为：我确实知道自己不如徐公美。此处「诚」作的确、确实讲。','choice',false,NULL::user_profile,NULL::user_profile),
(67,'11111111-1111-4111-8111-111111111111','除',1,'「扶辇下除，触柱折辕」（班固《苏武传》）中「除」的正确释义是？','["殿阶", "清除，去掉", "授予官职"]'::jsonb,3,'殿阶','句意为：扶着车辇下殿阶，撞到柱子折断了车辕。此处「除」作殿阶讲。','choice',false,NULL::user_profile,NULL::user_profile),
(68,'11111111-1111-4111-8111-111111111111','除',1,'「举先王之政，以兴利除弊」（王安石《答司马谏议书》）中「除」的正确释义是？','["殿阶", "清除，去掉", "授予官职"]'::jsonb,3,'清除，去掉','句意为：实行先王的政治，来兴办有利的事业，消除弊病。此处「除」作清除、去掉讲。','choice',false,NULL::user_profile,NULL::user_profile),
(69,'11111111-1111-4111-8111-111111111111','除',1,'「寻蒙国恩，除臣洗马」（李密《陈情表》）中「除」的正确释义是？','["殿阶", "清除，去掉", "授予官职"]'::jsonb,3,'授予官职','句意为：不久又蒙受国家恩命，任命我为太子洗马。此处「除」作授予官职讲。','choice',false,NULL::user_profile,NULL::user_profile),
(70,'11111111-1111-4111-8111-111111111111','辞',1,'「辞楼下殿，辇来于秦」（杜牧《阿房宫赋》）中「辞」的正确释义是？','["告别，离开", "推辞", "古代文体", "计较"]'::jsonb,4,'告别，离开','句意为：辞别六国的楼阁宫殿，乘辇车来到秦国。此处「辞」作告别、离开讲。','choice',false,NULL::user_profile,NULL::user_profile),
(71,'11111111-1111-4111-8111-111111111111','辞',1,'「臣死且不避，卮酒安足辞」（司马迁《鸿门宴》）中「辞」的正确释义是？','["告别，离开", "推辞", "古代文体", "计较"]'::jsonb,4,'推辞','句意为：我死尚且不躲避，一杯酒哪里值得推辞。此处「辞」作推辞讲。','choice',false,NULL::user_profile,NULL::user_profile),
(72,'11111111-1111-4111-8111-111111111111','辞',1,'「今者出，未辞也，为之奈何」（司马迁《鸿门宴》）中「辞」的正确释义是？','["告别，辞别", "推辞", "古代文体", "计较"]'::jsonb,4,'告别，辞别','句意为：现在出来，还没有告辞，这该怎么办？此处「辞」作告别、辞别讲。','choice',false,NULL::user_profile,NULL::user_profile),
(73,'11111111-1111-4111-8111-111111111111','辞',1,'「《归去来兮辞并序》」（陶渊明）中「辞」的正确释义是？','["告别，离开", "推辞", "古代文体", "计较"]'::jsonb,4,'古代文体','「辞」是古代的一种文体，常用于抒情。','choice',false,NULL::user_profile,NULL::user_profile),
(74,'11111111-1111-4111-8111-111111111111','辞',1,'「大礼不辞小让」（司马迁《鸿门宴》）中「辞」的正确释义是？','["告别，离开", "推辞", "古代文体", "计较"]'::jsonb,4,'计较','句意为：讲大礼不必计较小的谦让。此处「辞」作计较讲。','choice',false,NULL::user_profile,NULL::user_profile),
(75,'11111111-1111-4111-8111-111111111111','从',1,'「张良是时从沛公」（司马迁《鸿门宴》）中「从」的正确释义是？','["跟随，跟从", "依顺，听从", "参加", "通“纵”，合纵"]'::jsonb,4,'跟随，跟从','句意为：张良这时正跟随着刘邦。此处「从」作跟随、跟从讲。','choice',false,NULL::user_profile,NULL::user_profile),
(76,'11111111-1111-4111-8111-111111111111','从',1,'「吾已失恩义，会不相从许」（《孔雀东南飞并序》）中「从」的正确释义是？','["跟随，跟从", "依顺，听从", "参加", "通“纵”，合纵"]'::jsonb,4,'依顺，听从','句意为：我已经对她没有情义了，决不会答应你。此处「从」作依顺、听从讲。','choice',false,NULL::user_profile,NULL::user_profile),
(77,'11111111-1111-4111-8111-111111111111','从',1,'「弟走从军阿姨死」（白居易《琵琶行并序》）中「从」的正确释义是？','["跟随，跟从", "依顺，听从", "参加", "通“纵”，合纵"]'::jsonb,4,'参加','句意为：弟弟参军去了，阿姨也去世了。此处「从」作参加讲。','choice',false,NULL::user_profile,NULL::user_profile),
(78,'11111111-1111-4111-8111-111111111111','从',1,'「于是从散约败，争割地而赂秦」（贾谊《过秦论》）中「从」的正确释义是？','["跟随，跟从", "依顺，听从", "参加", "通“纵”，合纵"]'::jsonb,4,'通“纵”，合纵','句意为：于是合纵解散，盟约失效，争着割地去贿赂秦国。此处「从」通“纵”，作合纵讲。','choice',false,NULL::user_profile,NULL::user_profile),
(79,'11111111-1111-4111-8111-111111111111','从',1,'「樊哙从良坐」（司马迁《鸿门宴》）中「从」的正确释义是？','["靠着，挨着", "依顺，听从", "参加", "介词，自，由"]'::jsonb,4,'靠着，挨着','句意为：樊哙挨着张良坐下。此处「从」作靠着、挨着讲。','choice',false,NULL::user_profile,NULL::user_profile),
(80,'11111111-1111-4111-8111-111111111111','从',1,'「从郦山下，道芷阳间行」（司马迁《鸿门宴》）中「从」的正确释义是？','["靠着，挨着", "依顺，听从", "参加", "介词，自，由"]'::jsonb,4,'介词，自，由','句意为：从郦山脚下，取道芷阳从小路走。此处「从」作介词，自、由讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(81,'11111111-1111-4111-8111-111111111111','从',1,'「臣从其计，大王亦幸赦臣」（《廉颇蔺相如列传》）中「从」的正确释义是？','["靠着，挨着", "听从", "参加", "介词，自，由"]'::jsonb,4,'听从','句意为：我听从了他的计策，大王也幸好赦免了我。此处「从」作听从讲。','choice',false,NULL::user_profile,NULL::user_profile),
(82,'11111111-1111-4111-8111-111111111111','殆',1,'「思而不学则殆」（《论语十二章》）中「殆」的正确释义是？','["疑惑", "几乎，将近", "恐怕，大概", "危险"]'::jsonb,4,'疑惑','句意为：只是思考却不学习就会疑惑。此处「殆」作疑惑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(83,'11111111-1111-4111-8111-111111111111','殆',1,'「且燕赵处秦革灭殆尽之际」（苏洵《六国论》）中「殆」的正确释义是？','["疑惑", "几乎，将近", "恐怕，大概", "危险"]'::jsonb,4,'几乎，将近','句意为：况且燕赵两国正处在秦国把其他国家快要消灭干净的时候。此处「殆」作几乎、将近讲。','choice',false,NULL::user_profile,NULL::user_profile),
(84,'11111111-1111-4111-8111-111111111111','殆',1,'「殆有甚焉」（《齐桓晋文之事》）中「殆」的正确释义是？','["疑惑", "几乎，将近", "恐怕，大概", "危险"]'::jsonb,4,'恐怕，大概','句意为：恐怕比这更严重呢。此处「殆」作恐怕、大概讲。','choice',false,NULL::user_profile,NULL::user_profile),
(85,'11111111-1111-4111-8111-111111111111','殆',1,'「吾非至于子之门，则殆矣」（《庄子·秋水》）中「殆」的正确释义是？','["疑惑", "几乎，将近", "恐怕，大概", "危险"]'::jsonb,4,'危险','句意为：我如果不是来到您的门前，就危险了。此处「殆」作危险讲。','choice',false,NULL::user_profile,NULL::user_profile),
(86,'11111111-1111-4111-8111-111111111111','殆',1,'「郦元之所见闻，殆与余同，而言之不详」（苏轼《石钟山记》）中「殆」的正确释义是？','["疑惑", "几乎，将近", "大概", "危险"]'::jsonb,4,'大概','句意为：郦道元的所见所闻，大概和我一样，但是说得不详细。此处「殆」作大概讲。','choice',false,NULL::user_profile,NULL::user_profile),
(87,'11111111-1111-4111-8111-111111111111','当',1,'「木兰当户织」（《木兰诗》）中「当」的正确释义是？','["对着，面对", "担当，担任", "假使，如果", "抵挡，对等"]'::jsonb,4,'对着，面对','句意为：木兰对着门织布。此处「当」作对着、面对讲。','choice',false,NULL::user_profile,NULL::user_profile),
(88,'11111111-1111-4111-8111-111111111111','当',1,'「猥以微贱，当侍东宫」（李密《陈情表》）中「当」的正确释义是？','["对着，面对", "担当，担任", "假使，如果", "抵挡，对等"]'::jsonb,4,'担当，担任','句意为：我凭借卑微低贱的身份，担当侍奉太子的职务。此处「当」作担当、担任讲。','choice',false,NULL::user_profile,NULL::user_profile),
(89,'11111111-1111-4111-8111-111111111111','当',1,'「当与秦相较，或未易量」（苏洵《六国论》）中「当」的正确释义是？','["对着，面对", "担当，担任", "假使，如果", "抵挡，对等"]'::jsonb,4,'假使，如果','句意为：如果与秦国较量，也许还不容易估量呢。此处「当」作假使、如果讲。','choice',false,NULL::user_profile,NULL::user_profile),
(90,'11111111-1111-4111-8111-111111111111','当',1,'「料大王士卒足以当项王乎」（司马迁《鸿门宴》）中「当」的正确释义是？','["对着，面对", "担当，担任", "假使，如果", "抵挡，对等"]'::jsonb,4,'抵挡，对等','句意为：估计大王的军队能够抵挡住项王的军队吗？此处「当」作抵挡、对等讲。','choice',false,NULL::user_profile,NULL::user_profile),
(91,'11111111-1111-4111-8111-111111111111','当',1,'「垣墙周庭，以当南日」（归有光《项脊轩志》）中「当」的正确释义是？','["对着，面对", "遮挡", "假使，如果", "抵挡，对等"]'::jsonb,4,'遮挡','句意为：在院子周围砌上墙，用来挡住南面射来的日光。此处「当」作遮挡讲。','choice',false,NULL::user_profile,NULL::user_profile),
(92,'11111111-1111-4111-8111-111111111111','当',1,'「一夫当关，万夫莫开」（李白《蜀道难》）中「当」的正确释义是？','["对着，面对", "担当，担任", "把守，占据", "抵挡，对等"]'::jsonb,4,'把守，占据','句意为：只要一人把守千军万马难攻占。此处「当」作把守、占据讲。','choice',false,NULL::user_profile,NULL::user_profile),
(93,'11111111-1111-4111-8111-111111111111','当',1,'「当是时也，商君佐之」（贾谊《过秦论》）中「当」的正确释义是？','["对着，面对", "担当，担任", "在，正值", "抵挡，对等"]'::jsonb,4,'在，正值','句意为：在这个时候，商鞅辅佐他。此处「当」作在、正值讲。','choice',false,NULL::user_profile,NULL::user_profile),
(94,'11111111-1111-4111-8111-111111111111','当',1,'「不久当还归，誓天不相负」（《孔雀东南飞并序》）中「当」的正确释义是？','["对着，面对", "将要", "在，正值", "抵挡，对等"]'::jsonb,4,'将要','句意为：不久我一定会回来，我对天发誓决不会对不起你。此处「当」作将要讲。','choice',false,NULL::user_profile,NULL::user_profile),
(95,'11111111-1111-4111-8111-111111111111','当',1,'「人君当神器之重，居域中之大」（魏征《谏太宗十思疏》）中「当」的正确释义是？','["对着，面对", "担当，担任", "掌握，主持", "抵挡，对等"]'::jsonb,4,'掌握，主持','句意为：国君掌握帝王的重权，处在天地间重大的地位。此处「当」作掌握、主持讲。','choice',false,NULL::user_profile,NULL::user_profile),
(96,'11111111-1111-4111-8111-111111111111','当',1,'「惴惴恐不当意」（蒲松龄《促织》）中「当」的正确释义是？','["对着，面对", "担当，担任", "在，正值", "符合"]'::jsonb,4,'符合','句意为：提心吊胆怕不合县官的心意。此处「当」作符合讲。','choice',false,NULL::user_profile,NULL::user_profile),
(97,'11111111-1111-4111-8111-111111111111','道',1,'「道皆砌石为磴，其级七千有余」（姚鼐《登泰山记》）中「道」的正确释义是？','["道路", "正确方法", "道义", "道理，规律"]'::jsonb,4,'道路','句意为：路上都是石头砌的台阶，那台阶有七千多级。此处「道」作道路讲。','choice',false,NULL::user_profile,NULL::user_profile),
(98,'11111111-1111-4111-8111-111111111111','道',1,'「策之不以其道」（韩愈《马说》）中「道」的正确释义是？','["道路", "正确方法", "道义", "道理，规律"]'::jsonb,4,'正确方法','句意为：鞭策它不按照正确的方法。此处「道」作正确方法讲。','choice',false,NULL::user_profile,NULL::user_profile),
(99,'11111111-1111-4111-8111-111111111111','道',1,'「伐无道，诛暴秦」（司马迁《陈涉世家》）中「道」的正确释义是？','["道路", "正确方法", "道义", "道理，规律"]'::jsonb,4,'道义','句意为：讨伐没有道义的人，诛灭残暴的秦朝。此处「道」作道义讲。','choice',false,NULL::user_profile,NULL::user_profile),
(100,'11111111-1111-4111-8111-111111111111','道',1,'「师者，所以传道受业解惑也」（韩愈《师说》）中「道」的正确释义是？','["道路", "正确方法", "道义", "道理，规律"]'::jsonb,4,'道理，规律','句意为：老师，是用来传授道理、教授学业、解答疑难问题的。此处「道」作道理、规律讲。','choice',false,NULL::user_profile,NULL::user_profile),
(101,'11111111-1111-4111-8111-111111111111','道',1,'「从郦山下，道芷阳间行」（司马迁《鸿门宴》）中「道」的正确释义是？','["道路", "取道", "道义", "道理，规律"]'::jsonb,4,'取道','句意为：从郦山脚下，取道芷阳从小路走。此处「道」作取道讲。','choice',false,NULL::user_profile,NULL::user_profile),
(102,'11111111-1111-4111-8111-111111111111','道',1,'「仲尼之徒无道桓文之事者」（《齐桓晋文之事》）中「道」的正确释义是？','["道路", "正确方法", "谈论，说起", "道理，规律"]'::jsonb,4,'谈论，说起','句意为：孔子的门徒，没有谈论齐桓公、晋文公事迹的人。此处「道」作谈论、说起讲。','choice',false,NULL::user_profile,NULL::user_profile),
(103,'11111111-1111-4111-8111-111111111111','道',1,'「师道之不复，可知矣」（韩愈《师说》）中「道」的正确释义是？','["道路", "风尚", "道义", "道理，规律"]'::jsonb,4,'风尚','句意为：从师学习的风尚不能恢复，就可以知道了。此处「道」作风尚讲。','choice',false,NULL::user_profile,NULL::user_profile),
(104,'11111111-1111-4111-8111-111111111111','道',1,'「于是废先王之道，焚百家之言」（贾谊《过秦论》）中「道」的正确释义是？','["道路", "正确方法", "治国主张，学说", "道理，规律"]'::jsonb,4,'治国主张，学说','句意为：于是废除先王的治国主张，焚烧诸子百家的著作。此处「道」作治国主张、学说讲。','choice',false,NULL::user_profile,NULL::user_profile),
(105,'11111111-1111-4111-8111-111111111111','道',1,'「臣之所好者，道也」（《庖丁解牛》）中「道」的正确释义是？','["道路", "正确方法", "治国主张，学说", "事物规律"]'::jsonb,4,'事物规律','句意为：我所追求的是事物的规律。此处「道」作事物规律讲。','choice',false,NULL::user_profile,NULL::user_profile),
(106,'11111111-1111-4111-8111-111111111111','得',1,'「小则获邑，大则得城」（苏洵《六国论》）中「得」的正确释义是？','["获得，得到", "通“德”，感激", "能够", "恰当，适宜"]'::jsonb,4,'获得，得到','句意为：小的就获得邑镇，大的就获得城池。此处「得」作获得、得到讲。','choice',false,NULL::user_profile,NULL::user_profile),
(107,'11111111-1111-4111-8111-111111111111','得',1,'「积善成德，而神明自得，圣心备焉」（《劝学》）中「得」的正确释义是？','["获得", "通“德”，感激", "能够", "恰当，适宜"]'::jsonb,4,'获得','句意为：积累善行养成高尚的品德，精神得到提升，圣人的心境由此具备。此处「得」作获得讲。','choice',false,NULL::user_profile,NULL::user_profile),
(108,'11111111-1111-4111-8111-111111111111','得',1,'「所识穷乏者得我与」（《鱼我所欲也》）中「得」的正确释义是？','["获得，得到", "通“德”，感激", "能够", "恰当，适宜"]'::jsonb,4,'通“德”，感激','句意为：所认识的穷困的人感激我吗？此处「得」通“德”，作感激讲。','choice',false,NULL::user_profile,NULL::user_profile),
(109,'11111111-1111-4111-8111-111111111111','得',1,'「轩凡四遭火，得不焚」（归有光《项脊轩志》）中「得」的正确释义是？','["获得，得到", "通“德”，感激", "能够", "恰当，适宜"]'::jsonb,4,'能够','句意为：项脊轩一共遭过四次火灾，能够不被焚毁。此处「得」作能够讲。','choice',false,NULL::user_profile,NULL::user_profile),
(110,'11111111-1111-4111-8111-111111111111','得',1,'「此言得之」（苏洵《六国论》）中「得」的正确释义是？','["获得，得到", "通“德”，感激", "能够", "恰当，适宜"]'::jsonb,4,'恰当，适宜','句意为：这话对了。此处「得」作恰当、适宜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(111,'11111111-1111-4111-8111-111111111111','得',1,'「吾得兄事之」（司马迁《鸿门宴》）中「得」的正确释义是？','["获得，得到", "通“德”，感激", "应该", "恰当，适宜"]'::jsonb,4,'应该','句意为：我应该像对待兄长一样对待他。此处「得」作应该讲。','choice',false,NULL::user_profile,NULL::user_profile),
(112,'11111111-1111-4111-8111-111111111111','得',1,'「不如自行搜觅，冀有万一之得」（蒲松龄《促织》）中「得」的正确释义是？','["获得，得到", "收获", "能够", "恰当，适宜"]'::jsonb,4,'收获','句意为：不如自己去寻找，希望有万分之一的收获。此处「得」作收获讲。','choice',false,NULL::user_profile,NULL::user_profile),
(113,'11111111-1111-4111-8111-111111111111','度',2,'「一夜飞度镜湖月」（李白《梦游天姥吟留别》）中「度」的正确释义是？','["通“渡”，渡过", "制度，法度", "度过（时光）", "推测，估计"]'::jsonb,4,'通“渡”，渡过','句意为：一天夜晚飞渡过月光映照下的镜湖。此处「度」通“渡”，作渡过讲。','choice',false,NULL::user_profile,NULL::user_profile),
(114,'11111111-1111-4111-8111-111111111111','度',2,'「议法度而修之于朝廷」（王安石《答司马谏议书》）中「度」的正确释义是？','["通“渡”，渡过", "制度，法度", "度过（时光）", "推测，估计"]'::jsonb,4,'制度，法度','句意为：在朝廷上商议法律制度并修订它。此处「度」作制度、法度讲。','choice',false,NULL::user_profile,NULL::user_profile),
(115,'11111111-1111-4111-8111-111111111111','度',2,'「秋月春风等闲度」（白居易《琵琶行并序》）中「度」的正确释义是？','["通“渡”，渡过", "制度，法度", "度过（时光）", "推测，估计"]'::jsonb,4,'度过（时光）','句意为：秋去春来美好的时光随随便便地消磨了。此处「度」作度过（时光）讲。','choice',false,NULL::user_profile,NULL::user_profile),
(116,'11111111-1111-4111-8111-111111111111','度',2,'「度我至军中，公乃入」（司马迁《鸿门宴》）中「度」的正确释义是？','["通“渡”，渡过", "制度，法度", "度过（时光）", "推测，估计"]'::jsonb,4,'推测，估计','句意为：估计我回到军营里，你再进去。此处「度」作推测、估计讲。','choice',false,NULL::user_profile,NULL::user_profile),
(117,'11111111-1111-4111-8111-111111111111','度',2,'「盘庚不为怨者故改其度」（王安石《答司马谏议书》）中「度」的正确释义是？','["通“渡”，渡过", "计划", "度过（时光）", "推测，估计"]'::jsonb,4,'计划','句意为：盘庚不因为有人怨恨的缘故就改变他的计划。此处「度」作计划讲。','choice',false,NULL::user_profile,NULL::user_profile),
(118,'11111111-1111-4111-8111-111111111111','度',2,'「试使山东之国与陈涉度长絜大」（贾谊《过秦论》）中「度」的正确释义是？','["通“渡”，渡过", "制度，法度", "衡量", "推测，估计"]'::jsonb,4,'衡量','句意为：假使拿东方诸侯国跟陈涉比一比长短大小。此处「度」作衡量讲。','choice',false,NULL::user_profile,NULL::user_profile),
(119,'11111111-1111-4111-8111-111111111111','度',2,'「卒起不意，尽失其度」（《荆轲刺秦王》）中「度」的正确释义是？','["通“渡”，渡过", "制度，法度", "度过（时光）", "常态"]'::jsonb,4,'常态','句意为：事情突然发生，意料不到，大家都失去了常态。此处「度」作常态讲。','choice',false,NULL::user_profile,NULL::user_profile),
(120,'11111111-1111-4111-8111-111111111111','度',2,'「予怀怆然，感慨今昔，因自度此曲」（姜夔《扬州慢》）中「度」的正确释义是？','["通“渡”，渡过", "制度，法度", "谱写乐曲", "推测，估计"]'::jsonb,4,'谱写乐曲','句意为：我内心凄凉，感慨今昔，于是自己谱写了这首曲子。此处「度」作谱写乐曲讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(121,'11111111-1111-4111-8111-111111111111','非',2,'「登高而招，臂非加长也」（《劝学》）中「非」的正确释义是？','["没有，不", "不是", "错误的", "责难，非议"]'::jsonb,4,'没有，不','句意为：登到高处招手，手臂并没有加长。此处「非」作没有、不讲。','choice',false,NULL::user_profile,NULL::user_profile),
(122,'11111111-1111-4111-8111-111111111111','非',2,'「人非生而知之者，孰能无惑」（韩愈《师说》）中「非」的正确释义是？','["没有，不", "不是", "错误的", "责难，非议"]'::jsonb,4,'不是','句意为：人不是生下来就懂得道理的，谁能没有疑惑？此处「非」作不是讲。','choice',false,NULL::user_profile,NULL::user_profile),
(123,'11111111-1111-4111-8111-111111111111','非',2,'「觉今是而昨非」（陶渊明《归去来兮辞并序》）中「非」的正确释义是？','["没有，不", "不是", "错误的", "责难，非议"]'::jsonb,4,'错误的','句意为：觉悟到今天是对的而昨天是错的。此处「非」作错误的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(124,'11111111-1111-4111-8111-111111111111','非',2,'「举世非之而不加沮」（《逍遥游》）中「非」的正确释义是？','["没有，不", "不是", "错误的", "责难，非议"]'::jsonb,4,'责难，非议','句意为：全社会的人都责难他，他也并不因此而更为沮丧。此处「非」作责难、非议讲。','choice',false,NULL::user_profile,NULL::user_profile),
(125,'11111111-1111-4111-8111-111111111111','复',2,'「师道之不复，可知矣」（韩愈《师说》）中「复」的正确释义是？','["恢复", "双层的", "重叠", "再，又"]'::jsonb,4,'恢复','句意为：从师学习的风尚不能恢复，就可以知道了。此处「复」作恢复讲。','choice',false,NULL::user_profile,NULL::user_profile),
(126,'11111111-1111-4111-8111-111111111111','复',2,'「复道行空，不霁何虹」（杜牧《阿房宫赋》）中「复」的正确释义是？','["恢复", "双层的", "重叠", "再，又"]'::jsonb,4,'双层的','句意为：复道飞跨天空中，不是雨后刚晴，怎么出现了彩虹？此处「复」作双层的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(127,'11111111-1111-4111-8111-111111111111','复',2,'「山重水复疑无路」（陆游《游山西村》）中「复」的正确释义是？','["恢复", "双层的", "重叠", "再，又"]'::jsonb,4,'重叠','句意为：山峦重叠水流曲折正担心无路可走。此处「复」作重叠讲。','choice',false,NULL::user_profile,NULL::user_profile),
(128,'11111111-1111-4111-8111-111111111111','复',2,'「勿复重纷纭」（《孔雀东南飞并序》）中「复」的正确释义是？','["恢复", "双层的", "重叠", "再，又"]'::jsonb,4,'再，又','句意为：不要再多事了。此处「复」作再、又讲。','choice',false,NULL::user_profile,NULL::user_profile),
(129,'11111111-1111-4111-8111-111111111111','复',2,'「阿母为汝求，便复在旦夕」（《孔雀东南飞并序》）中「复」的正确释义是？','["恢复", "答复", "重叠", "再，又"]'::jsonb,4,'答复','句意为：母亲替你去求亲，答复就在早晚之间。此处「复」作答复讲。','choice',false,NULL::user_profile,NULL::user_profile),
(130,'11111111-1111-4111-8111-111111111111','复',2,'「复前行，欲穷其林」（陶渊明《桃花源记》）中「复」的正确释义是？','["恢复", "双层的", "继续", "再，又"]'::jsonb,4,'继续','句意为：继续往前走，想要走到那片林子的尽头。此处「复」作继续讲。','choice',false,NULL::user_profile,NULL::user_profile),
(131,'11111111-1111-4111-8111-111111111111','复',2,'「复之以掌，虚若无物」（蒲松龄《促织》）中「复」的正确释义是？','["恢复", "通“覆”，遮盖", "重叠", "再，又"]'::jsonb,4,'通“覆”，遮盖','句意为：用手掌去罩住它，手心空荡荡地好像没有什么东西。此处「复」通“覆”，作遮盖讲。','choice',false,NULL::user_profile,NULL::user_profile),
(132,'11111111-1111-4111-8111-111111111111','复',2,'「红罗复斗帐，四角垂香囊」（《孔雀东南飞并序》）中「复」的正确释义是？','["恢复", "双层的", "夹层的", "再，又"]'::jsonb,4,'夹层的','句意为：红罗做的双层斗形帐子，四角挂着香囊。此处「复」作夹层的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(133,'11111111-1111-4111-8111-111111111111','负',2,'「颁白者不负戴于道路矣」（《寡人之于国也》）中「负」的正确释义是？','["背东西", "辜负，对不起", "背弃，违背", "失败"]'::jsonb,4,'背东西','句意为：头发花白的老人不会在路上背着或者顶着东西了。此处「负」作背东西讲。','choice',false,NULL::user_profile,NULL::user_profile),
(134,'11111111-1111-4111-8111-111111111111','负',2,'「见犯乃死，重负国」（班固《苏武传》）中「负」的正确释义是？','["背东西", "辜负，对不起", "背弃，违背", "失败"]'::jsonb,4,'辜负，对不起','句意为：被侮辱以后才死，更加对不起国家。此处「负」作辜负、对不起讲。','choice',false,NULL::user_profile,NULL::user_profile),
(135,'11111111-1111-4111-8111-111111111111','负',2,'「律前负汉归匈奴」（班固《苏武传》）中「负」的正确释义是？','["背东西", "辜负，对不起", "背弃，违背", "失败"]'::jsonb,4,'背弃，违背','句意为：我卫律以前背弃汉朝，归顺匈奴。此处「负」作背弃、违背讲。','choice',false,NULL::user_profile,NULL::user_profile),
(136,'11111111-1111-4111-8111-111111111111','负',2,'「则胜负之数，存亡之理」（苏洵《六国论》）中「负」的正确释义是？','["背东西", "辜负，对不起", "背弃，违背", "失败"]'::jsonb,4,'失败','句意为：那么胜负存亡的命运。此处「负」作失败讲。','choice',false,NULL::user_profile,NULL::user_profile),
(137,'11111111-1111-4111-8111-111111111111','负',2,'「苍山负雪，明烛天南」（姚鼐《登泰山记》）中「负」的正确释义是？','["背东西", "覆盖", "背弃，违背", "失败"]'::jsonb,4,'覆盖','句意为：青山上覆盖着白雪，雪光照亮了南面的天空。此处「负」作覆盖讲。','choice',false,NULL::user_profile,NULL::user_profile),
(138,'11111111-1111-4111-8111-111111111111','盖',2,'「枝枝相覆盖，叶叶相交通」（《孔雀东南飞并序》）中「盖」的正确释义是？','["覆盖，遮盖", "通“盍”，怎么", "伞盖", "大概，大约"]'::jsonb,4,'覆盖，遮盖','句意为：条条树枝互相覆盖，片片叶子互相连接。此处「盖」作覆盖、遮盖讲。','choice',false,NULL::user_profile,NULL::user_profile),
(139,'11111111-1111-4111-8111-111111111111','盖',2,'「技盖至此乎」（《庖丁解牛》）中「盖」的正确释义是？','["覆盖，遮盖", "通“盍”，怎么", "伞盖", "大概，大约"]'::jsonb,4,'通“盍”，怎么','句意为：技术怎么会高超到这种程度呢？此处「盖」通“盍”，作怎么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(140,'11111111-1111-4111-8111-111111111111','盖',2,'「今已亭亭如盖矣」（归有光《项脊轩志》）中「盖」的正确释义是？','["覆盖，遮盖", "通“盍”，怎么", "伞盖", "大概，大约"]'::jsonb,4,'伞盖','句意为：现在已经高高挺立着，枝叶繁茂像伞盖一样了。此处「盖」作伞盖讲。','choice',false,NULL::user_profile,NULL::user_profile),
(141,'11111111-1111-4111-8111-111111111111','盖',2,'「能克终者盖寡」（魏征《谏太宗十思疏》）中「盖」的正确释义是？','["覆盖，遮盖", "通“盍”，怎么", "伞盖", "大概，大约"]'::jsonb,4,'大概，大约','句意为：能够坚持到底的大概很少。此处「盖」作大概、大约讲。','choice',false,NULL::user_profile,NULL::user_profile),
(142,'11111111-1111-4111-8111-111111111111','故',2,'「前以降及物故」（班固《苏武传》）中「故」的正确释义是？','["死亡", "旧的知识", "衰老", "交情"]'::jsonb,4,'死亡','句意为：此前已经投降和死去的人。此处「故」作死亡讲。','choice',false,NULL::user_profile,NULL::user_profile),
(143,'11111111-1111-4111-8111-111111111111','故',2,'「温故而知新」（《论语十二章》）中「故」的正确释义是？','["死亡", "旧的知识", "衰老", "交情"]'::jsonb,4,'旧的知识','句意为：温习旧的知识，可以得到新的理解和体会。此处「故」作旧的知识讲。','choice',false,NULL::user_profile,NULL::user_profile),
(144,'11111111-1111-4111-8111-111111111111','故',2,'「暮去朝来颜色故」（白居易《琵琶行并序》）中「故」的正确释义是？','["死亡", "旧的知识", "衰老", "交情"]'::jsonb,4,'衰老','句意为：暮去朝来我也渐渐地容貌衰老。此处「故」作衰老讲。','choice',false,NULL::user_profile,NULL::user_profile),
(145,'11111111-1111-4111-8111-111111111111','故',2,'「君安与项伯有故」（司马迁《鸿门宴》）中「故」的正确释义是？','["死亡", "旧的知识", "衰老", "交情"]'::jsonb,4,'交情','句意为：您怎么和项伯有交情？此处「故」作交情讲。','choice',false,NULL::user_profile,NULL::user_profile),
(146,'11111111-1111-4111-8111-111111111111','故',2,'「是而不见可悔故也」（王安石《答司马谏议书》）中「故」的正确释义是？','["缘故，原因", "特意，故意", "从前，过去", "所以"]'::jsonb,4,'缘故，原因','句意为：认为正确就看不出有什么可以后悔的缘故啊。此处「故」作缘故、原因讲。','choice',false,NULL::user_profile,NULL::user_profile),
(147,'11111111-1111-4111-8111-111111111111','故',2,'「故遣将守关者」（司马迁《鸿门宴》）中「故」的正确释义是？','["缘故，原因", "特意，故意", "从前，过去", "所以"]'::jsonb,4,'特意，故意','句意为：特意派遣将领把守函谷关的原因。此处「故」作特意、故意讲。','choice',false,NULL::user_profile,NULL::user_profile),
(148,'11111111-1111-4111-8111-111111111111','故',2,'「轩东故尝为厨」（归有光《项脊轩志》）中「故」的正确释义是？','["缘故，原因", "特意，故意", "从前，过去", "所以"]'::jsonb,4,'从前，过去','句意为：项脊轩的东边从前曾经是厨房。此处「故」作从前、过去讲。','choice',false,NULL::user_profile,NULL::user_profile),
(149,'11111111-1111-4111-8111-111111111111','故',2,'「三日断五匹，大人故嫌迟」（《孔雀东南飞并序》）中「故」的正确释义是？','["缘故，原因", "仍旧", "从前，过去", "所以"]'::jsonb,4,'仍旧','句意为：三天就能织成五匹布，婆婆仍旧嫌我织得慢。此处「故」作仍旧讲。','choice',false,NULL::user_profile,NULL::user_profile),
(150,'11111111-1111-4111-8111-111111111111','故',2,'「故不积跬步，无以至千里」（《劝学》）中「故」的正确释义是？','["缘故，原因", "特意，故意", "从前，过去", "所以"]'::jsonb,4,'所以','句意为：所以不积累一步半步的行程，就没有办法达到千里之远。此处「故」作所以讲。','choice',false,NULL::user_profile,NULL::user_profile),
(151,'11111111-1111-4111-8111-111111111111','故',2,'「既克，公问其故」（《曹刿论战》）中「故」的正确释义是？','["原因，缘故", "特意，故意", "从前，过去", "所以"]'::jsonb,4,'原因，缘故','句意为：战胜齐军后，鲁庄公问他这样做的原因。此处「故」作原因、缘故讲。','choice',false,NULL::user_profile,NULL::user_profile),
(152,'11111111-1111-4111-8111-111111111111','故',2,'「此物故非西产」（蒲松龄《促织》）中「故」的正确释义是？','["缘故，原因", "特意，故意", "本来", "所以"]'::jsonb,4,'本来','句意为：这东西本来不是陕西出产的。此处「故」作本来讲。','choice',false,NULL::user_profile,NULL::user_profile),
(153,'11111111-1111-4111-8111-111111111111','顾',2,'「君臣相顾，不知所归」（欧阳修《五代史伶官传序》）中「顾」的正确释义是？','["看，对视", "拜访", "顾及，考虑", "只是，不过"]'::jsonb,4,'看，对视','句意为：君臣相对而视，不知回到哪里去。此处「顾」作看、对视讲。','choice',false,NULL::user_profile,NULL::user_profile),
(154,'11111111-1111-4111-8111-111111111111','顾',2,'「三顾臣于草庐之中」（诸葛亮《出师表》）中「顾」的正确释义是？','["看，对视", "拜访", "顾及，考虑", "只是，不过"]'::jsonb,4,'拜访','句意为：三次到草庐中来拜访我。此处「顾」作拜访讲。','choice',false,NULL::user_profile,NULL::user_profile),
(155,'11111111-1111-4111-8111-111111111111','顾',2,'「大行不顾细谨」（司马迁《鸿门宴》）中「顾」的正确释义是？','["看，对视", "拜访", "顾及，考虑", "只是，不过"]'::jsonb,4,'顾及，考虑','句意为：做大事不必顾及小节。此处「顾」作顾及、考虑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(156,'11111111-1111-4111-8111-111111111111','顾',2,'「顾吾念之，强秦之所以不敢加兵于赵者」（《廉颇蔺相如列传》）中「顾」的正确释义是？','["看，对视", "拜访", "顾及，考虑", "只是，不过"]'::jsonb,4,'只是，不过','句意为：只是我想到，强大的秦国之所以不敢对赵国用兵。此处「顾」作只是、不过讲。','choice',false,NULL::user_profile,NULL::user_profile),
(157,'11111111-1111-4111-8111-111111111111','顾',2,'「人之立志，顾不如蜀鄙之僧哉」（《为学》）中「顾」的正确释义是？','["看，对视", "难道", "顾及，考虑", "只是，不过"]'::jsonb,4,'难道','句意为：一个人树立志向，难道还不如四川边境的那个和尚吗？此处「顾」作难道讲。','choice',false,NULL::user_profile,NULL::user_profile),
(158,'11111111-1111-4111-8111-111111111111','顾',2,'「每移案，顾视无可置者」（归有光《项脊轩志》）中「顾」的正确释义是？','["环顾，回头看", "拜访", "顾及，考虑", "只是，不过"]'::jsonb,4,'环顾，回头看','句意为：每次移动书桌，环顾四周没有可以安置的地方。此处「顾」作环顾、回头看讲。','choice',false,NULL::user_profile,NULL::user_profile),
(159,'11111111-1111-4111-8111-111111111111','归',2,'「后五年，吾妻来归」（归有光《项脊轩志》）中「归」的正确释义是？','["女子出嫁", "归家省亲，回家", "归还", "归顺，归服"]'::jsonb,4,'女子出嫁','句意为：过了五年，我的妻子嫁到我家来。此处「归」作女子出嫁讲。','choice',false,NULL::user_profile,NULL::user_profile),
(160,'11111111-1111-4111-8111-111111111111','归',2,'「吾妻归宁」（归有光《项脊轩志》）中「归」的正确释义是？','["女子出嫁", "归家省亲，回家", "归还", "归顺，归服"]'::jsonb,4,'归家省亲，回家','句意为：我的妻子回娘家探亲。此处「归」作归家省亲、回家讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(161,'11111111-1111-4111-8111-111111111111','归',2,'「城不入，臣请完璧归赵」（《廉颇蔺相如列传》）中「归」的正确释义是？','["女子出嫁", "归家省亲，回家", "归还", "归顺，归服"]'::jsonb,4,'归还','句意为：城池得不到，请允许我把和氏璧完整地归还赵国。此处「归」作归还讲。','choice',false,NULL::user_profile,NULL::user_profile),
(162,'11111111-1111-4111-8111-111111111111','归',2,'「天下归心」（曹操《短歌行》）中「归」的正确释义是？','["女子出嫁", "归家省亲，回家", "归还", "归顺，归服"]'::jsonb,4,'归顺，归服','句意为：使天下的英雄豪杰都归顺于我。此处「归」作归顺、归服讲。','choice',false,NULL::user_profile,NULL::user_profile),
(163,'11111111-1111-4111-8111-111111111111','归',2,'「微斯人，吾谁与归」（范仲淹《岳阳楼记》）中「归」的正确释义是？','["女子出嫁", "归家省亲，回家", "归依", "归顺，归服"]'::jsonb,4,'归依','句意为：如果没有这样的人，我同谁一道呢？此处「归」作归依讲。','choice',false,NULL::user_profile,NULL::user_profile),
(164,'11111111-1111-4111-8111-111111111111','国',2,'「国破山河在，城春草木深」（杜甫《春望》）中「国」的正确释义是？','["国家", "诸侯国", "国都，京城", "国事"]'::jsonb,4,'国家','句意为：国都沦陷只有山河依旧，春日的城区里荒草丛生。此处「国」作国家讲。','choice',false,NULL::user_profile,NULL::user_profile),
(165,'11111111-1111-4111-8111-111111111111','国',2,'「六国破灭，非兵不利」（苏洵《六国论》）中「国」的正确释义是？','["国家", "诸侯国", "国都，京城", "国事"]'::jsonb,4,'诸侯国','句意为：六国灭亡，不是因为武器不锋利。此处「国」作诸侯国讲。','choice',false,NULL::user_profile,NULL::user_profile),
(166,'11111111-1111-4111-8111-111111111111','国',2,'「登斯楼也，则有去国怀乡」（范仲淹《岳阳楼记》）中「国」的正确释义是？','["国家", "诸侯国", "国都，京城", "国事"]'::jsonb,4,'国都，京城','句意为：登上这座楼，就会产生离开国都、怀念家乡的感情。此处「国」作国都、京城讲。','choice',false,NULL::user_profile,NULL::user_profile),
(167,'11111111-1111-4111-8111-111111111111','国',2,'「等死，死国可乎」（司马迁《陈涉世家》）中「国」的正确释义是？','["国家", "诸侯国", "国都，京城", "国事"]'::jsonb,4,'国事','句意为：同样是死，为国事而死可以吗？此处「国」作国事讲。','choice',false,NULL::user_profile,NULL::user_profile),
(168,'11111111-1111-4111-8111-111111111111','何',2,'「何竟日默默在此，大类女郎也」（归有光《项脊轩志》）中「何」的正确释义是？','["为什么", "什么", "哪里", "多么"]'::jsonb,4,'为什么','句意为：为什么整天默默地在这里，太像个女孩子了。此处「何」作为什么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(169,'11111111-1111-4111-8111-111111111111','何',2,'「大王来何操」（司马迁《鸿门宴》）中「何」的正确释义是？','["为什么", "什么", "哪里", "多么"]'::jsonb,4,'什么','句意为：大王来的时候带了什么？此处「何」作什么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(170,'11111111-1111-4111-8111-111111111111','何',2,'「豫州今欲何至」（司马光《赤壁之战》）中「何」的正确释义是？','["为什么", "什么", "哪里", "多么"]'::jsonb,4,'哪里','句意为：刘豫州现在想要到哪里去？此处「何」作哪里讲。','choice',false,NULL::user_profile,NULL::user_profile),
(171,'11111111-1111-4111-8111-111111111111','何',2,'「何哉？与嬴而不助五国也」（苏洵《六国论》）中「何」的正确释义是？','["为什么", "什么", "哪里", "多么"]'::jsonb,4,'为什么','句意为：为什么呢？是因为结交秦国却不帮助五国啊。此处「何」作为什么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(172,'11111111-1111-4111-8111-111111111111','何',2,'「开国何茫然」（李白《蜀道难》）中「何」的正确释义是？','["为什么", "什么", "哪里", "多么"]'::jsonb,4,'多么','句意为：开国的年代多么久远渺茫。此处「何」作多么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(173,'11111111-1111-4111-8111-111111111111','恨',2,'「未尝不叹息痛恨于桓、灵也」（诸葛亮《出师表》）中「恨」的正确释义是？','["遗憾", "怨恨"]'::jsonb,2,'遗憾','句意为：没有一次不对桓、灵二帝的做法感到叹息遗憾的。此处「恨」作遗憾讲。','choice',false,NULL::user_profile,NULL::user_profile),
(174,'11111111-1111-4111-8111-111111111111','恨',2,'「别有幽愁暗恨生」（白居易《琵琶行并序》）中「恨」的正确释义是？','["遗憾", "怨恨"]'::jsonb,2,'怨恨','句意为：另有一种深深的忧愁和怨恨滋生出来。此处「恨」作怨恨讲。','choice',false,NULL::user_profile,NULL::user_profile),
(175,'11111111-1111-4111-8111-111111111111','恨',2,'「天长地久有时尽，此恨绵绵无绝期」（白居易《长恨歌》）中「恨」的正确释义是？','["遗憾", "怨恨"]'::jsonb,2,'遗憾','句意为：即使是天长地久也总会有尽头，但这生死遗恨却永远没有尽期。此处「恨」作遗憾讲。','choice',false,NULL::user_profile,NULL::user_profile),
(176,'11111111-1111-4111-8111-111111111111','胡',2,'「胡人不敢南下而牧马」（贾谊《过秦论》）中「胡」的正确释义是？','["北方少数民族", "为什么", "什么"]'::jsonb,3,'北方少数民族','句意为：北方的少数民族不敢南下放牧。此处「胡」作北方少数民族讲。','choice',false,NULL::user_profile,NULL::user_profile),
(177,'11111111-1111-4111-8111-111111111111','胡',2,'「归去来兮，胡不归」（陶渊明《归去来兮辞并序》）中「胡」的正确释义是？','["北方少数民族", "为什么", "什么"]'::jsonb,3,'为什么','句意为：回去吧，为什么还不回去？此处「胡」作为什么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(178,'11111111-1111-4111-8111-111111111111','胡',2,'「胡取禾三百廛兮」（《诗经》）中「胡」的正确释义是？','["北方少数民族", "为什么", "什么"]'::jsonb,3,'什么','句意为：为什么拿走三百捆禾稻啊？此处「胡」作什么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(179,'11111111-1111-4111-8111-111111111111','患',2,'「夫祸患常积于忽微」（欧阳修《五代史伶官传序》）中「患」的正确释义是？','["灾祸", "担忧，忧虑", "担心"]'::jsonb,3,'灾祸','句意为：人生中的祸患常常是从细微的事情中积淀下来的。此处「患」作灾祸讲。','choice',false,NULL::user_profile,NULL::user_profile),
(180,'11111111-1111-4111-8111-111111111111','患',2,'「诸侯之所大患」（苏洵《六国论》）中「患」的正确释义是？','["灾祸", "担忧，忧虑", "担心"]'::jsonb,3,'担忧，忧虑','句意为：诸侯最担忧的事情。此处「患」作担忧、忧虑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(181,'11111111-1111-4111-8111-111111111111','患',2,'「不患寡而患不均」（《论语》）中「患」的正确释义是？','["灾祸", "担忧，忧虑", "担心"]'::jsonb,3,'担心','句意为：不担心分的少，而是担心分配的不公平公正。此处「患」作担心讲。','choice',false,NULL::user_profile,NULL::user_profile),
(182,'11111111-1111-4111-8111-111111111111','或',2,'「或曰：六国互丧，率赂秦耶」（苏洵《六国论》）中「或」的正确释义是？','["有人", "有时", "倘若"]'::jsonb,3,'有人','句意为：有人说：六国相继灭亡，全都是因为贿赂秦国吗？此处「或」作有人讲。','choice',false,NULL::user_profile,NULL::user_profile),
(183,'11111111-1111-4111-8111-111111111111','或',2,'「或百步而后止，或五十步而后止」（《寡人之于国也》）中「或」的正确释义是？','["有的（人）", "有时", "倘若"]'::jsonb,3,'有的（人）','句意为：有的人跑了一百步然后停下来，有的人跑了五十步然后停下来。此处「或」作有的（人）讲。','choice',false,NULL::user_profile,NULL::user_profile),
(184,'11111111-1111-4111-8111-111111111111','或',2,'「云霞明灭或可睹」（李白《梦游天姥吟留别》）中「或」的正确释义是？','["有人", "有的（人）", "有时", "倘若"]'::jsonb,4,'有时','句意为：在云雾霞光中有时还能看见。此处「或」作有时讲。','choice',false,NULL::user_profile,NULL::user_profile),
(185,'11111111-1111-4111-8111-111111111111','或',2,'「所守或匪亲，化为狼与豺」（李白《蜀道难》）中「或」的正确释义是？','["有人", "有的（人）", "有时", "倘若"]'::jsonb,4,'倘若','句意为：驻守的官员倘若不是自己的近亲，难免要变为豺狼踞此为非造反。此处「或」作倘若讲。','choice',false,NULL::user_profile,NULL::user_profile),
(186,'11111111-1111-4111-8111-111111111111','疾',2,'「君有疾在腠理」（《扁鹊见蔡桓公》）中「疾」的正确释义是？','["疾病", "痛苦", "强劲，洪亮", "妒忌"]'::jsonb,4,'疾病','句意为：您有小病在皮肤的纹理中。此处「疾」作疾病讲。','choice',false,NULL::user_profile,NULL::user_profile),
(187,'11111111-1111-4111-8111-111111111111','疾',2,'「疾痛惨怛，未尝不呼父母也」（司马迁《屈原列传》）中「疾」的正确释义是？','["疾病", "痛苦", "强劲，洪亮", "妒忌"]'::jsonb,4,'痛苦','句意为：遇到痛苦、忧伤、凄惨、恐惧的时候，没有不呼叫父母的。此处「疾」作痛苦讲。','choice',false,NULL::user_profile,NULL::user_profile),
(188,'11111111-1111-4111-8111-111111111111','疾',2,'「顺风而呼，声非加疾也」（《劝学》）中「疾」的正确释义是？','["疾病", "痛苦", "强劲，洪亮", "妒忌"]'::jsonb,4,'强劲，洪亮','句意为：顺着风呼叫，声音没有变得洪亮。此处「疾」作强劲、洪亮讲。','choice',false,NULL::user_profile,NULL::user_profile),
(189,'11111111-1111-4111-8111-111111111111','疾',2,'「庞涓恐其贤于己，疾之」（《史记》）中「疾」的正确释义是？','["疾病", "痛苦", "强劲，洪亮", "妒忌"]'::jsonb,4,'妒忌','句意为：庞涓害怕他比自己贤能，妒忌他。此处「疾」作妒忌讲。','choice',false,NULL::user_profile,NULL::user_profile),
(190,'11111111-1111-4111-8111-111111111111','疾',2,'「嫉恶如仇」中「疾」的正确释义是？','["疾病", "痛苦", "通“嫉”，憎恨", "妒忌"]'::jsonb,4,'通“嫉”，憎恨','意为：憎恨坏人坏事就像憎恨仇人一样。此处「疾」通“嫉”，作憎恨讲。','choice',false,NULL::user_profile,NULL::user_profile),
(191,'11111111-1111-4111-8111-111111111111','及',2,'「微夫人之力不及此」（《烛之武退秦师》）中「及」的正确释义是？','["到达", "等到", "比得上", "波及"]'::jsonb,4,'到达','句意为：假如没有那个人的力量，我是不会到达这个地步的。此处「及」作到达讲。','choice',false,NULL::user_profile,NULL::user_profile),
(192,'11111111-1111-4111-8111-111111111111','及',2,'「及其所之既倦」（王羲之《兰亭集序》）中「及」的正确释义是？','["到达", "等到", "比得上", "波及"]'::jsonb,4,'等到','句意为：等到对于自己所喜爱的事物感到厌倦。此处「及」作等到讲。','choice',false,NULL::user_profile,NULL::user_profile),
(193,'11111111-1111-4111-8111-111111111111','及',2,'「不及汪伦送我情」（李白《赠汪伦》）中「及」的正确释义是？','["到达", "等到", "比得上", "波及"]'::jsonb,4,'比得上','句意为：比不上汪伦送我的情谊。此处「及」作比得上讲。','choice',false,NULL::user_profile,NULL::user_profile),
(194,'11111111-1111-4111-8111-111111111111','及',2,'「一人飞升，仙及鸡犬」（蒲松龄《促织》）中「及」的正确释义是？','["到达", "等到", "比得上", "波及"]'::jsonb,4,'波及','句意为：一个人得道成仙，连他的鸡犬也都跟着成仙。此处「及」作波及讲。','choice',false,NULL::user_profile,NULL::user_profile),
(195,'11111111-1111-4111-8111-111111111111','及',2,'「及郡下，诣太守，说如此」（陶渊明《桃花源记》）中「及」的正确释义是？','["到达", "等到", "比得上", "波及"]'::jsonb,4,'到达','句意为：到了郡城，拜见太守，说了这些情况。此处「及」作到达讲。','choice',false,NULL::user_profile,NULL::user_profile),
(196,'11111111-1111-4111-8111-111111111111','即',2,'「项伯即入见沛公」（司马迁《鸿门宴》）中「即」的正确释义是？','["立刻，马上", "就在", "顺着", "靠近"]'::jsonb,4,'立刻，马上','句意为：项伯立刻进去见刘邦。此处「即」作立刻、马上讲。','choice',false,NULL::user_profile,NULL::user_profile),
(197,'11111111-1111-4111-8111-111111111111','即',2,'「项王即日因留沛公与饮」（司马迁《鸿门宴》）中「即」的正确释义是？','["立刻，马上", "就在", "顺着", "靠近"]'::jsonb,4,'就在','句意为：项羽当天就留下刘邦和他一起饮酒。此处「即」作就在讲。','choice',false,NULL::user_profile,NULL::user_profile),
(198,'11111111-1111-4111-8111-111111111111','即',2,'「桂殿兰宫，即冈峦之体势」（王勃《滕王阁序》）中「即」的正确释义是？','["立刻，马上", "就在", "顺着", "靠近"]'::jsonb,4,'顺着','句意为：桂木与兰木建成的宫殿，顺着山峦的地势修建。此处「即」作顺着讲。','choice',false,NULL::user_profile,NULL::user_profile),
(199,'11111111-1111-4111-8111-111111111111','即',2,'「匪来贸丝，来即我谋」（《氓》）中「即」的正确释义是？','["立刻，马上", "就在", "顺着", "靠近"]'::jsonb,4,'靠近','句意为：不是来换丝，是来靠近我商量婚事。此处「即」作靠近讲。','choice',false,NULL::user_profile,NULL::user_profile),
(200,'11111111-1111-4111-8111-111111111111','既',2,'「既克，公问其故」（《曹刿论战》）中「既」的正确释义是？','["已经，……之后", "既然", "过了"]'::jsonb,3,'已经，……之后','句意为：战胜齐军后，鲁庄公问他这样做的原因。此处「既」作已经、……之后讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(201,'11111111-1111-4111-8111-111111111111','既',2,'「既窈窕以寻壑」（陶渊明《归去来兮辞并序》）中「既」的正确释义是？','["已经，……之后", "既然", "过了"]'::jsonb,3,'既然','句意为：既然探寻那幽深的沟壑。此处「既」作既然讲。','choice',false,NULL::user_profile,NULL::user_profile),
(202,'11111111-1111-4111-8111-111111111111','既',2,'「壬戌之秋，七月既望」（苏轼《赤壁赋》）中「既」的正确释义是？','["已经，……之后", "既然", "过了"]'::jsonb,3,'过了','句意为：壬戌年秋天，七月十六日。「既望」指农历十六日，即过了十五。此处「既」作过了讲。','choice',false,NULL::user_profile,NULL::user_profile),
(203,'11111111-1111-4111-8111-111111111111','既',2,'「既来之，则安之」（《论语》）中「既」的正确释义是？','["已经，……之后", "既然", "过了"]'::jsonb,3,'既然','句意为：既然把他们招抚来，就要把他们安顿下来。此处「既」作既然讲。','choice',false,NULL::user_profile,NULL::user_profile),
(204,'11111111-1111-4111-8111-111111111111','假',2,'「府吏闻此变，因求假暂归」（《孔雀东南飞并序》）中「假」的正确释义是？','["假期", "借助，凭借", "假使", "假装"]'::jsonb,4,'假期','句意为：府吏听说了这个变故，于是请假暂时回家。此处「假」作假期讲。','choice',false,NULL::user_profile,NULL::user_profile),
(205,'11111111-1111-4111-8111-111111111111','假',2,'「君子生非异也，善假于物也」（《劝学》）中「假」的正确释义是？','["假期", "借助，凭借", "假使", "假装"]'::jsonb,4,'借助，凭借','句意为：君子的资质秉性跟一般人没有不同，只是君子善于借助外物罢了。此处「假」作借助、凭借讲。','choice',false,NULL::user_profile,NULL::user_profile),
(206,'11111111-1111-4111-8111-111111111111','假',2,'「假令仆伏法受诛」（司马迁《报任安书》）中「假」的正确释义是？','["假期", "借助，凭借", "假使", "假装"]'::jsonb,4,'假使','句意为：假使我受到法律制裁被处死。此处「假」作假使讲。','choice',false,NULL::user_profile,NULL::user_profile),
(207,'11111111-1111-4111-8111-111111111111','假',2,'「乃悟前狼假寐，盖以诱敌」（蒲松龄《狼》）中「假」的正确释义是？','["假期", "借助，凭借", "假使", "假装"]'::jsonb,4,'假装','句意为：才明白前面的狼假装睡觉，原来是用来诱惑敌人。此处「假」作假装讲。','choice',false,NULL::user_profile,NULL::user_profile),
(208,'11111111-1111-4111-8111-111111111111','假',2,'「武与副中郎将张胜及假吏常惠等」（班固《苏武传》）中「假」的正确释义是？','["假期", "临时委任的", "假使", "假装"]'::jsonb,4,'临时委任的','句意为：苏武与副中郎将张胜以及临时委任的属吏常惠等人。此处「假」作临时委任的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(209,'11111111-1111-4111-8111-111111111111','假',2,'「愿大王少假借之，使毕使于前」（《荆轲刺秦王》）中「假」的正确释义是？','["假期", "借助，凭借", "宽容，原谅", "假装"]'::jsonb,4,'宽容，原谅','句意为：希望大王稍微原谅他些，让他在大王面前完成使命。此处「假借」作宽容、原谅讲。','choice',false,NULL::user_profile,NULL::user_profile),
(210,'11111111-1111-4111-8111-111111111111','间',2,'「徘徊于斗牛之间」（苏轼《赤壁赋》）中「间」的正确释义是？','["空间、时间之内", "离间", "参与", "间或，偶尔"]'::jsonb,4,'空间、时间之内','句意为：在斗宿与牛宿之间徘徊。此处「间」作空间、时间之内讲。','choice',false,NULL::user_profile,NULL::user_profile),
(211,'11111111-1111-4111-8111-111111111111','间',2,'「谗人间之，可谓穷矣」（司马迁《屈原列传》）中「间」的正确释义是？','["空间、时间之内", "离间", "参与", "间或，偶尔"]'::jsonb,4,'离间','句意为：谗佞小人离间他们，可以说是处境困窘了。此处「间」作离间讲。','choice',false,NULL::user_profile,NULL::user_profile),
(212,'11111111-1111-4111-8111-111111111111','间',2,'「肉食者谋之，又何间焉」（《曹刿论战》）中「间」的正确释义是？','["空间、时间之内", "离间", "参与", "间或，偶尔"]'::jsonb,4,'参与','句意为：当权的人自会谋划这件事，你又何必参与呢？此处「间」作参与讲。','choice',false,NULL::user_profile,NULL::user_profile),
(213,'11111111-1111-4111-8111-111111111111','间',2,'「数月之后，时时而间进」（《邹忌讽齐王纳谏》）中「间」的正确释义是？','["空间、时间之内", "离间", "参与", "间或，偶尔"]'::jsonb,4,'间或，偶尔','句意为：几个月以后，还不时地有人偶尔进谏。此处「间」作间或、偶尔讲。','choice',false,NULL::user_profile,NULL::user_profile),
(214,'11111111-1111-4111-8111-111111111111','间',2,'「从郦山下，道芷阳间行」（司马迁《鸿门宴》）中「间」的正确释义是？','["从小路", "离间", "参与", "间或，偶尔"]'::jsonb,4,'从小路','句意为：从郦山脚下，取道芷阳从小路走。此处「间」作从小路讲。','choice',false,NULL::user_profile,NULL::user_profile),
(215,'11111111-1111-4111-8111-111111111111','间',2,'「奉命于危难之间」（诸葛亮《出师表》）中「间」的正确释义是？','["空间、时间之内", "期间", "参与", "间或，偶尔"]'::jsonb,4,'期间','句意为：在危机患难期间奉行使命。此处「间」作期间讲。','choice',false,NULL::user_profile,NULL::user_profile),
(216,'11111111-1111-4111-8111-111111111111','间',2,'「遂与外人间隔」（陶渊明《桃花源记》）中「间」的正确释义是？','["空间、时间之内", "离间", "隔离", "间或，偶尔"]'::jsonb,4,'隔离','句意为：于是就同外界的人隔绝了。此处「间」作隔离讲。','choice',false,NULL::user_profile,NULL::user_profile),
(217,'11111111-1111-4111-8111-111111111111','间',2,'「彼节者有间，而刀刃者无厚」（《庖丁解牛》）中「间」的正确释义是？','["空间、时间之内", "离间", "参与", "缝隙，间隙"]'::jsonb,4,'缝隙，间隙','句意为：那牛的骨节有间隙，而刀刃很薄。此处「间」作缝隙、间隙讲。','choice',false,NULL::user_profile,NULL::user_profile),
(218,'11111111-1111-4111-8111-111111111111','见',3,'「始臣之解牛之时，所见无非牛者」（《庖丁解牛》）中「见」的正确释义是？','["看见", "拜见", "动作偏指一方，我", "被"]'::jsonb,4,'看见','句意为：开始我宰牛的时候，眼里所看到的没有不是牛的。此处「见」作看见讲。','choice',false,NULL::user_profile,NULL::user_profile),
(219,'11111111-1111-4111-8111-111111111111','见',3,'「项伯即入见沛公」（司马迁《鸿门宴》）中「见」的正确释义是？','["看见", "拜见", "动作偏指一方，我", "被"]'::jsonb,4,'拜见','句意为：项伯随即进去拜见刘邦。此处「见」作拜见讲。','choice',false,NULL::user_profile,NULL::user_profile),
(220,'11111111-1111-4111-8111-111111111111','见',3,'「君既若见录」（《孔雀东南飞并序》）中「见」的正确释义是？','["看见", "拜见", "动作偏指一方，我", "被"]'::jsonb,4,'动作偏指一方，我','句意为：你既然这样记着我。此处「见」作动作偏指一方，我讲。','choice',false,NULL::user_profile,NULL::user_profile),
(221,'11111111-1111-4111-8111-111111111111','见',3,'「信而见疑，忠而被谤」（司马迁《屈原列传》）中「见」的正确释义是？','["看见", "拜见", "动作偏指一方，我", "被"]'::jsonb,4,'被','句意为：诚信却被怀疑，忠贞却被诽谤。此处「见」作被讲。','choice',false,NULL::user_profile,NULL::user_profile),
(222,'11111111-1111-4111-8111-111111111111','见',3,'「治乱之条贯，靡不毕见」（司马迁《屈原列传》）中「见」的正确释义是？','["看见", "通“现”，显现", "动作偏指一方，我", "被"]'::jsonb,4,'通“现”，显现','句意为：国家治乱兴亡的规律，没有不完全显现出来的。此处「见」通“现”，作显现讲。','choice',false,NULL::user_profile,NULL::user_profile),
(223,'11111111-1111-4111-8111-111111111111','见',3,'「移船相近邀相见」（白居易《琵琶行并序》）中「见」的正确释义是？','["看见", "拜见", "见面", "被"]'::jsonb,4,'见面','句意为：把船移过去靠近，请她过来见面。此处「见」作见面讲。','choice',false,NULL::user_profile,NULL::user_profile),
(224,'11111111-1111-4111-8111-111111111111','见',3,'「卒以此见怀王之终不悟也」（司马迁《屈原列传》）中「见」的正确释义是？','["看见", "拜见", "知晓，看出", "被"]'::jsonb,4,'知晓，看出','句意为：最终由此看出怀王终究没有悔悟。此处「见」作知晓、看出讲。','choice',false,NULL::user_profile,NULL::user_profile),
(225,'11111111-1111-4111-8111-111111111111','解',3,'「庖丁为文惠君解牛」（《庖丁解牛》）中「解」的正确释义是？','["解剖", "解答", "理解", "分开，松开"]'::jsonb,4,'解剖','句意为：庖丁给梁惠王解剖牛。此处「解」作解剖讲。','choice',false,NULL::user_profile,NULL::user_profile),
(226,'11111111-1111-4111-8111-111111111111','解',3,'「师者，所以传道受业解惑也」（韩愈《师说》）中「解」的正确释义是？','["解剖", "解答", "理解", "分开，松开"]'::jsonb,4,'解答','句意为：老师，是用来传授道理、教授学业、解答疑难问题的。此处「解」作解答讲。','choice',false,NULL::user_profile,NULL::user_profile),
(227,'11111111-1111-4111-8111-111111111111','解',3,'「其为惑也，终不解矣」（韩愈《师说》）中「解」的正确释义是？','["解剖", "解答", "理解", "分开，松开"]'::jsonb,4,'理解','句意为：那些成为疑难的问题，最终也不能理解了。此处「解」作理解讲。','choice',false,NULL::user_profile,NULL::user_profile),
(228,'11111111-1111-4111-8111-111111111111','解',3,'「少年大骇，急解令休止」（蒲松龄《促织》）中「解」的正确释义是？','["解剖", "解答", "理解", "分开，松开"]'::jsonb,4,'分开，松开','句意为：少年大惊，急忙分开使它们停止搏斗。此处「解」作分开、松开讲。','choice',false,NULL::user_profile,NULL::user_profile),
(229,'11111111-1111-4111-8111-111111111111','就',3,'「金就砺则利」（《劝学》）中「就」的正确释义是？','["靠近，接近", "赴任", "成就", "走向"]'::jsonb,4,'靠近，接近','句意为：金属制的刀剑拿到磨刀石上去磨就能变得锋利。此处「就」作靠近、接近讲。','choice',false,NULL::user_profile,NULL::user_profile),
(230,'11111111-1111-4111-8111-111111111111','就',3,'「臣具以表闻，辞不就职」（李密《陈情表》）中「就」的正确释义是？','["靠近，接近", "赴任", "成就", "走向"]'::jsonb,4,'赴任','句意为：我将以上苦衷上表报告，加以推辞不去赴任。此处「就」作赴任讲。','choice',false,NULL::user_profile,NULL::user_profile),
(231,'11111111-1111-4111-8111-111111111111','就',3,'「河海不择细流，故能就其深」（李斯《谏逐客书》）中「就」的正确释义是？','["靠近，接近", "赴任", "成就", "走向"]'::jsonb,4,'成就','句意为：江河湖海不舍弃细流，所以能成就它的深邃。此处「就」作成就讲。','choice',false,NULL::user_profile,NULL::user_profile),
(232,'11111111-1111-4111-8111-111111111111','就',3,'「若无罪而就死地」（《齐桓晋文之事》）中「就」的正确释义是？','["靠近，接近", "赴任", "成就", "走向"]'::jsonb,4,'走向','句意为：像这样没有罪过却走向死地。此处「就」作走向讲。','choice',false,NULL::user_profile,NULL::user_profile),
(233,'11111111-1111-4111-8111-111111111111','举',3,'「戍卒叫，函谷举」（杜牧《阿房宫赋》）中「举」的正确释义是？','["被攻占", "举出，举例", "发动", "尽"]'::jsonb,4,'被攻占','句意为：戍边的士卒呐喊起来，函谷关被攻占。此处「举」作被攻占讲。','choice',false,NULL::user_profile,NULL::user_profile),
(234,'11111111-1111-4111-8111-111111111111','举',3,'「举类迩而见义远」（司马迁《屈原列传》）中「举」的正确释义是？','["被攻占", "举出，举例", "发动", "尽"]'::jsonb,4,'举出，举例','句意为：列举的事例浅近而表达的意义深远。此处「举」作举出、举例讲。','choice',false,NULL::user_profile,NULL::user_profile),
(235,'11111111-1111-4111-8111-111111111111','举',3,'「今亡亦死，举大计亦死」（司马迁《陈涉世家》）中「举」的正确释义是？','["被攻占", "举出，举例", "发动", "尽"]'::jsonb,4,'发动','句意为：现在逃跑也是死，发动起义也是死。此处「举」作发动讲。','choice',false,NULL::user_profile,NULL::user_profile),
(236,'11111111-1111-4111-8111-111111111111','举',3,'「杀人如不能举，刑人如恐不胜」（司马迁《鸿门宴》）中「举」的正确释义是？','["被攻占", "举出，举例", "发动", "尽"]'::jsonb,4,'尽','句意为：杀人惟恐不能杀尽，惩罚人惟恐不能用尽酷刑。此处「举」作尽讲。','choice',false,NULL::user_profile,NULL::user_profile),
(237,'11111111-1111-4111-8111-111111111111','举',3,'「此妇无礼节，举动自专由」（《孔雀东南飞并序》）中「举」的正确释义是？','["举止，行为", "举出，举例", "发动", "尽"]'::jsonb,4,'举止，行为','句意为：这个媳妇没有礼节，行为举止自作主张。此处「举」作举止、行为讲。','choice',false,NULL::user_profile,NULL::user_profile),
(238,'11111111-1111-4111-8111-111111111111','举',3,'「莫令事不举」（《孔雀东南飞并序》）中「举」的正确释义是？','["被攻占", "成功", "发动", "尽"]'::jsonb,4,'成功','句意为：不要让事情办不成功。此处「举」作成功讲。','choice',false,NULL::user_profile,NULL::user_profile),
(239,'11111111-1111-4111-8111-111111111111','举',3,'「范增数目项王，举所佩玉玦以示之者三」（司马迁《鸿门宴》）中「举」的正确释义是？','["被攻占", "举出，举例", "举起", "尽"]'::jsonb,4,'举起','句意为：范增多次向项王使眼色，举起他所佩戴的玉玦多次暗示项王。此处「举」作举起讲。','choice',false,NULL::user_profile,NULL::user_profile),
(240,'11111111-1111-4111-8111-111111111111','举',3,'「大喜，笼归，举家庆贺」（蒲松龄《促织》）中「举」的正确释义是？','["被攻占", "举出，举例", "发动", "全，全部"]'::jsonb,4,'全，全部','句意为：成名非常高兴，用笼子装着提回家，全家都庆贺。此处「举」作全、全部讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(241,'11111111-1111-4111-8111-111111111111','举',3,'「吾力足以举百钧，而不足以举一羽」（《齐桓晋文之事》）中「举」的正确释义是？','["被攻占", "举出，举例", "举起", "尽"]'::jsonb,4,'举起','句意为：我的力气足以举起三千斤，却不能够举起一根羽毛。此处「举」作举起讲。','choice',false,NULL::user_profile,NULL::user_profile),
(242,'11111111-1111-4111-8111-111111111111','绝',3,'「率妻子邑人来此绝境」（陶渊明《桃花源记》）中「绝」的正确释义是？','["隔绝的", "断绝邦交", "陡峭的", "横渡"]'::jsonb,4,'隔绝的','句意为：带领妻子儿女和同乡人来到这与世隔绝的地方。此处「绝」作隔绝的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(243,'11111111-1111-4111-8111-111111111111','绝',3,'「楚诚能绝齐」（司马迁《屈原列传》）中「绝」的正确释义是？','["隔绝的", "断绝邦交", "陡峭的", "横渡"]'::jsonb,4,'断绝邦交','句意为：楚国如果真能与齐国断绝邦交。此处「绝」作断绝邦交讲。','choice',false,NULL::user_profile,NULL::user_profile),
(244,'11111111-1111-4111-8111-111111111111','绝',3,'「独与迈乘小舟至绝壁下」（苏轼《石钟山记》）中「绝」的正确释义是？','["隔绝的", "断绝邦交", "陡峭的", "横渡"]'::jsonb,4,'陡峭的','句意为：我单独和苏迈坐着小船到陡峭的断壁下面。此处「绝」作陡峭的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(245,'11111111-1111-4111-8111-111111111111','绝',3,'「非能水也，而绝江河」（《劝学》）中「绝」的正确释义是？','["隔绝的", "断绝邦交", "陡峭的", "横渡"]'::jsonb,4,'横渡','句意为：并不善于游泳，却可以横渡江河。此处「绝」作横渡讲。','choice',false,NULL::user_profile,NULL::user_profile),
(246,'11111111-1111-4111-8111-111111111111','绝',3,'「冰泉冷涩弦凝绝」（白居易《琵琶行并序》）中「绝」的正确释义是？','["隔绝的", "停止", "陡峭的", "横渡"]'::jsonb,4,'停止','句意为：好像冰泉冷涩琵琶声开始凝结停止。此处「绝」作停止讲。','choice',false,NULL::user_profile,NULL::user_profile),
(247,'11111111-1111-4111-8111-111111111111','绝',3,'「而心目耳力俱穷，绝无踪响」（蒲松龄《促织》）中「绝」的正确释义是？','["隔绝的", "断绝邦交", "完全，全然", "横渡"]'::jsonb,4,'完全，全然','句意为：心力、视力、耳力都用尽了，完全没有蟋蟀的踪迹和声响。此处「绝」作完全、全然讲。','choice',false,NULL::user_profile,NULL::user_profile),
(248,'11111111-1111-4111-8111-111111111111','堪',3,'「妾不堪驱使」（《孔雀东南飞并序》）中「堪」的正确释义是？','["忍受，经得起", "能够", "胜任"]'::jsonb,3,'忍受，经得起','句意为：我不能忍受你家的使唤。此处「堪」作忍受、经得起讲。','choice',false,NULL::user_profile,NULL::user_profile),
(249,'11111111-1111-4111-8111-111111111111','堪',3,'「出师一表真名世，千载谁堪伯仲间」（陆游《书愤》）中「堪」的正确释义是？','["忍受，经得起", "能够", "胜任"]'::jsonb,3,'能够','句意为：出师表真可谓名传后世，千年来有谁能够与他相提并论呢？此处「堪」作能够讲。','choice',false,NULL::user_profile,NULL::user_profile),
(250,'11111111-1111-4111-8111-111111111111','堪',3,'「不堪吏人妇，岂合令郎君」（《孔雀东南飞并序》）中「堪」的正确释义是？','["忍受，经得起", "能够", "胜任"]'::jsonb,3,'胜任','句意为：连做小吏的妻子都不能胜任，怎能配得上贵家公子呢？此处「堪」作胜任讲。','choice',false,NULL::user_profile,NULL::user_profile),
(251,'11111111-1111-4111-8111-111111111111','堪',3,'「可堪回首，佛狸祠下，一片神鸦社鼓」（辛弃疾《永遇乐·京口北固亭怀古》）中「堪」的正确释义是？','["忍受，经得起", "能够", "胜任"]'::jsonb,3,'能够','句意为：怎么能够回首啊，佛狸祠下，一片神鸦叫声和社日的鼓声！此处「堪」作能够讲。','choice',false,NULL::user_profile,NULL::user_profile),
(252,'11111111-1111-4111-8111-111111111111','克',3,'「能克终者盖寡」（魏征《谏太宗十思疏》）中「克」的正确释义是？','["能够", "战胜", "克制"]'::jsonb,3,'能够','句意为：能够坚持到底的大概很少。此处「克」作能够讲。','choice',false,NULL::user_profile,NULL::user_profile),
(253,'11111111-1111-4111-8111-111111111111','克',3,'「既克，公问其故」（《曹刿论战》）中「克」的正确释义是？','["能够", "战胜", "克制"]'::jsonb,3,'战胜','句意为：战胜齐军后，鲁庄公问他这样做的原因。此处「克」作战胜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(254,'11111111-1111-4111-8111-111111111111','克',3,'「克己复礼为仁」（《论语十二章》）中「克」的正确释义是？','["能够", "战胜", "克制"]'::jsonb,3,'克制','句意为：克制自己，使言行举止符合于礼，就是仁。此处「克」作克制讲。','choice',false,NULL::user_profile,NULL::user_profile),
(255,'11111111-1111-4111-8111-111111111111','类',3,'「举类迩而见义远」（司马迁《屈原列传》）中「类」的正确释义是？','["事例", "像，类似", "种类"]'::jsonb,3,'事例','句意为：列举的事例浅近而表达的意义深远。此处「类」作事例讲。','choice',false,NULL::user_profile,NULL::user_profile),
(256,'11111111-1111-4111-8111-111111111111','类',3,'「何竟日默默在此，大类女郎也」（归有光《项脊轩志》）中「类」的正确释义是？','["事例", "像，类似", "种类"]'::jsonb,3,'像，类似','句意为：为什么整天默默地在这里，太像个女孩子了。此处「类」作像、类似讲。','choice',false,NULL::user_profile,NULL::user_profile),
(257,'11111111-1111-4111-8111-111111111111','类',3,'「俯察品类之盛」（王羲之《兰亭集序》）中「类」的正确释义是？','["事例", "像，类似", "种类"]'::jsonb,3,'种类','句意为：低头观察大地上繁多的万物种类。此处「类」作种类讲。','choice',false,NULL::user_profile,NULL::user_profile),
(258,'11111111-1111-4111-8111-111111111111','类',3,'「中绘殿阁，类兰若」（蒲松龄《促织》）中「类」的正确释义是？','["事例", "好像，类似", "种类"]'::jsonb,3,'好像，类似','句意为：中间画着殿阁，好像寺庙。此处「类」作好像、类似讲。','choice',false,NULL::user_profile,NULL::user_profile),
(259,'11111111-1111-4111-8111-111111111111','怜',3,'「自名秦罗敷，可怜体无比」（《孔雀东南飞并序》）中「怜」的正确释义是？','["可爱", "怜悯，爱惜", "疼爱"]'::jsonb,3,'可爱','句意为：自己取名叫秦罗敷，姿态可爱无比。此处「怜」作可爱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(260,'11111111-1111-4111-8111-111111111111','怜',3,'「若甚怜焉，而卒以祸」（柳宗元《种树郭橐驼传》）中「怜」的正确释义是？','["可爱", "怜悯，爱惜", "疼爱"]'::jsonb,3,'怜悯，爱惜','句意为：好像很爱惜它，最终却给它造成了灾祸。此处「怜」作怜悯、爱惜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(261,'11111111-1111-4111-8111-111111111111','怜',3,'「丈夫亦爱怜其少子」（《触龙说赵太后》）中「怜」的正确释义是？','["可爱", "怜悯，爱惜", "疼爱"]'::jsonb,3,'疼爱','句意为：男子汉也疼爱他的小儿子吗？此处「怜」作疼爱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(262,'11111111-1111-4111-8111-111111111111','怜',3,'「楚人怜之」（司马迁《陈涉世家》）中「怜」的正确释义是？','["可爱", "爱戴", "疼爱"]'::jsonb,3,'爱戴','句意为：楚国人都爱戴他。此处「怜」作爱戴讲。','choice',false,NULL::user_profile,NULL::user_profile),
(263,'11111111-1111-4111-8111-111111111111','弥',3,'「拥众数万，马畜弥山」（班固《苏武传》）中「弥」的正确释义是？','["满，遍布", "越发，更加"]'::jsonb,2,'满，遍布','句意为：拥有部众几万人，马和牲畜满山遍野。此处「弥」作满、遍布讲。','choice',false,NULL::user_profile,NULL::user_profile),
(264,'11111111-1111-4111-8111-111111111111','弥',3,'「奉之弥繁，侵之愈急」（苏洵《六国论》）中「弥」的正确释义是？','["满，遍布", "越发，更加"]'::jsonb,2,'越发，更加','句意为：送给秦国的土地越多，秦国侵犯它们就越急迫。此处「弥」作越发、更加讲。','choice',false,NULL::user_profile,NULL::user_profile),
(265,'11111111-1111-4111-8111-111111111111','弥',3,'「夜雪初霁，荠麦弥望」（姜夔《扬州慢》）中「弥」的正确释义是？','["满，全", "越发，更加"]'::jsonb,2,'满，全','句意为：夜雪初晴，满眼都是荠菜和麦子。此处「弥」作满、全讲。','choice',false,NULL::user_profile,NULL::user_profile),
(266,'11111111-1111-4111-8111-111111111111','莫',3,'「保民而王，莫之能御也」（《齐桓晋文之事》）中「莫」的正确释义是？','["没有谁", "不要", "没有", "通“暮”，晚"]'::jsonb,4,'没有谁','句意为：安抚百姓实行王道，没有谁能阻挡他。此处「莫」作没有谁讲。','choice',false,NULL::user_profile,NULL::user_profile),
(267,'11111111-1111-4111-8111-111111111111','莫',3,'「莫令事不举」（《孔雀东南飞并序》）中「莫」的正确释义是？','["没有谁", "不要", "没有", "通“暮”，晚"]'::jsonb,4,'不要','句意为：不要让事情办不成功。此处「莫」作不要讲。','choice',false,NULL::user_profile,NULL::user_profile),
(268,'11111111-1111-4111-8111-111111111111','莫',3,'「而卒莫消长也」（苏轼《赤壁赋》）中「莫」的正确释义是？','["没有谁", "不要", "没有", "通“暮”，晚"]'::jsonb,4,'没有','句意为：但终究没有增减。此处「莫」作没有讲。','choice',false,NULL::user_profile,NULL::user_profile),
(269,'11111111-1111-4111-8111-111111111111','莫',3,'「莫春者，春服既成」（《子路、曾皙、冉有、公西华侍坐》）中「莫」的正确释义是？','["没有谁", "不要", "没有", "通“暮”，晚"]'::jsonb,4,'通“暮”，晚','句意为：暮春时节，春天的衣服已经穿定了。此处「莫」通“暮”，作晚讲。','choice',false,NULL::user_profile,NULL::user_profile),
(270,'11111111-1111-4111-8111-111111111111','莫',3,'「成仓猝莫知所救，顿足失色」（蒲松龄《促织》）中「莫」的正确释义是？','["没有谁", "不", "没有", "通“暮”，晚"]'::jsonb,4,'不','句意为：成名仓促间不知道怎么救，跺着脚脸色都变了。此处「莫」作不讲。','choice',false,NULL::user_profile,NULL::user_profile),
(271,'11111111-1111-4111-8111-111111111111','莫',3,'「至莫夜月明，独与迈乘小舟至绝壁下」（苏轼《石钟山记》）中「莫」的正确释义是？','["没有谁", "不要", "没有", "通“暮”，夜晚"]'::jsonb,4,'通“暮”，夜晚','句意为：到了晚上月光明亮，我单独和苏迈坐着小船到断壁下面。此处「莫」通“暮”，作夜晚讲。','choice',false,NULL::user_profile,NULL::user_profile),
(272,'11111111-1111-4111-8111-111111111111','乃',3,'「尔其无忘乃父之志」（欧阳修《五代史伶官传序》）中「乃」的正确释义是？','["你的", "是，表判断", "才", "竟然"]'::jsonb,4,'你的','句意为：你一定不要忘记你父亲的志向。此处「乃」作你的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(273,'11111111-1111-4111-8111-111111111111','乃',3,'「无伤也，是乃仁术也」（《齐桓晋文之事》）中「乃」的正确释义是？','["你的", "是，表判断", "才", "竟然"]'::jsonb,4,'是，表判断','句意为：没有关系，这就是行仁政的途径啊。此处「乃」作是、表判断讲。','choice',false,NULL::user_profile,NULL::user_profile),
(274,'11111111-1111-4111-8111-111111111111','乃',3,'「度我至军中，公乃入」（司马迁《鸿门宴》）中「乃」的正确释义是？','["你的", "是，表判断", "才", "竟然"]'::jsonb,4,'才','句意为：估计我回到军营里，你才进去。此处「乃」作才讲。','choice',false,NULL::user_profile,NULL::user_profile),
(275,'11111111-1111-4111-8111-111111111111','乃',3,'「而陋者乃以斧斤考击求之」（苏轼《石钟山记》）中「乃」的正确释义是？','["你的", "是，表判断", "才", "竟然"]'::jsonb,4,'竟然','句意为：而浅陋的人竟然用斧头敲打石头来寻求石钟山得名的原因。此处「乃」作竟然讲。','choice',false,NULL::user_profile,NULL::user_profile),
(276,'11111111-1111-4111-8111-111111111111','乃',3,'「刿曰：『肉食者鄙，未能远谋。』乃入见」（《曹刿论战》）中「乃」的正确释义是？','["你的", "是，表判断", "于是，就", "竟然"]'::jsonb,4,'于是，就','句意为：曹刿说：『当权的人见识短浅，不能深谋远虑。』于是入朝去见鲁庄公。此处「乃」作于是、就讲。','choice',false,NULL::user_profile,NULL::user_profile),
(277,'11111111-1111-4111-8111-111111111111','内',3,'「内外多置小门墙」（归有光《项脊轩志》）中「内」的正确释义是？','["里面", "朝廷内部", "通“纳”，接纳", "内心"]'::jsonb,4,'里面','句意为：在院子里面和外面设置了许多小门和围墙。此处「内」作里面讲。','choice',false,NULL::user_profile,NULL::user_profile),
(278,'11111111-1111-4111-8111-111111111111','内',3,'「故内惑于郑袖，外欺于张仪」（司马迁《屈原列传》）中「内」的正确释义是？','["里面", "朝廷内部", "通“纳”，接纳", "内心"]'::jsonb,4,'朝廷内部','句意为：所以在朝廷内部被郑袖迷惑，在外面被张仪欺骗。此处「内」作朝廷内部讲。','choice',false,NULL::user_profile,NULL::user_profile),
(279,'11111111-1111-4111-8111-111111111111','内',3,'「距关，毋内诸侯」（司马迁《鸿门宴》）中「内」的正确释义是？','["里面", "朝廷内部", "通“纳”，接纳", "内心"]'::jsonb,4,'通“纳”，接纳','句意为：守住函谷关，不要接纳诸侯进来。此处「内」通“纳”，作接纳讲。','choice',false,NULL::user_profile,NULL::user_profile),
(280,'11111111-1111-4111-8111-111111111111','内',3,'「见不贤而内自省也」（《论语十二章》）中「内」的正确释义是？','["里面", "朝廷内部", "通“纳”，接纳", "内心"]'::jsonb,4,'内心','句意为：看见没有德行的人，内心就要反省自己是否有同样的错误。此处「内」作内心讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(281,'11111111-1111-4111-8111-111111111111','内',3,'「内立法度，务耕织」（贾谊《过秦论》）中「内」的正确释义是？','["里面", "在国内", "通“纳”，接纳", "内心"]'::jsonb,4,'在国内','句意为：在国内建立法律制度，致力于耕种纺织。此处「内」作在国内讲。','choice',false,NULL::user_profile,NULL::user_profile),
(282,'11111111-1111-4111-8111-111111111111','内',3,'「亡走赵，赵不内」（司马迁《屈原列传》）中「内」的正确释义是？','["里面", "朝廷内部", "收留，接纳", "内心"]'::jsonb,4,'收留，接纳','句意为：逃跑到赵国，赵国不肯收留。此处「内」作收留、接纳讲。','choice',false,NULL::user_profile,NULL::user_profile),
(283,'11111111-1111-4111-8111-111111111111','期',3,'「备极护爱，留待限期」（蒲松龄《促织》）中「期」的正确释义是？','["期限", "至，及", "一周年", "穿一年孝服的亲属"]'::jsonb,4,'期限','句意为：成名极其爱护，留着等待官府限定的日期。此处「期」作期限讲。','choice',false,NULL::user_profile,NULL::user_profile),
(284,'11111111-1111-4111-8111-111111111111','期',3,'「况修短随化，终期于尽」（王羲之《兰亭集序》）中「期」的正确释义是？','["期限", "至，及", "一周年", "穿一年孝服的亲属"]'::jsonb,4,'至，及','句意为：何况寿命长短听凭造化，最终都将走到尽头。此处「期」作至、及讲。','choice',false,NULL::user_profile,NULL::user_profile),
(285,'11111111-1111-4111-8111-111111111111','期',3,'「期年之后，虽欲言，无可进者」（《邹忌讽齐王纳谏》）中「期」的正确释义是？','["期限", "至，及", "一周年", "穿一年孝服的亲属"]'::jsonb,4,'一周年','句意为：满一年以后，即使有人想进谏，也没有什么可说的了。此处「期」作一周年讲。','choice',false,NULL::user_profile,NULL::user_profile),
(286,'11111111-1111-4111-8111-111111111111','期',3,'「外无期功强近之亲」（李密《陈情表》）中「期」的正确释义是？','["期限", "至，及", "一周年", "穿一年孝服的亲属"]'::jsonb,4,'穿一年孝服的亲属','句意为：在外面没有比较亲近的亲戚。此处「期」指穿一年孝服的亲属。','choice',false,NULL::user_profile,NULL::user_profile),
(287,'11111111-1111-4111-8111-111111111111','期',3,'「富贵非吾愿，帝乡不可期」（陶渊明《归去来兮辞并序》）中「期」的正确释义是？','["期限", "至，及", "期许，盼望", "穿一年孝服的亲属"]'::jsonb,4,'期许，盼望','句意为：富贵不是我的愿望，神仙居住的地方也不可盼望。此处「期」作期许、盼望讲。','choice',false,NULL::user_profile,NULL::user_profile),
(288,'11111111-1111-4111-8111-111111111111','奇',3,'「以事秦之心礼天下之奇才」（苏洵《六国论》）中「奇」的正确释义是？','["杰出的", "以……为奇", "适宜", "珍贵的"]'::jsonb,4,'杰出的','句意为：用侍奉秦国的心来礼遇天下杰出的人才。此处「奇」作杰出的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(289,'11111111-1111-4111-8111-111111111111','奇',3,'「每闻琴瑟之声，则应节而舞。益奇之」（蒲松龄《促织》）中「奇」的正确释义是？','["杰出的", "以……为奇", "适宜", "珍贵的"]'::jsonb,4,'以……为奇','句意为：蟋蟀听到琴瑟的声音，就会随着节拍跳舞。成名更加认为它奇特。此处「奇」作以……为奇讲。','choice',false,NULL::user_profile,NULL::user_profile),
(290,'11111111-1111-4111-8111-111111111111','奇',3,'「今日违情义，恐此事非奇」（《孔雀东南飞并序》）中「奇」的正确释义是？','["杰出的", "以……为奇", "适宜", "珍贵的"]'::jsonb,4,'适宜','句意为：今天违背情义，恐怕这件事不适宜。此处「奇」作适宜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(291,'11111111-1111-4111-8111-111111111111','奇',3,'「居为奇货」（蒲松龄《促织》）中「奇」的正确释义是？','["杰出的", "以……为奇", "适宜", "珍贵的"]'::jsonb,4,'珍贵的','句意为：把它储存起来，当作珍贵的货物。此处「奇」作珍贵的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(292,'11111111-1111-4111-8111-111111111111','迁',3,'「顷襄王怒而迁之」（司马迁《屈原列传》）中「迁」的正确释义是？','["流放", "改变", "升官", "贬官"]'::jsonb,4,'流放','句意为：顷襄王发怒，就流放了屈原。此处「迁」作流放讲。','choice',false,NULL::user_profile,NULL::user_profile),
(293,'11111111-1111-4111-8111-111111111111','迁',3,'「终继五国迁灭」（苏洵《六国论》）中「迁」的正确释义是？','["流放", "改变", "升官", "贬官"]'::jsonb,4,'改变','句意为：最终也随着五国灭亡而改变了国运。此处「迁」作改变讲。','choice',false,NULL::user_profile,NULL::user_profile),
(294,'11111111-1111-4111-8111-111111111111','迁',3,'「贺卿得高迁」（《孔雀东南飞并序》）中「迁」的正确释义是？','["流放", "改变", "升官", "贬官"]'::jsonb,4,'升官','句意为：恭喜你得到高升。此处「迁」作升官讲。','choice',false,NULL::user_profile,NULL::user_profile),
(295,'11111111-1111-4111-8111-111111111111','迁',3,'「是夕始觉有迁谪意」（白居易《琵琶行并序》）中「迁」的正确释义是？','["流放", "改变", "升官", "贬官"]'::jsonb,4,'贬官','句意为：这天晚上才感觉到被贬官流放的意味。此处「迁」作贬官讲。','choice',false,NULL::user_profile,NULL::user_profile),
(296,'11111111-1111-4111-8111-111111111111','迁',3,'「而迁徙之徒也」（贾谊《过秦论》）中「迁」的正确释义是？','["流放", "改变", "升官", "被征发、流放的人"]'::jsonb,4,'被征发、流放的人','句意为：是被征发戍边的人。此处「迁」作被征发、流放的人讲。','choice',false,NULL::user_profile,NULL::user_profile),
(297,'11111111-1111-4111-8111-111111111111','请',3,'「王请度之」（《齐桓晋文之事》）中「请」的正确释义是？','["请允许我", "请求", "请教"]'::jsonb,3,'请允许我','句意为：请大王考虑一下这件事。此处「请」作请允许我讲。','choice',false,NULL::user_profile,NULL::user_profile),
(298,'11111111-1111-4111-8111-111111111111','请',3,'「子犯请击之」（《烛之武退秦师》）中「请」的正确释义是？','["请允许我", "请求", "请教"]'::jsonb,3,'请求','句意为：子犯请求攻打秦军。此处「请」作请求讲。','choice',false,NULL::user_profile,NULL::user_profile),
(299,'11111111-1111-4111-8111-111111111111','请',3,'「俯身倾耳以请」（宋濂《送东阳马生序》）中「请」的正确释义是？','["请允许我", "请求", "请教"]'::jsonb,3,'请教','句意为：弯下身子，侧着耳朵来请教。此处「请」作请教讲。','choice',false,NULL::user_profile,NULL::user_profile),
(300,'11111111-1111-4111-8111-111111111111','请',3,'「请从吏夜归」（杜甫《石壕吏》）中「请」的正确释义是？','["请允许我", "请求", "请教"]'::jsonb,3,'请允许我','句意为：请允许我跟从你们连夜回去。此处「请」作请允许我讲。','choice',false,NULL::user_profile,NULL::user_profile),
(301,'11111111-1111-4111-8111-111111111111','穷',3,'「人穷则反本」（司马迁《屈原列传》）中「穷」的正确释义是？','["处境困窘", "贫穷", "穷尽", "走到尽头"]'::jsonb,4,'处境困窘','句意为：人处境困窘就会追念本源。此处「穷」作处境困窘讲。','choice',false,NULL::user_profile,NULL::user_profile),
(302,'11111111-1111-4111-8111-111111111111','穷',3,'「所识穷乏者得我欤」（《鱼我所欲也》）中「穷」的正确释义是？','["处境困窘", "贫穷", "穷尽", "走到尽头"]'::jsonb,4,'贫穷','句意为：所认识的贫穷的人感激我吗？此处「穷」作贫穷讲。','choice',false,NULL::user_profile,NULL::user_profile),
(303,'11111111-1111-4111-8111-111111111111','穷',3,'「羡长江之无穷」（苏轼《赤壁赋》）中「穷」的正确释义是？','["处境困窘", "贫穷", "穷尽", "走到尽头"]'::jsonb,4,'穷尽','句意为：羡慕长江的没有穷尽。此处「穷」作穷尽讲。','choice',false,NULL::user_profile,NULL::user_profile),
(304,'11111111-1111-4111-8111-111111111111','穷',3,'「复前行，欲穷其林」（陶渊明《桃花源记》）中「穷」的正确释义是？','["处境困窘", "贫穷", "穷尽", "走到尽头"]'::jsonb,4,'走到尽头','句意为：继续往前走，想要走到那片林子的尽头。此处「穷」作走到尽头讲。','choice',false,NULL::user_profile,NULL::user_profile),
(305,'11111111-1111-4111-8111-111111111111','穷',3,'「穷发之北」（《逍遥游》）中「穷」的正确释义是？','["处境困窘", "贫穷", "穷尽", "荒远偏僻的"]'::jsonb,4,'荒远偏僻的','句意为：在那草木不生的北方。此处「穷」作荒远偏僻的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(306,'11111111-1111-4111-8111-111111111111','去',3,'「欲呼张良与俱去」（司马迁《鸿门宴》）中「去」的正确释义是？','["离开", "过去的", "距离", "表趋向"]'::jsonb,4,'离开','句意为：想要叫张良和他一起离开。此处「去」作离开讲。','choice',false,NULL::user_profile,NULL::user_profile),
(307,'11111111-1111-4111-8111-111111111111','去',3,'「我从去年辞帝京」（白居易《琵琶行并序》）中「去」的正确释义是？','["离开", "过去的", "距离", "表趋向"]'::jsonb,4,'过去的','句意为：我自从去年离开京城。此处「去」作过去的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(308,'11111111-1111-4111-8111-111111111111','去',3,'「沛公军在霸上，相去四十里」（司马迁《鸿门宴》）中「去」的正确释义是？','["离开", "过去的", "距离", "表趋向"]'::jsonb,4,'距离','句意为：刘邦的军队驻扎在霸上，距离这里四十里。此处「去」作距离讲。','choice',false,NULL::user_profile,NULL::user_profile),
(309,'11111111-1111-4111-8111-111111111111','去',3,'「风流总被雨打风吹去」（辛弃疾《永遇乐》）中「去」的正确释义是？','["离开", "过去的", "距离", "表趋向"]'::jsonb,4,'表趋向','句意为：英雄的业绩总被雨打风吹而逝去。此处「去」表趋向。','choice',false,NULL::user_profile,NULL::user_profile),
(310,'11111111-1111-4111-8111-111111111111','去',3,'「汝可去应之」（《孔雀东南飞并序》）中「去」的正确释义是？','["离开", "过去的", "前往", "表趋向"]'::jsonb,4,'前往','句意为：你可以前去答应他。此处「去」作前往讲。','choice',false,NULL::user_profile,NULL::user_profile),
(311,'11111111-1111-4111-8111-111111111111','劝',3,'「且举世誉之而不加劝」（《逍遥游》）中「劝」的正确释义是？','["勉励", "劝说"]'::jsonb,2,'勉励','句意为：全社会的人都称赞他，他也并不因此而更加勉励。此处「劝」作勉励讲。','choice',false,NULL::user_profile,NULL::user_profile),
(312,'11111111-1111-4111-8111-111111111111','劝',3,'「怀王稚子子兰劝王」（司马迁《屈原列传》）中「劝」的正确释义是？','["勉励", "劝说"]'::jsonb,2,'劝说','句意为：怀王的小儿子子兰劝说怀王。此处「劝」作劝说讲。','choice',false,NULL::user_profile,NULL::user_profile),
(313,'11111111-1111-4111-8111-111111111111','却',4,'「后秦击赵者再，李牧连却之」（苏洵《六国论》）中「却」的正确释义是？','["使……退却，击退", "再，还", "拒绝", "退下"]'::jsonb,4,'使……退却，击退','句意为：后来秦国两次攻打赵国，李牧接连击退了它。此处「却」作使……退却、击退讲。','choice',false,NULL::user_profile,NULL::user_profile),
(314,'11111111-1111-4111-8111-111111111111','却',4,'「何当共剪西窗烛，却话巴山夜雨时」（李商隐《夜雨寄北》）中「却」的正确释义是？','["使……退却，击退", "再，还", "拒绝", "退下"]'::jsonb,4,'再，还','句意为：什么时候我们才能一起坐在家里的西窗下共剪烛花，再叙说巴山夜雨时的情景呢？此处「却」作再、还讲。','choice',false,NULL::user_profile,NULL::user_profile),
(315,'11111111-1111-4111-8111-111111111111','却',4,'「向使四君却客而不内」（李斯《谏逐客书》）中「却」的正确释义是？','["使……退却，击退", "再，还", "拒绝", "退下"]'::jsonb,4,'拒绝','句意为：假使这四位君主拒绝客卿而不接纳。此处「却」作拒绝讲。','choice',false,NULL::user_profile,NULL::user_profile),
(316,'11111111-1111-4111-8111-111111111111','却',4,'「却与小姑别」（《孔雀东南飞并序》）中「却」的正确释义是？','["使……退却，击退", "再，还", "拒绝", "退下"]'::jsonb,4,'退下','句意为：退下来又和小姑告别。此处「却」作退下讲。','choice',false,NULL::user_profile,NULL::user_profile),
(317,'11111111-1111-4111-8111-111111111111','如',4,'「举以予人，如弃草芥」（苏洵《六国论》）中「如」的正确释义是？','["像", "比得上", "去往", "或者"]'::jsonb,4,'像','句意为：拿它来送给别人，像扔掉小草一样。此处「如」作像讲。','choice',false,NULL::user_profile,NULL::user_profile),
(318,'11111111-1111-4111-8111-111111111111','如',4,'「弟子不必不如师」（韩愈《师说》）中「如」的正确释义是？','["像", "比得上", "去往", "或者"]'::jsonb,4,'比得上','句意为：学生不一定比不上老师。此处「如」作比得上讲。','choice',false,NULL::user_profile,NULL::user_profile),
(319,'11111111-1111-4111-8111-111111111111','如',4,'「纵一苇之所如」（苏轼《赤壁赋》）中「如」的正确释义是？','["像", "比得上", "去往", "或者"]'::jsonb,4,'去往','句意为：任凭小船飘去往它要去的地方。此处「如」作去往讲。','choice',false,NULL::user_profile,NULL::user_profile),
(320,'11111111-1111-4111-8111-111111111111','如',4,'「沛公默然曰：固不如也」（司马迁《鸿门宴》）中「如」的正确释义是？','["像", "比得上", "去往", "或者"]'::jsonb,4,'比得上','句意为：刘邦沉默了一会儿说：本来就比不上啊。此处「如」作比得上讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(321,'11111111-1111-4111-8111-111111111111','如',4,'「如会同，端章甫」（《子路、曾皙、冉有、公西华侍坐》）中「如」的正确释义是？','["像", "比得上", "去往", "或者"]'::jsonb,4,'或者','句意为：或者是诸侯会盟及朝见天子的时候，我愿意穿着礼服，戴着礼帽。此处「如」作或者讲。','choice',false,NULL::user_profile,NULL::user_profile),
(322,'11111111-1111-4111-8111-111111111111','若',4,'「视之，形若土狗」（蒲松龄《促织》）中「若」的正确释义是？','["好像", "你", "比得上", "……的样子"]'::jsonb,4,'好像','句意为：仔细看它，形状好像蝼蛄。此处「若」作好像讲。','choice',false,NULL::user_profile,NULL::user_profile),
(323,'11111111-1111-4111-8111-111111111111','若',4,'「久不见若影」（归有光《项脊轩志》）中「若」的正确释义是？','["好像", "你", "比得上", "……的样子"]'::jsonb,4,'你','句意为：好久没有见到你的身影了。此处「若」作你讲。','choice',false,NULL::user_profile,NULL::user_profile),
(324,'11111111-1111-4111-8111-111111111111','若',4,'「故不我若也」（柳宗元《种树郭橐驼传》）中「若」的正确释义是？','["好像", "你", "比得上", "……的样子"]'::jsonb,4,'比得上','句意为：所以他们比不上我啊。此处「若」作比得上讲。','choice',false,NULL::user_profile,NULL::user_profile),
(325,'11111111-1111-4111-8111-111111111111','若',4,'「桑之未落，其叶沃若」（《氓》）中「若」的正确释义是？','["好像", "你", "比得上", "……的样子"]'::jsonb,4,'……的样子','句意为：桑树叶子未落时，缀满枝头绿莹莹的样子。此处「若」作……的样子讲。','choice',false,NULL::user_profile,NULL::user_profile),
(326,'11111111-1111-4111-8111-111111111111','若',4,'「不者，若属皆且为所虏」（司马迁《鸿门宴》）中「若」的正确释义是？','["好像", "你们", "比得上", "……的样子"]'::jsonb,4,'你们','句意为：不然的话，你们都将被他俘虏。此处「若」作你们讲。','choice',false,NULL::user_profile,NULL::user_profile),
(327,'11111111-1111-4111-8111-111111111111','善',4,'「轻捷善斗」（蒲松龄《促织》）中「善」的正确释义是？','["擅长", "擦拭", "交好", "善行"]'::jsonb,4,'擅长','句意为：动作轻快敏捷，擅长搏斗。此处「善」作擅长讲。','choice',false,NULL::user_profile,NULL::user_profile),
(328,'11111111-1111-4111-8111-111111111111','善',4,'「善刀而藏之」（《庖丁解牛》）中「善」的正确释义是？','["擅长", "擦拭", "交好", "善行"]'::jsonb,4,'擦拭','句意为：把刀擦拭干净收藏起来。此处「善」作擦拭讲。','choice',false,NULL::user_profile,NULL::user_profile),
(329,'11111111-1111-4111-8111-111111111111','善',4,'「素善留侯张良」（司马迁《鸿门宴》）中「善」的正确释义是？','["擅长", "擦拭", "交好", "善行"]'::jsonb,4,'交好','句意为：一向与留侯张良交好。此处「善」作交好讲。','choice',false,NULL::user_profile,NULL::user_profile),
(330,'11111111-1111-4111-8111-111111111111','善',4,'「积善成德」（《劝学》）中「善」的正确释义是？','["擅长", "擦拭", "交好", "善行"]'::jsonb,4,'善行','句意为：积累善行养成高尚的品德。此处「善」作善行讲。','choice',false,NULL::user_profile,NULL::user_profile),
(331,'11111111-1111-4111-8111-111111111111','善',4,'「不如因善遇之」（司马迁《鸿门宴》）中「善」的正确释义是？','["擅长", "好好地", "交好", "善行"]'::jsonb,4,'好好地','句意为：不如趁此好好地对待他。此处「善」作好好地讲。','choice',false,NULL::user_profile,NULL::user_profile),
(332,'11111111-1111-4111-8111-111111111111','善',4,'「善万物之得时」（陶渊明《归去来兮辞并序》）中「善」的正确释义是？','["擅长", "擦拭", "羡慕", "善行"]'::jsonb,4,'羡慕','句意为：羡慕自然界万物顺应天时茁壮成长。此处「善」作羡慕讲。','choice',false,NULL::user_profile,NULL::user_profile),
(333,'11111111-1111-4111-8111-111111111111','少',4,'「邻国之民不加少」（《寡人之于国也》）中「少」的正确释义是？','["减少", "缺少", "年少", "一会儿"]'::jsonb,4,'减少','句意为：邻国的百姓没有更少。此处「少」作减少讲。','choice',false,NULL::user_profile,NULL::user_profile),
(334,'11111111-1111-4111-8111-111111111111','少',4,'「山多石，少土」（姚鼐《登泰山记》）中「少」的正确释义是？','["减少", "缺少", "年少", "一会儿"]'::jsonb,4,'缺少','句意为：山上石头多，泥土少。此处「少」作缺少讲。','choice',false,NULL::user_profile,NULL::user_profile),
(335,'11111111-1111-4111-8111-111111111111','少',4,'「无长无少」（韩愈《师说》）中「少」的正确释义是？','["减少", "缺少", "年少", "一会儿"]'::jsonb,4,'年少','句意为：无论年长年少。此处「少」作年少讲。','choice',false,NULL::user_profile,NULL::user_profile),
(336,'11111111-1111-4111-8111-111111111111','少',4,'「少焉，月出于东山之上」（苏轼《赤壁赋》）中「少」的正确释义是？','["减少", "缺少", "年少", "一会儿"]'::jsonb,4,'一会儿','句意为：不一会儿，月亮从东山上升起。此处「少」作一会儿讲。','choice',false,NULL::user_profile,NULL::user_profile),
(337,'11111111-1111-4111-8111-111111111111','少',4,'「少长咸集」（王羲之《兰亭集序》）中「少」的正确释义是？','["减少", "缺少", "年少的人", "一会儿"]'::jsonb,4,'年少的人','句意为：年少的和年长的都聚集在这里。此处「少」作年少的人讲。','choice',false,NULL::user_profile,NULL::user_profile),
(338,'11111111-1111-4111-8111-111111111111','涉',4,'「送子涉淇，至于顿丘」（《氓》）中「涉」的正确释义是？','["渡过", "经历，经过", "漫步，游览"]'::jsonb,3,'渡过','句意为：送你渡过淇水，一直送到顿丘。此处「涉」作渡过讲。','choice',false,NULL::user_profile,NULL::user_profile),
(339,'11111111-1111-4111-8111-111111111111','涉',4,'「涉旬月，迫季冬」（司马迁《报任安书》）中「涉」的正确释义是？','["渡过", "经历，经过", "漫步，游览"]'::jsonb,3,'经历，经过','句意为：经过了一个多月，临近十二月。此处「涉」作经历、经过讲。','choice',false,NULL::user_profile,NULL::user_profile),
(340,'11111111-1111-4111-8111-111111111111','涉',4,'「园日涉以成趣」（陶渊明《归去来兮辞并序》）中「涉」的正确释义是？','["渡过", "经历，经过", "漫步，游览"]'::jsonb,3,'漫步，游览','句意为：每天在园中漫步游览，自成乐趣。此处「涉」作漫步、游览讲。','choice',false,NULL::user_profile,NULL::user_profile),
(341,'11111111-1111-4111-8111-111111111111','胜',4,'「沛公不胜杯杓，不能辞」（司马迁《鸿门宴》）中「胜」的正确释义是？','["承受，禁得起", "尽", "战胜", "美景"]'::jsonb,4,'承受，禁得起','句意为：刘邦禁不起酒力，不能当面告辞。此处「胜」作承受、禁得起讲。','choice',false,NULL::user_profile,NULL::user_profile),
(342,'11111111-1111-4111-8111-111111111111','胜',4,'「刑人如恐不胜」（司马迁《鸿门宴》）中「胜」的正确释义是？','["承受，禁得起", "尽", "战胜", "美景"]'::jsonb,4,'尽','句意为：惩罚人惟恐不能用尽酷刑。此处「胜」作尽讲。','choice',false,NULL::user_profile,NULL::user_profile),
(343,'11111111-1111-4111-8111-111111111111','胜',4,'「而犹有可以不赂而胜之之势」（苏洵《六国论》）中「胜」的正确释义是？','["承受，禁得起", "尽", "战胜", "美景"]'::jsonb,4,'战胜','句意为：却还有可以不贿赂秦国而战胜它的优势。此处「胜」作战胜讲。','choice',false,NULL::user_profile,NULL::user_profile),
(344,'11111111-1111-4111-8111-111111111111','胜',4,'「旧时栏楯，亦遂增胜」（归有光《项脊轩志》）中「胜」的正确释义是？','["承受，禁得起", "尽", "战胜", "美景"]'::jsonb,4,'美景','句意为：往日的栏杆，也增加了美景。此处「胜」作美景讲。','choice',false,NULL::user_profile,NULL::user_profile),
(345,'11111111-1111-4111-8111-111111111111','胜',4,'「予观夫巴陵胜状」（范仲淹《岳阳楼记》）中「胜」的正确释义是？','["承受，禁得起", "尽", "战胜", "优美的"]'::jsonb,4,'优美的','句意为：我观看那巴陵郡的优美景色。此处「胜」作优美的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(346,'11111111-1111-4111-8111-111111111111','胜',4,'「材木不可胜用也」（《寡人之于国也》）中「胜」的正确释义是？','["承受，禁得起", "尽", "战胜", "美景"]'::jsonb,4,'尽','句意为：木材用不尽。这里是宾语前置，此处「胜」作尽讲。','choice',false,NULL::user_profile,NULL::user_profile),
(347,'11111111-1111-4111-8111-111111111111','识',4,'「多识于鸟兽草木之名」（《论语十二章》）中「识」的正确释义是？','["认识", "记住", "知道", "辨识"]'::jsonb,4,'认识','句意为：可以多认识一些鸟兽草木的名称。此处「识」作认识讲。','choice',false,NULL::user_profile,NULL::user_profile),
(348,'11111111-1111-4111-8111-111111111111','识',4,'「默而识之」（《论语十二章》）中「识」的正确释义是？','["认识", "记住", "知道", "辨识"]'::jsonb,4,'记住','句意为：默默地记住所学的知识。此处「识」作记住讲。','choice',false,NULL::user_profile,NULL::user_profile),
(349,'11111111-1111-4111-8111-111111111111','识',4,'「汝识之乎」（苏轼《石钟山记》）中「识」的正确释义是？','["认识", "记住", "知道", "辨识"]'::jsonb,4,'知道','句意为：你知道这个典故吗？此处「识」作知道讲。','choice',false,NULL::user_profile,NULL::user_profile),
(350,'11111111-1111-4111-8111-111111111111','识',4,'「相逢何必曾相识」（白居易《琵琶行并序》）中「识」的正确释义是？','["认识", "记住", "知道", "辨识"]'::jsonb,4,'认识','句意为：今日相逢何必问是否曾经认识。此处「识」作认识讲。','choice',false,NULL::user_profile,NULL::user_profile),
(351,'11111111-1111-4111-8111-111111111111','识',4,'「新妇识马声」（《孔雀东南飞并序》）中「识」的正确释义是？','["认识", "记住", "知道", "辨识"]'::jsonb,4,'辨识','句意为：兰芝辨识出了马的叫声。此处「识」作辨识讲。','choice',false,NULL::user_profile,NULL::user_profile),
(352,'11111111-1111-4111-8111-111111111111','使',4,'「若使烛之武见秦君」（《烛之武退秦师》）中「使」的正确释义是？','["派遣", "让", "使唤", "假使"]'::jsonb,4,'派遣','句意为：假如派烛之武去见秦穆公。此处「使」作派遣讲。','choice',false,NULL::user_profile,NULL::user_profile),
(353,'11111111-1111-4111-8111-111111111111','使',4,'「使之然也」（《劝学》）中「使」的正确释义是？','["派遣", "让", "使唤", "假使"]'::jsonb,4,'让','句意为：是后天的加工让它成为这样的。此处「使」作让讲。','choice',false,NULL::user_profile,NULL::user_profile),
(354,'11111111-1111-4111-8111-111111111111','使',4,'「不堪母驱使」（《孔雀东南飞并序》）中「使」的正确释义是？','["派遣", "让", "使唤", "假使"]'::jsonb,4,'使唤','句意为：不能承受婆婆的使唤。此处「使」作使唤讲。','choice',false,NULL::user_profile,NULL::user_profile),
(355,'11111111-1111-4111-8111-111111111111','使',4,'「向使三国各爱其地」（苏洵《六国论》）中「使」的正确释义是？','["派遣", "让", "使唤", "假使"]'::jsonb,4,'假使','句意为：假使韩、魏、楚三国都爱惜他们的国土。此处「使」作假使讲。','choice',false,NULL::user_profile,NULL::user_profile),
(356,'11111111-1111-4111-8111-111111111111','使',4,'「怀王使屈原造为宪令」（司马迁《屈原列传》）中「使」的正确释义是？','["派遣", "让", "使唤", "假使"]'::jsonb,4,'派遣','句意为：怀王派遣屈原制定国家法令。此处「使」作派遣讲。','choice',false,NULL::user_profile,NULL::user_profile),
(357,'11111111-1111-4111-8111-111111111111','是',4,'「觉今是而昨非」（陶渊明《归去来兮辞并序》）中「是」的正确释义是？','["正确", "这", "表判断，是"]'::jsonb,3,'正确','句意为：觉悟到今天是正确的而昨天是错误的。此处「是」作正确讲。','choice',false,NULL::user_profile,NULL::user_profile),
(358,'11111111-1111-4111-8111-111111111111','是',4,'「是又在六国下矣」（苏洵《六国论》）中「是」的正确释义是？','["正确", "这", "表判断，是"]'::jsonb,3,'这','句意为：这就又在六国之下了。此处「是」作这讲。','choice',false,NULL::user_profile,NULL::user_profile),
(359,'11111111-1111-4111-8111-111111111111','是',4,'「汝是大家子」（《孔雀东南飞并序》）中「是」的正确释义是？','["正确", "这", "表判断，是"]'::jsonb,3,'表判断，是','句意为：你是世家大族的子弟。此处「是」表判断，是。','choice',false,NULL::user_profile,NULL::user_profile),
(360,'11111111-1111-4111-8111-111111111111','是',4,'「然是说也，余尤疑之」（苏轼《石钟山记》）中「是」的正确释义是？','["正确", "这种说法", "表判断，是"]'::jsonb,3,'这种说法','句意为：但是这种说法，我更加怀疑它。此处「是」作这种说法讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(361,'11111111-1111-4111-8111-111111111111','适',4,'「始适还家门」（《孔雀东南飞并序》）中「适」的正确释义是？','["女子出嫁", "顺从", "刚才", "适应"]'::jsonb,4,'女子出嫁','句意为：刚出嫁不久就被休回娘家。此处「适」作女子出嫁讲。','choice',false,NULL::user_profile,NULL::user_profile),
(362,'11111111-1111-4111-8111-111111111111','适',4,'「处分适兄意」（《孔雀东南飞并序》）中「适」的正确释义是？','["女子出嫁", "顺从", "刚才", "适应"]'::jsonb,4,'顺从','句意为：怎样处理都顺从哥哥的意思。此处「适」作顺从讲。','choice',false,NULL::user_profile,NULL::user_profile),
(363,'11111111-1111-4111-8111-111111111111','适',4,'「适得府君书」（《孔雀东南飞并序》）中「适」的正确释义是？','["女子出嫁", "顺从", "刚才", "适应"]'::jsonb,4,'刚才','句意为：刚才收到太守的书信。此处「适」作刚才讲。','choice',false,NULL::user_profile,NULL::user_profile),
(364,'11111111-1111-4111-8111-111111111111','适',4,'「少无适俗韵」（陶渊明《归园田居》）中「适」的正确释义是？','["女子出嫁", "顺从", "刚才", "适应"]'::jsonb,4,'适应','句意为：从小就没有适应世俗的气质。此处「适」作适应讲。','choice',false,NULL::user_profile,NULL::user_profile),
(365,'11111111-1111-4111-8111-111111111111','适',4,'「余自齐安舟行适临汝」（苏轼《石钟山记》）中「适」的正确释义是？','["女子出嫁", "顺从", "刚才", "去往"]'::jsonb,4,'去往','句意为：我从齐安坐船去往临汝。此处「适」作去往讲。','choice',false,NULL::user_profile,NULL::user_profile),
(366,'11111111-1111-4111-8111-111111111111','书',4,'「吾今以此书与汝永别矣」（林觉民《与妻书》）中「书」的正确释义是？','["书信", "书籍", "写字"]'::jsonb,3,'书信','句意为：我现在用这封信和你永别了。此处「书」作书信讲。','choice',false,NULL::user_profile,NULL::user_profile),
(367,'11111111-1111-4111-8111-111111111111','书',4,'「乐琴书以消忧」（陶渊明《归去来兮辞并序》）中「书」的正确释义是？','["书信", "书籍", "写字"]'::jsonb,3,'书籍','句意为：以弹琴读书为乐来消除忧愁。此处「书」作书籍讲。','choice',false,NULL::user_profile,NULL::user_profile),
(368,'11111111-1111-4111-8111-111111111111','书',4,'「或凭几学书」（归有光《项脊轩志》）中「书」的正确释义是？','["书信", "书籍", "写字"]'::jsonb,3,'写字','句意为：有时靠着几案学写字。此处「书」作写字讲。','choice',false,NULL::user_profile,NULL::user_profile),
(369,'11111111-1111-4111-8111-111111111111','孰',4,'「人非生而知之者，孰能无惑」（韩愈《师说》）中「孰」的正确释义是？','["谁", "通“熟”，仔细"]'::jsonb,2,'谁','句意为：人不是生下来就懂得道理的，谁能没有疑惑？此处「孰」作谁讲。','choice',false,NULL::user_profile,NULL::user_profile),
(370,'11111111-1111-4111-8111-111111111111','孰',4,'「唯大王与群臣孰计议之」（《廉颇蔺相如列传》）中「孰」的正确释义是？','["谁", "通“熟”，仔细"]'::jsonb,2,'通“熟”，仔细','句意为：希望大王和各位大臣仔细商议这件事。此处「孰」通“熟”，作仔细讲。','choice',false,NULL::user_profile,NULL::user_profile),
(371,'11111111-1111-4111-8111-111111111111','属',4,'「屈平属草稿未定」（司马迁《屈原列传》）中「属」的正确释义是？','["撰写", "通“嘱”，嘱托", "这类人", "隶属"]'::jsonb,4,'撰写','句意为：屈原撰写草稿还没有定稿。此处「属」作撰写讲。','choice',false,NULL::user_profile,NULL::user_profile),
(372,'11111111-1111-4111-8111-111111111111','属',4,'「属予作文以记之」（范仲淹《岳阳楼记》）中「属」的正确释义是？','["撰写", "通“嘱”，嘱托", "这类人", "隶属"]'::jsonb,4,'通“嘱”，嘱托','句意为：嘱托我写一篇文章来记述这件事情。此处「属」通“嘱”，作嘱托讲。','choice',false,NULL::user_profile,NULL::user_profile),
(373,'11111111-1111-4111-8111-111111111111','属',4,'「若属皆且为所虏」（司马迁《鸿门宴》）中「属」的正确释义是？','["撰写", "通“嘱”，嘱托", "这类人", "隶属"]'::jsonb,4,'这类人','句意为：你们这类人都将被他俘虏。此处「属」作这类人讲。','choice',false,NULL::user_profile,NULL::user_profile),
(374,'11111111-1111-4111-8111-111111111111','属',4,'「名属教坊第一部」（白居易《琵琶行并序》）中「属」的正确释义是？','["撰写", "通“嘱”，嘱托", "这类人", "隶属"]'::jsonb,4,'隶属','句意为：名字隶属于教坊第一部。此处「属」作隶属讲。','choice',false,NULL::user_profile,NULL::user_profile),
(375,'11111111-1111-4111-8111-111111111111','属',4,'「然亡国破家相随属」（司马迁《屈原列传》）中「属」的正确释义是？','["撰写", "通“嘱”，嘱托", "接连", "隶属"]'::jsonb,4,'接连','句意为：然而国破家亡的事接连发生。此处「属」作接连讲。','choice',false,NULL::user_profile,NULL::user_profile),
(376,'11111111-1111-4111-8111-111111111111','数',4,'「稍见云中白若樗蒱数十立者」（姚鼐《登泰山记》）中「数」的正确释义是？','["几", "命运", "屡次", "计算"]'::jsonb,4,'几','句意为：依稀可见云中几十个白色的像骰子似的东西站立着。此处「数」作几讲。','choice',false,NULL::user_profile,NULL::user_profile),
(377,'11111111-1111-4111-8111-111111111111','数',4,'「胜负之数，存亡之理」（苏洵《六国论》）中「数」的正确释义是？','["几", "命运", "屡次", "计算"]'::jsonb,4,'命运','句意为：胜负存亡的命运。此处「数」作命运讲。','choice',false,NULL::user_profile,NULL::user_profile),
(378,'11111111-1111-4111-8111-111111111111','数',4,'「范增数目项王」（司马迁《鸿门宴》）中「数」的正确释义是？','["几", "命运", "屡次", "计算"]'::jsonb,4,'屡次','句意为：范增屡次向项王使眼色。此处「数」作屡次讲。','choice',false,NULL::user_profile,NULL::user_profile),
(379,'11111111-1111-4111-8111-111111111111','数',4,'「不可数计」（林觉民《与妻书》）中「数」的正确释义是？','["几", "命运", "屡次", "计算"]'::jsonb,4,'计算','句意为：不能用数字来计算。此处「数」作计算讲。','choice',false,NULL::user_profile,NULL::user_profile),
(380,'11111111-1111-4111-8111-111111111111','率',4,'「率疲弊之卒，将数百之众」（贾谊《过秦论》）中「率」的正确释义是？','["率领", "全都"]'::jsonb,2,'率领','句意为：率领着疲惫无力的士兵，指挥着几百人的队伍。此处「率」作率领讲。','choice',false,NULL::user_profile,NULL::user_profile),
(381,'11111111-1111-4111-8111-111111111111','率',4,'「六国互丧，率赂秦耶」（苏洵《六国论》）中「率」的正确释义是？','["率领", "全都"]'::jsonb,2,'全都','句意为：六国相继灭亡，全都是因为贿赂秦国吗？此处「率」作全都讲。','choice',false,NULL::user_profile,NULL::user_profile),
(382,'11111111-1111-4111-8111-111111111111','说',4,'「秦伯说，与郑人盟」（《烛之武退秦师》）中「说」的正确释义是？','["通“悦”，高兴", "劝说", "诉说", "说法"]'::jsonb,4,'通“悦”，高兴','句意为：秦穆公很高兴，就和郑国人结盟。此处「说」通“悦”，作高兴讲。','choice',false,NULL::user_profile,NULL::user_profile),
(383,'11111111-1111-4111-8111-111111111111','说',4,'「范增说项羽曰」（司马迁《鸿门宴》）中「说」的正确释义是？','["通“悦”，高兴", "劝说", "诉说", "说法"]'::jsonb,4,'劝说','句意为：范增劝说项羽说。此处「说」作劝说讲。','choice',false,NULL::user_profile,NULL::user_profile),
(384,'11111111-1111-4111-8111-111111111111','说',4,'「说尽心中无限事」（白居易《琵琶行并序》）中「说」的正确释义是？','["通“悦”，高兴", "劝说", "诉说", "说法"]'::jsonb,4,'诉说','句意为：诉说尽心中无限的往事。此处「说」作诉说讲。','choice',false,NULL::user_profile,NULL::user_profile),
(385,'11111111-1111-4111-8111-111111111111','说',4,'「是说也，人常疑之」（苏轼《石钟山记》）中「说」的正确释义是？','["通“悦”，高兴", "劝说", "诉说", "说法"]'::jsonb,4,'说法','句意为：这种说法，人们常常怀疑它。此处「说」作说法讲。','choice',false,NULL::user_profile,NULL::user_profile),
(386,'11111111-1111-4111-8111-111111111111','私',4,'「欲苟顺私情」（李密《陈情表》）中「私」的正确释义是？','["个人的", "偏爱", "私下"]'::jsonb,3,'个人的','句意为：想要姑且顺从个人的感情。此处「私」作个人的讲。','choice',false,NULL::user_profile,NULL::user_profile),
(387,'11111111-1111-4111-8111-111111111111','私',4,'「吾妻之美我者，私我也」（《邹忌讽齐王纳谏》）中「私」的正确释义是？','["个人的", "偏爱", "私下"]'::jsonb,3,'偏爱','句意为：我的妻子认为我美，是因为偏爱我。此处「私」作偏爱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(388,'11111111-1111-4111-8111-111111111111','私',4,'「项伯乃夜驰之沛公军，私见张良」（司马迁《鸿门宴》）中「私」的正确释义是？','["个人的", "偏爱", "私下"]'::jsonb,3,'私下','句意为：项伯就连夜骑马跑到刘邦的军营，私下会见张良。此处「私」作私下讲。','choice',false,NULL::user_profile,NULL::user_profile),
(389,'11111111-1111-4111-8111-111111111111','素',4,'「十三能织素，十四学裁衣」（《孔雀东南飞并序》）中「素」的正确释义是？','["白色的绢", "一向，平素", "向来，平素"]'::jsonb,3,'白色的绢','句意为：十三岁就能织白色的绢，十四岁就学裁剪衣服。此处「素」作白色的绢讲。','choice',false,NULL::user_profile,NULL::user_profile),
(390,'11111111-1111-4111-8111-111111111111','素',4,'「素善留侯张良」（司马迁《鸿门宴》）中「素」的正确释义是？','["白色的绢", "一向，平素", "向来，平素"]'::jsonb,3,'一向，平素','句意为：一向与留侯张良交好。此处「素」作一向、平素讲。','choice',false,NULL::user_profile,NULL::user_profile),
(391,'11111111-1111-4111-8111-111111111111','素',4,'「且相如素贱人」（《廉颇蔺相如列传》）中「素」的正确释义是？','["白色的绢", "一向，平素", "向来，平素"]'::jsonb,3,'向来，平素','句意为：况且蔺相如向来是卑贱的人。此处「素」作向来、平素讲。','choice',false,NULL::user_profile,NULL::user_profile),
(392,'11111111-1111-4111-8111-111111111111','汤',4,'「虽蒙斧钺汤镬」（班固《苏武传》）中「汤」的正确释义是？','["热水，开水", "通“烫”，用热水焐", "中药汤剂", "水流盛大的样子", "水势浩大"]'::jsonb,5,'热水，开水','句意为：即使遭受斧钺汤镬这样的酷刑。此处「汤」作热水，开水讲。','choice',false,NULL::user_profile,NULL::user_profile),
(393,'11111111-1111-4111-8111-111111111111','汤',4,'「疾在腠理，汤熨之所及也」（《扁鹊见蔡桓公》）中「汤」的正确释义是？','["热水，开水", "通“烫”，用热水焐", "中药汤剂", "水流盛大的样子", "水势浩大"]'::jsonb,5,'通“烫”，用热水焐','句意为：病在皮肤的纹理间，是用热水焐、用药热敷就能治好的。此处「汤」作通“烫”，用热水焐讲。','choice',false,NULL::user_profile,NULL::user_profile),
(394,'11111111-1111-4111-8111-111111111111','汤',4,'「臣侍汤药，未曾废离」（李密《陈情表》）中「汤」的正确释义是？','["热水，开水", "通“烫”，用热水焐", "中药汤剂", "水流盛大的样子", "水势浩大"]'::jsonb,5,'中药汤剂','句意为：我侍奉汤药，从来没有停止侍奉而离开过。此处「汤」作中药汤剂讲。','choice',false,NULL::user_profile,NULL::user_profile),
(395,'11111111-1111-4111-8111-111111111111','汤',4,'「淇水汤汤，渐车帷裳」（《氓》）中「汤」的正确释义是？','["热水，开水", "通“烫”，用热水焐", "中药汤剂", "水流盛大的样子", "水势浩大"]'::jsonb,5,'水流盛大的样子','句意为：淇水波涛滚滚，水花打湿了车上的布幔。此处「汤」作水流盛大的样子讲。','choice',false,NULL::user_profile,NULL::user_profile),
(396,'11111111-1111-4111-8111-111111111111','汤',4,'「浩浩汤汤，横无际涯」（范仲淹《岳阳楼记》）中「汤」的正确释义是？','["热水，开水", "通“烫”，用热水焐", "中药汤剂", "水流盛大的样子", "水势浩大"]'::jsonb,5,'水势浩大','句意为：水势浩大，宽阔无边。此处「汤」作水势浩大讲。','choice',false,NULL::user_profile,NULL::user_profile),
(397,'11111111-1111-4111-8111-111111111111','涕',5,'「儿涕而出」（蒲松龄《促织》）中「涕」的正确释义是？','["哭泣", "眼泪", "流眼泪，哭泣"]'::jsonb,3,'哭泣','句意为：孩子哭着跑了出去。此处「涕」作哭泣讲。','choice',false,NULL::user_profile,NULL::user_profile),
(398,'11111111-1111-4111-8111-111111111111','涕',5,'「观屈原所自沉渊，未尝不垂涕」（司马迁《屈原列传》）中「涕」的正确释义是？','["哭泣", "眼泪", "流眼泪，哭泣"]'::jsonb,3,'眼泪','句意为：看到屈原投江自沉的地方，没有不流下眼泪的。此处「涕」作眼泪讲。','choice',false,NULL::user_profile,NULL::user_profile),
(399,'11111111-1111-4111-8111-111111111111','涕',5,'「儿涕而去」（蒲松龄《促织》）中「涕」的正确释义是？','["哭泣", "眼泪", "流眼泪，哭泣"]'::jsonb,3,'流眼泪，哭泣','句意为：孩子流着眼泪离开了。此处「涕」作流眼泪，哭泣讲。','choice',false,NULL::user_profile,NULL::user_profile),
(400,'11111111-1111-4111-8111-111111111111','徒',5,'「郯子之徒，其贤不及孔子」（韩愈《师说》）中「徒」的正确释义是？','["一类人", "白白地", "门徒，弟子", "被征发的刑徒"]'::jsonb,4,'一类人','句意为：郯子这些人，他们的贤能比不上孔子。此处「徒」作一类人讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(401,'11111111-1111-4111-8111-111111111111','徒',5,'「妾不堪驱使，徒留无所施」（《孔雀东南飞并序》）中「徒」的正确释义是？','["一类人", "白白地", "门徒，弟子", "被征发的刑徒"]'::jsonb,4,'白白地','句意为：我既然担当不了您的使唤，白白地留着也没有什么用处。此处「徒」作白白地讲。','choice',false,NULL::user_profile,NULL::user_profile),
(402,'11111111-1111-4111-8111-111111111111','徒',5,'「仲尼之徒无道桓文之事者」（《齐桓晋文之事》）中「徒」的正确释义是？','["一类人", "白白地", "门徒，弟子", "被征发的刑徒"]'::jsonb,4,'门徒，弟子','句意为：孔子的门徒中，没有讲述齐桓公、晋文公霸业的人。此处「徒」作门徒，弟子讲。','choice',false,NULL::user_profile,NULL::user_profile),
(403,'11111111-1111-4111-8111-111111111111','徒',5,'「而迁徙之徒也」（贾谊《过秦论》）中「徒」的正确释义是？','["一类人", "白白地", "门徒，弟子", "被征发的刑徒"]'::jsonb,4,'被征发的刑徒','句意为：是被征发戍边的人。此处「徒」作被征发的刑徒讲。','choice',false,NULL::user_profile,NULL::user_profile),
(404,'11111111-1111-4111-8111-111111111111','亡',5,'「宁溘死以流亡兮」（屈原《离骚》）中「亡」的正确释义是？','["消逝", "丢失，丧失", "死亡", "灭亡", "通“无”，没有", "逃跑"]'::jsonb,6,'消逝','句意为：宁愿马上死去，让魂魄消逝。此处「亡」作消逝讲。','choice',false,NULL::user_profile,NULL::user_profile),
(405,'11111111-1111-4111-8111-111111111111','亡',5,'「诸侯之所亡」（苏洵《六国论》）中「亡」的正确释义是？','["消逝", "丢失，丧失", "死亡", "灭亡", "通“无”，没有", "逃跑"]'::jsonb,6,'丢失，丧失','句意为：诸侯所丧失的土地。此处「亡」作丢失，丧失讲。','choice',false,NULL::user_profile,NULL::user_profile),
(406,'11111111-1111-4111-8111-111111111111','亡',5,'「凶年免于死亡」（《齐桓晋文之事》）中「亡」的正确释义是？','["消逝", "丢失，丧失", "死亡", "灭亡", "通“无”，没有", "逃跑"]'::jsonb,6,'死亡','句意为：荒年可以免于死亡。此处「亡」作死亡讲。','choice',false,NULL::user_profile,NULL::user_profile),
(407,'11111111-1111-4111-8111-111111111111','亡',5,'「然郑亡，子亦有不利焉」（《烛之武退秦师》）中「亡」的正确释义是？','["消逝", "丢失，丧失", "死亡", "灭亡", "通“无”，没有", "逃跑"]'::jsonb,6,'灭亡','句意为：然而郑国灭亡了，您也会有不利的。此处「亡」作灭亡讲。','choice',false,NULL::user_profile,NULL::user_profile),
(408,'11111111-1111-4111-8111-111111111111','亡',5,'「且陛下春秋高，法令亡常」（班固《苏武传》）中「亡」的正确释义是？','["消逝", "丢失，丧失", "死亡", "灭亡", "通“无”，没有", "逃跑"]'::jsonb,6,'通“无”，没有','句意为：况且陛下年纪大了，法令没有定规。此处「亡」作通“无”，没有讲。','choice',false,NULL::user_profile,NULL::user_profile),
(409,'11111111-1111-4111-8111-111111111111','亡',5,'「今亡亦死，举大计亦死」（司马迁《陈涉世家》）中「亡」的正确释义是？','["消逝", "丢失，丧失", "死亡", "灭亡", "通“无”，没有", "逃跑"]'::jsonb,6,'逃跑','句意为：现在逃跑也是死，发动起义也是死。此处「亡」作逃跑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(410,'11111111-1111-4111-8111-111111111111','望',5,'「壬戌之秋，七月既望」（苏轼《赤壁赋》）中「望」的正确释义是？','["农历每月十五日", "远望", "通“忘”，指望", "盼望", "眺望", "名望，声望"]'::jsonb,6,'农历每月十五日','句意为：壬戌年秋天，七月十六日。此处「望」作农历每月十五日讲。','choice',false,NULL::user_profile,NULL::user_profile),
(411,'11111111-1111-4111-8111-111111111111','望',5,'「吾尝跂而望矣，不如登高之博见也」（《劝学》）中「望」的正确释义是？','["农历每月十五日", "远望", "通“忘”，指望", "盼望", "眺望", "名望，声望"]'::jsonb,6,'远望','句意为：我曾经踮起脚跟远望，不如登上高处看得广阔。此处「望」作远望讲。','choice',false,NULL::user_profile,NULL::user_profile),
(412,'11111111-1111-4111-8111-111111111111','望',5,'「则无望民之多于邻国也」（《寡人之于国也》）中「望」的正确释义是？','["农历每月十五日", "远望", "通“忘”，指望", "盼望", "眺望", "名望，声望"]'::jsonb,6,'通“忘”，指望','句意为：就不要指望百姓比邻国多了。此处「望」作通“忘”，指望讲。','choice',false,NULL::user_profile,NULL::user_profile),
(413,'11111111-1111-4111-8111-111111111111','望',5,'「日夜望将军至，岂敢反乎」（司马迁《鸿门宴》）中「望」的正确释义是？','["农历每月十五日", "远望", "通“忘”，指望", "盼望", "眺望", "名望，声望"]'::jsonb,6,'盼望','句意为：日夜盼望将军到来，怎么敢反叛呢？此处「望」作盼望讲。','choice',false,NULL::user_profile,NULL::user_profile),
(414,'11111111-1111-4111-8111-111111111111','望',5,'「登高望远，心思怆然」（通用教材义项）中「望」的正确释义是？','["农历每月十五日", "远望", "通“忘”，指望", "盼望", "眺望", "名望，声望"]'::jsonb,6,'眺望','句意为：登上高处眺望远方，心中感到悲伤凄凉。此处「望」作眺望讲。','choice',false,NULL::user_profile,NULL::user_profile),
(415,'11111111-1111-4111-8111-111111111111','望',5,'「先达德隆望尊」（宋濂《送东阳马生序》）中「望」的正确释义是？','["农历每月十五日", "远望", "通“忘”，指望", "盼望", "眺望", "名望，声望"]'::jsonb,6,'名望，声望','句意为：前辈道德高尚，声望尊贵。此处「望」作名望，声望讲。','choice',false,NULL::user_profile,NULL::user_profile),
(416,'11111111-1111-4111-8111-111111111111','恶',5,'「羞恶之心，人皆有之」（《孟子》）中「恶」的正确释义是？','["羞耻，憎恶", "邪恶，坏事", "厌恶，讨厌", "什么", "叹词，相当于“唉”"]'::jsonb,5,'羞耻，憎恶','句意为：羞耻憎恶的心，人人都有。此处「恶」作羞耻，憎恶讲。','choice',false,NULL::user_profile,NULL::user_profile),
(417,'11111111-1111-4111-8111-111111111111','恶',5,'「去恶从善」（通用教材义项）中「恶」的正确释义是？','["羞耻，憎恶", "邪恶，坏事", "厌恶，讨厌", "什么", "叹词，相当于“唉”"]'::jsonb,5,'邪恶，坏事','句意为：去除邪恶，归向善良。此处「恶」作邪恶，坏事讲。','choice',false,NULL::user_profile,NULL::user_profile),
(418,'11111111-1111-4111-8111-111111111111','恶',5,'「夫人情莫不贪生恶死」（司马迁《报任安书》）中「恶」的正确释义是？','["羞耻，憎恶", "邪恶，坏事", "厌恶，讨厌", "什么", "叹词，相当于“唉”"]'::jsonb,5,'厌恶，讨厌','句意为：人之常情，没有不贪生怕死的。此处「恶」作厌恶，讨厌讲。','choice',false,NULL::user_profile,NULL::user_profile),
(419,'11111111-1111-4111-8111-111111111111','恶',5,'「彼且恶乎待哉」（《逍遥游》）中「恶」的正确释义是？','["羞耻，憎恶", "邪恶，坏事", "厌恶，讨厌", "什么", "叹词，相当于“唉”"]'::jsonb,5,'什么','句意为：他还依靠什么呢？此处「恶」作什么讲。','choice',false,NULL::user_profile,NULL::user_profile),
(420,'11111111-1111-4111-8111-111111111111','恶',5,'「恶！是何言也」（《孟子》）中「恶」的正确释义是？','["羞耻，憎恶", "邪恶，坏事", "厌恶，讨厌", "什么", "叹词，相当于“唉”"]'::jsonb,5,'叹词，相当于“唉”','句意为：唉！这是什么话。此处「恶」作叹词，相当于“唉”讲。','choice',false,NULL::user_profile,NULL::user_profile),
(421,'11111111-1111-4111-8111-111111111111','微',5,'「微夫人之力不及此」（《烛之武退秦师》）中「微」的正确释义是？','["如果没有", "微小，微弱", "含蓄隐晦", "卑微，低微", "暗中，秘密地"]'::jsonb,5,'如果没有','句意为：如果没有那个人的力量，我是到不了这个地步的。此处「微」作如果没有讲。','choice',false,NULL::user_profile,NULL::user_profile),
(422,'11111111-1111-4111-8111-111111111111','微',5,'「微斯人，吾谁与归」（范仲淹《岳阳楼记》）中「微」的正确释义是？','["如果没有", "微小，微弱", "含蓄隐晦", "卑微，低微", "暗中，秘密地"]'::jsonb,5,'如果没有','句意为：如果没有这样的人，我同谁一道呢？此处「微」作如果没有讲。','choice',false,NULL::user_profile,NULL::user_profile),
(423,'11111111-1111-4111-8111-111111111111','微',5,'「微风鼓浪」（苏轼《石钟山记》）中「微」的正确释义是？','["如果没有", "微小，微弱", "含蓄隐晦", "卑微，低微", "暗中，秘密地"]'::jsonb,5,'微小，微弱','句意为：微小的风振动起波浪。此处「微」作微小，微弱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(424,'11111111-1111-4111-8111-111111111111','微',5,'「其文约，其辞微」（司马迁《屈原列传》）中「微」的正确释义是？','["如果没有", "微小，微弱", "含蓄隐晦", "卑微，低微", "暗中，秘密地"]'::jsonb,5,'含蓄隐晦','句意为：他的文章简约，他的言辞含蓄隐晦。此处「微」作含蓄隐晦讲。','choice',false,NULL::user_profile,NULL::user_profile),
(425,'11111111-1111-4111-8111-111111111111','微',5,'「猥以微贱，当侍东宫」（李密《陈情表》）中「微」的正确释义是？','["如果没有", "微小，微弱", "含蓄隐晦", "卑微，低微", "暗中，秘密地"]'::jsonb,5,'卑微，低微','句意为：我凭借卑微低贱的身份，担当侍奉太子的职务。此处「微」作卑微，低微讲。','choice',false,NULL::user_profile,NULL::user_profile),
(426,'11111111-1111-4111-8111-111111111111','微',5,'「从数骑出，微行入古寺」（方苞《左忠毅公逸事》）中「微」的正确释义是？','["如果没有", "微小，微弱", "含蓄隐晦", "卑微，低微", "暗中，秘密地"]'::jsonb,5,'暗中，秘密地','句意为：带着几个骑马的随从外出，改装出行进入古寺。此处「微」作暗中，秘密地讲。','choice',false,NULL::user_profile,NULL::user_profile),
(427,'11111111-1111-4111-8111-111111111111','悉',5,'「悉以咨之，然后施行」（诸葛亮《出师表》）中「悉」的正确释义是？','["全，都", "详尽叙述", "全，全部"]'::jsonb,3,'全，都','句意为：都拿来询问他们，然后再去施行。此处「悉」作全，都讲。','choice',false,NULL::user_profile,NULL::user_profile),
(428,'11111111-1111-4111-8111-111111111111','悉',5,'「书不能悉意」（司马迁《报任安书》）中「悉」的正确释义是？','["全，都", "详尽叙述", "全，全部"]'::jsonb,3,'详尽叙述','句意为：这封信不能详尽地表达我的心意。此处「悉」作详尽叙述讲。','choice',false,NULL::user_profile,NULL::user_profile),
(429,'11111111-1111-4111-8111-111111111111','悉',5,'「其中往来种作，男女衣着，悉如外人」（陶渊明《桃花源记》）中「悉」的正确释义是？','["全，都", "详尽叙述", "全，全部"]'::jsonb,3,'全，全部','句意为：那里面来来往往耕种劳作的人，男女的衣着打扮，全都和外面的人一样。此处「悉」作全，全部讲。','choice',false,NULL::user_profile,NULL::user_profile),
(430,'11111111-1111-4111-8111-111111111111','相',5,'「伯乐相马」（通用教材义项）中「相」的正确释义是？','["观察，鉴别", "宰相，丞相", "动作偏指一方，我", "互相", "帮助，辅助"]'::jsonb,5,'观察，鉴别','句意为：伯乐观察、鉴别马的好坏。此处「相」作观察，鉴别讲。','choice',false,NULL::user_profile,NULL::user_profile),
(431,'11111111-1111-4111-8111-111111111111','相',5,'「王侯将相宁有种乎」（司马迁《陈涉世家》）中「相」的正确释义是？','["观察，鉴别", "宰相，丞相", "动作偏指一方，我", "互相", "帮助，辅助"]'::jsonb,5,'宰相，丞相','句意为：王侯将相难道是天生的贵种吗？此处「相」作宰相，丞相讲。','choice',false,NULL::user_profile,NULL::user_profile),
(432,'11111111-1111-4111-8111-111111111111','相',5,'「及时相遣归」（《孔雀东南飞并序》）中「相」的正确释义是？','["观察，鉴别", "宰相，丞相", "动作偏指一方，我", "互相", "帮助，辅助"]'::jsonb,5,'动作偏指一方，我','句意为：趁早把我遣送回娘家。此处「相」作动作偏指一方，我讲。','choice',false,NULL::user_profile,NULL::user_profile),
(433,'11111111-1111-4111-8111-111111111111','相',5,'「枝枝相覆盖，叶叶相交通」（《孔雀东南飞并序》）中「相」的正确释义是？','["观察，鉴别", "宰相，丞相", "动作偏指一方，我", "互相", "帮助，辅助"]'::jsonb,5,'互相','句意为：条条树枝互相覆盖，片片叶子互相交接。此处「相」作互相讲。','choice',false,NULL::user_profile,NULL::user_profile),
(434,'11111111-1111-4111-8111-111111111111','相',5,'「至于幽暗昏惑而无物以相之」（王安石《游褒禅山记》）中「相」的正确释义是？','["观察，鉴别", "宰相，丞相", "动作偏指一方，我", "互相", "帮助，辅助"]'::jsonb,5,'帮助，辅助','句意为：到了那幽深昏暗、叫人迷乱的地方，却没有外力来帮助他。此处「相」作帮助，辅助讲。','choice',false,NULL::user_profile,NULL::user_profile),
(435,'11111111-1111-4111-8111-111111111111','谢',5,'「旦日不可不蚤自来谢项王」（司马迁《鸿门宴》）中「谢」的正确释义是？','["道歉，谢罪", "告诫，告诉", "谢绝，推辞", "辞别，离开", "道谢", "凋零，衰落"]'::jsonb,6,'道歉，谢罪','句意为：明天不能不早点亲自来向项王道歉。此处「谢」作道歉，谢罪讲。','choice',false,NULL::user_profile,NULL::user_profile),
(436,'11111111-1111-4111-8111-111111111111','谢',5,'「多谢后世人，戒之慎勿忘」（《孔雀东南飞并序》）中「谢」的正确释义是？','["道歉，谢罪", "告诫，告诉", "谢绝，推辞", "辞别，离开", "道谢", "凋零，衰落"]'::jsonb,6,'告诫，告诉','句意为：多多告诫后世的人，以此为戒，千万不要忘记。此处「谢」作告诫，告诉讲。','choice',false,NULL::user_profile,NULL::user_profile),
(437,'11111111-1111-4111-8111-111111111111','谢',5,'「阿母谢媒人」（《孔雀东南飞并序》）中「谢」的正确释义是？','["道歉，谢罪", "告诫，告诉", "谢绝，推辞", "辞别，离开", "道谢", "凋零，衰落"]'::jsonb,6,'谢绝，推辞','句意为：刘母谢绝了媒人。此处「谢」作谢绝，推辞讲。','choice',false,NULL::user_profile,NULL::user_profile),
(438,'11111111-1111-4111-8111-111111111111','谢',5,'「往昔初阳岁，谢家来贵门」（《孔雀东南飞并序》）中「谢」的正确释义是？','["道歉，谢罪", "告诫，告诉", "谢绝，推辞", "辞别，离开", "道谢", "凋零，衰落"]'::jsonb,6,'辞别，离开','句意为：那年冬末春初，我辞别娘家嫁到你府上。此处「谢」作辞别，离开讲。','choice',false,NULL::user_profile,NULL::user_profile),
(439,'11111111-1111-4111-8111-111111111111','谢',5,'「哙拜谢，起，立而饮之」（司马迁《鸿门宴》）中「谢」的正确释义是？','["道歉，谢罪", "告诫，告诉", "谢绝，推辞", "辞别，离开", "道谢", "凋零，衰落"]'::jsonb,6,'道谢','句意为：樊哙拜谢后，起身，站着把酒喝了。此处「谢」作道谢讲。','choice',false,NULL::user_profile,NULL::user_profile),
(440,'11111111-1111-4111-8111-111111111111','谢',5,'「花卉凋谢」（通用教材义项）中「谢」的正确释义是？','["道歉，谢罪", "告诫，告诉", "谢绝，推辞", "辞别，离开", "道谢", "凋零，衰落"]'::jsonb,6,'凋零，衰落','句意为：花草凋零衰落。此处「谢」作凋零，衰落讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(441,'11111111-1111-4111-8111-111111111111','信',5,'「信而见疑，忠而被谤」（司马迁《屈原列传》）中「信」的正确释义是？','["诚信", "信任", "使者，媒人", "随意，任凭", "实在，的确", "信物，凭证"]'::jsonb,6,'诚信','句意为：诚信却被怀疑，忠诚却被诽谤。此处「信」作诚信讲。','choice',false,NULL::user_profile,NULL::user_profile),
(442,'11111111-1111-4111-8111-111111111111','信',5,'「愿陛下亲之信之」（诸葛亮《出师表》）中「信」的正确释义是？','["诚信", "信任", "使者，媒人", "随意，任凭", "实在，的确", "信物，凭证"]'::jsonb,6,'信任','句意为：希望陛下亲近他们，信任他们。此处「信」作信任讲。','choice',false,NULL::user_profile,NULL::user_profile),
(443,'11111111-1111-4111-8111-111111111111','信',5,'「自可断来信，徐徐更谓之」（《孔雀东南飞并序》）中「信」的正确释义是？','["诚信", "信任", "使者，媒人", "随意，任凭", "实在，的确", "信物，凭证"]'::jsonb,6,'使者，媒人','句意为：你可以回绝来说媒的人，以后慢慢再讲这件事吧。此处「信」作使者，媒人讲。','choice',false,NULL::user_profile,NULL::user_profile),
(444,'11111111-1111-4111-8111-111111111111','信',5,'「低眉信手续续弹」（白居易《琵琶行并序》）中「信」的正确释义是？','["诚信", "信任", "使者，媒人", "随意，任凭", "实在，的确", "信物，凭证"]'::jsonb,6,'随意，任凭','句意为：低着头随手连续地弹个不停。此处「信」作随意，任凭讲。','choice',false,NULL::user_profile,NULL::user_profile),
(445,'11111111-1111-4111-8111-111111111111','信',5,'「烟涛微茫信难求」（李白《梦游天姥吟留别》）中「信」的正确释义是？','["诚信", "信任", "使者，媒人", "随意，任凭", "实在，的确", "信物，凭证"]'::jsonb,6,'实在，的确','句意为：烟波渺茫，实在难以寻求。此处「信」作实在，的确讲。','choice',false,NULL::user_profile,NULL::user_profile),
(446,'11111111-1111-4111-8111-111111111111','信',5,'「今行而无信，则秦未可亲也」（《荆轲刺秦王》）中「信」的正确释义是？','["诚信", "信任", "使者，媒人", "随意，任凭", "实在，的确", "信物，凭证"]'::jsonb,6,'信物，凭证','句意为：现在去却没有信物，那么秦王就无法接近。此处「信」作信物，凭证讲。','choice',false,NULL::user_profile,NULL::user_profile),
(447,'11111111-1111-4111-8111-111111111111','兴',5,'「积土成山，风雨兴焉」（《劝学》）中「兴」的正确释义是？','["兴起，产生", "使……兴盛", "起身，起床", "兴致，情趣", "兴盛，复兴"]'::jsonb,5,'兴起，产生','句意为：堆积泥土成为高山，风雨就从那里兴起。此处「兴」作兴起，产生讲。','choice',false,NULL::user_profile,NULL::user_profile),
(448,'11111111-1111-4111-8111-111111111111','兴',5,'「忧劳可以兴国」（欧阳修《五代史伶官传序》）中「兴」的正确释义是？','["兴起，产生", "使……兴盛", "起身，起床", "兴致，情趣", "兴盛，复兴"]'::jsonb,5,'使……兴盛','句意为：忧虑辛劳可以使国家兴盛。此处「兴」作使……兴盛讲。','choice',false,NULL::user_profile,NULL::user_profile),
(449,'11111111-1111-4111-8111-111111111111','兴',5,'「夙兴夜寐，靡有朝矣」（《氓》）中「兴」的正确释义是？','["兴起，产生", "使……兴盛", "起身，起床", "兴致，情趣", "兴盛，复兴"]'::jsonb,5,'起身，起床','句意为：早起晚睡，没有一天不是这样。此处「兴」作起身，起床讲。','choice',false,NULL::user_profile,NULL::user_profile),
(450,'11111111-1111-4111-8111-111111111111','兴',5,'「遥襟甫畅，逸兴遄飞」（王勃《滕王阁序》）中「兴」的正确释义是？','["兴起，产生", "使……兴盛", "起身，起床", "兴致，情趣", "兴盛，复兴"]'::jsonb,5,'兴致，情趣','句意为：远望的胸怀顿时舒畅，飘逸的兴致迅速飞扬。此处「兴」作兴致，情趣讲。','choice',false,NULL::user_profile,NULL::user_profile),
(451,'11111111-1111-4111-8111-111111111111','兴',5,'「大楚兴，陈胜王」（司马迁《陈涉世家》）中「兴」的正确释义是？','["兴起，产生", "使……兴盛", "起身，起床", "兴致，情趣", "兴盛，复兴"]'::jsonb,5,'兴盛，复兴','句意为：大楚兴盛，陈胜称王。此处「兴」作兴盛，复兴讲。','choice',false,NULL::user_profile,NULL::user_profile),
(452,'11111111-1111-4111-8111-111111111111','行',5,'「余嘉其能行古道」（韩愈《师说》）中「行」的正确释义是？','["实行，遵行", "行走", "行为，品行", "经历，经过", "辈分", "前往"]'::jsonb,6,'实行，遵行','句意为：我赞许他能遵行古人从师的正道。此处「行」作实行，遵行讲。','choice',false,NULL::user_profile,NULL::user_profile),
(453,'11111111-1111-4111-8111-111111111111','行',5,'「三人行，必有我师焉」（《论语十二章》）中「行」的正确释义是？','["实行，遵行", "行走", "行为，品行", "经历，经过", "辈分", "前往"]'::jsonb,6,'行走','句意为：几个人一起走路，其中一定有可以做我老师的人。此处「行」作行走讲。','choice',false,NULL::user_profile,NULL::user_profile),
(454,'11111111-1111-4111-8111-111111111111','行',5,'「大行不顾细谨」（司马迁《鸿门宴》）中「行」的正确释义是？','["实行，遵行", "行走", "行为，品行", "经历，经过", "辈分", "前往"]'::jsonb,6,'行为，品行','句意为：做大事不必顾及细枝末节。此处「行」作行为，品行讲。','choice',false,NULL::user_profile,NULL::user_profile),
(455,'11111111-1111-4111-8111-111111111111','行',5,'「行年四岁，舅夺母志」（李密《陈情表》）中「行」的正确释义是？','["实行，遵行", "行走", "行为，品行", "经历，经过", "辈分", "前往"]'::jsonb,6,'经历，经过','句意为：到了四岁那年，舅父强迫母亲改变了守节的志向。此处「行」作经历，经过讲。','choice',false,NULL::user_profile,NULL::user_profile),
(456,'11111111-1111-4111-8111-111111111111','行',5,'「汉天子我丈人行也」（班固《苏武传》）中「行」的正确释义是？','["实行，遵行", "行走", "行为，品行", "经历，经过", "辈分", "前往"]'::jsonb,6,'辈分','句意为：汉天子是我的长辈。此处「行」作辈分讲。','choice',false,NULL::user_profile,NULL::user_profile),
(457,'11111111-1111-4111-8111-111111111111','行',5,'「赵王畏秦，欲毋行」（《廉颇蔺相如列传》）中「行」的正确释义是？','["实行，遵行", "行走", "行为，品行", "经历，经过", "辈分", "前往"]'::jsonb,6,'前往','句意为：赵王害怕秦国，想要不去。此处「行」作前往讲。','choice',false,NULL::user_profile,NULL::user_profile),
(458,'11111111-1111-4111-8111-111111111111','幸',5,'「而君幸于赵王」（《廉颇蔺相如列传》）中「幸」的正确释义是？','["宠幸，宠爱", "皇帝到某处", "希望", "幸亏，幸而", "侥幸，有幸"]'::jsonb,5,'宠幸，宠爱','句意为：而您被赵王宠幸。此处「幸」作宠幸，宠爱讲。','choice',false,NULL::user_profile,NULL::user_profile),
(459,'11111111-1111-4111-8111-111111111111','幸',5,'「缦立远视，而望幸焉」（杜牧《阿房宫赋》）中「幸」的正确释义是？','["宠幸，宠爱", "皇帝到某处", "希望", "幸亏，幸而", "侥幸，有幸"]'::jsonb,5,'皇帝到某处','句意为：久久地站着，远远地望着，盼望皇帝能驾临。此处「幸」作皇帝到某处讲。','choice',false,NULL::user_profile,NULL::user_profile),
(460,'11111111-1111-4111-8111-111111111111','幸',5,'「幸可广问讯，不得便相许」（《孔雀东南飞并序》）中「幸」的正确释义是？','["宠幸，宠爱", "皇帝到某处", "希望", "幸亏，幸而", "侥幸，有幸"]'::jsonb,5,'希望','句意为：希望你多方面打听打听，我不能就答应你。此处「幸」作希望讲。','choice',false,NULL::user_profile,NULL::user_profile),
(461,'11111111-1111-4111-8111-111111111111','幸',5,'「今事有急，故幸来告良」（司马迁《鸿门宴》）中「幸」的正确释义是？','["宠幸，宠爱", "皇帝到某处", "希望", "幸亏，幸而", "侥幸，有幸"]'::jsonb,5,'幸亏，幸而','句意为：现在事情紧急，所以幸亏他来告诉我。此处「幸」作幸亏，幸而讲。','choice',false,NULL::user_profile,NULL::user_profile),
(462,'11111111-1111-4111-8111-111111111111','幸',5,'「幸蒙大恩，赐号称王」（班固《苏武传》）中「幸」的正确释义是？','["宠幸，宠爱", "皇帝到某处", "希望", "幸亏，幸而", "侥幸，有幸"]'::jsonb,5,'侥幸，有幸','句意为：侥幸蒙受大恩，赐我封号，让我称王。此处「幸」作侥幸，有幸讲。','choice',false,NULL::user_profile,NULL::user_profile),
(463,'11111111-1111-4111-8111-111111111111','修',5,'「余独好修以为常」（屈原《离骚》）中「修」的正确释义是？','["修养品行", "修建，修缮", "身高，长", "举行（仪式）", "整理，整治"]'::jsonb,5,'修养品行','句意为：我独自爱好修养品行，并把它作为常态。此处「修」作修养品行讲。','choice',false,NULL::user_profile,NULL::user_profile),
(464,'11111111-1111-4111-8111-111111111111','修',5,'「乃重修岳阳楼」（范仲淹《岳阳楼记》）中「修」的正确释义是？','["修养品行", "修建，修缮", "身高，长", "举行（仪式）", "整理，整治"]'::jsonb,5,'修建，修缮','句意为：于是重新修建岳阳楼。此处「修」作修建，修缮讲。','choice',false,NULL::user_profile,NULL::user_profile),
(465,'11111111-1111-4111-8111-111111111111','修',5,'「邹忌修八尺有余」（《邹忌讽齐王纳谏》）中「修」的正确释义是？','["修养品行", "修建，修缮", "身高，长", "举行（仪式）", "整理，整治"]'::jsonb,5,'身高，长','句意为：邹忌身高八尺多。此处「修」作身高，长讲。','choice',false,NULL::user_profile,NULL::user_profile),
(466,'11111111-1111-4111-8111-111111111111','修',5,'「修禊事也」（王羲之《兰亭集序》）中「修」的正确释义是？','["修养品行", "修建，修缮", "身高，长", "举行（仪式）", "整理，整治"]'::jsonb,5,'举行（仪式）','句意为：举行禊祭活动。此处「修」作举行（仪式）讲。','choice',false,NULL::user_profile,NULL::user_profile),
(467,'11111111-1111-4111-8111-111111111111','修',5,'「退将复修吾初服」（屈原《离骚》）中「修」的正确释义是？','["修养品行", "修建，修缮", "身高，长", "举行（仪式）", "整理，整治"]'::jsonb,5,'整理，整治','句意为：退隐后将重新整理我当初的服装。此处「修」作整理，整治讲。','choice',false,NULL::user_profile,NULL::user_profile),
(468,'11111111-1111-4111-8111-111111111111','徐',5,'「徐而察之，则山下皆石穴罅」（苏轼《石钟山记》）中「徐」的正确释义是？','["慢慢地", "缓缓地", "缓慢，从容"]'::jsonb,3,'慢慢地','句意为：慢慢地观察它，原来山下都是石洞和裂缝。此处「徐」作慢慢地讲。','choice',false,NULL::user_profile,NULL::user_profile),
(469,'11111111-1111-4111-8111-111111111111','徐',5,'「清风徐来，水波不兴」（苏轼《赤壁赋》）中「徐」的正确释义是？','["慢慢地", "缓缓地", "缓慢，从容"]'::jsonb,3,'缓缓地','句意为：清风缓缓吹来，水面波浪不兴。此处「徐」作缓缓地讲。','choice',false,NULL::user_profile,NULL::user_profile),
(470,'11111111-1111-4111-8111-111111111111','徐',5,'「自可断来信，徐徐更谓之」（《孔雀东南飞并序》）中「徐」的正确释义是？','["慢慢地", "缓缓地", "缓慢，从容"]'::jsonb,3,'缓慢，从容','句意为：你可以回绝来说媒的人，以后慢慢再讲这件事吧。此处「徐」作缓慢，从容讲。','choice',false,NULL::user_profile,NULL::user_profile),
(471,'11111111-1111-4111-8111-111111111111','许',5,'「秦强而赵弱，不可不许」（《廉颇蔺相如列传》）中「许」的正确释义是？','["答应，允许", "赞同，赞成", "处所，地方", "左右，约数", "答应"]'::jsonb,5,'答应，允许','句意为：秦国强大而赵国弱小，不能不答应。此处「许」作答应，允许讲。','choice',false,NULL::user_profile,NULL::user_profile),
(472,'11111111-1111-4111-8111-111111111111','许',5,'「杂然相许」（《愚公移山》）中「许」的正确释义是？','["答应，允许", "赞同，赞成", "处所，地方", "左右，约数", "答应"]'::jsonb,5,'赞同，赞成','句意为：大家纷纷表示赞同。此处「许」作赞同，赞成讲。','choice',false,NULL::user_profile,NULL::user_profile),
(473,'11111111-1111-4111-8111-111111111111','许',5,'「先生不知何许人也」（陶渊明《五柳先生传》）中「许」的正确释义是？','["答应，允许", "赞同，赞成", "处所，地方", "左右，约数", "答应"]'::jsonb,5,'处所，地方','句意为：先生不知道是什么地方的人。此处「许」作处所，地方讲。','choice',false,NULL::user_profile,NULL::user_profile),
(474,'11111111-1111-4111-8111-111111111111','许',5,'「舟首尾长约八分有奇，高可二黍许」（魏学洢《核舟记》）中「许」的正确释义是？','["答应，允许", "赞同，赞成", "处所，地方", "左右，约数", "答应"]'::jsonb,5,'左右，约数','句意为：船从头到尾大约八分多长，高约两粒黍子左右。此处「许」作左右，约数讲。','choice',false,NULL::user_profile,NULL::user_profile),
(475,'11111111-1111-4111-8111-111111111111','许',5,'「吾已失恩义，会不相从许」（《孔雀东南飞并序》）中「许」的正确释义是？','["答应，允许", "赞同，赞成", "处所，地方", "左右，约数", "答应"]'::jsonb,5,'答应','句意为：我已经对他没有恩情了，当然不能答应他的要求。此处「许」作答应讲。','choice',false,NULL::user_profile,NULL::user_profile),
(476,'11111111-1111-4111-8111-111111111111','阳',5,'「以其乃华山之阳名之也」（王安石《游褒禅山记》）中「阳」的正确释义是？','["山的南面，水的北面", "太阳，阳光", "表面上，假装"]'::jsonb,3,'山的南面，水的北面','句意为：因为它在华山的南面而这样命名。此处「阳」作山的南面，水的北面讲。','choice',false,NULL::user_profile,NULL::user_profile),
(477,'11111111-1111-4111-8111-111111111111','阳',5,'「斜阳草树，寻常巷陌」（辛弃疾《永遇乐》）中「阳」的正确释义是？','["山的南面，水的北面", "太阳，阳光", "表面上，假装"]'::jsonb,3,'太阳，阳光','句意为：夕阳照着草树，普通的街巷。此处「阳」作太阳，阳光讲。','choice',false,NULL::user_profile,NULL::user_profile),
(478,'11111111-1111-4111-8111-111111111111','阳',5,'「皆阳应曰：“诺。”」（蒲松龄《促织》）中「阳」的正确释义是？','["山的南面，水的北面", "太阳，阳光", "表面上，假装"]'::jsonb,3,'表面上，假装','句意为：都假装答应说：“好的。”此处「阳」作表面上，假装讲。','choice',false,NULL::user_profile,NULL::user_profile),
(479,'11111111-1111-4111-8111-111111111111','要',5,'「张良出，要项伯」（司马迁《鸿门宴》）中「要」的正确释义是？','["通“邀”，邀请", "简要", "约定", "想要，需要"]'::jsonb,4,'通“邀”，邀请','句意为：张良出去，邀请项伯。此处「要」作通“邀”，邀请讲。','choice',false,NULL::user_profile,NULL::user_profile),
(480,'11111111-1111-4111-8111-111111111111','要',5,'「要言不烦」（通用教材义项）中「要」的正确释义是？','["通“邀”，邀请", "简要", "约定", "想要，需要"]'::jsonb,4,'简要','句意为：说话简明扼要，不繁琐。此处「要」作简要讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(481,'11111111-1111-4111-8111-111111111111','要',5,'「虽与府吏要，渠会永无缘」（《孔雀东南飞并序》）中「要」的正确释义是？','["通“邀”，邀请", "简要", "约定", "想要，需要"]'::jsonb,4,'约定','句意为：虽然同府吏有过约定，但同他相会永远没有机缘。此处「要」作约定讲。','choice',false,NULL::user_profile,NULL::user_profile),
(482,'11111111-1111-4111-8111-111111111111','要',5,'「要留清白在人间」（于谦《石灰吟》）中「要」的正确释义是？','["通“邀”，邀请", "简要", "约定", "想要，需要"]'::jsonb,4,'想要，需要','句意为：要把清白留在人间。此处「要」作想要，需要讲。','choice',false,NULL::user_profile,NULL::user_profile),
(483,'11111111-1111-4111-8111-111111111111','宜',5,'「不宜妄自菲薄」（诸葛亮《出师表》）中「宜」的正确释义是？','["应该，应当", "适宜，合适", "当然，无怪乎"]'::jsonb,3,'应该，应当','句意为：不应该随便看轻自己。此处「宜」作应该，应当讲。','choice',false,NULL::user_profile,NULL::user_profile),
(484,'11111111-1111-4111-8111-111111111111','宜',5,'「世易时移，变法宜矣」（《吕氏春秋》）中「宜」的正确释义是？','["应该，应当", "适宜，合适", "当然，无怪乎"]'::jsonb,3,'适宜，合适','句意为：世道变了，时代不同了，变法是适宜的。此处「宜」作适宜，合适讲。','choice',false,NULL::user_profile,NULL::user_profile),
(485,'11111111-1111-4111-8111-111111111111','宜',5,'「牡丹之爱，宜乎众矣」（周敦颐《爱莲说》）中「宜」的正确释义是？','["应该，应当", "适宜，合适", "当然，无怪乎"]'::jsonb,3,'当然，无怪乎','句意为：对于牡丹的喜爱，当然人就很多了。此处「宜」作当然，无怪乎讲。','choice',false,NULL::user_profile,NULL::user_profile),
(486,'11111111-1111-4111-8111-111111111111','遗',5,'「秦无亡矢遗镞之费」（贾谊《过秦论》）中「遗」的正确释义是？','["丢失，遗失", "给予，赠送", "舍弃，丢弃", "送交，送信", "脱离，遗弃"]'::jsonb,5,'丢失，遗失','句意为：秦国没有损失一支箭、一个箭头的耗费。此处「遗」作丢失，遗失讲。','choice',false,NULL::user_profile,NULL::user_profile),
(487,'11111111-1111-4111-8111-111111111111','遗',5,'「是以先帝简拔以遗陛下」（诸葛亮《出师表》）中「遗」的正确释义是？','["丢失，遗失", "给予，赠送", "舍弃，丢弃", "送交，送信", "脱离，遗弃"]'::jsonb,5,'给予，赠送','句意为：因此先帝选拔他们留给陛下。此处「遗」作给予，赠送讲。','choice',false,NULL::user_profile,NULL::user_profile),
(488,'11111111-1111-4111-8111-111111111111','遗',5,'「小学而大遗，吾未见其明也」（韩愈《师说》）中「遗」的正确释义是？','["丢失，遗失", "给予，赠送", "舍弃，丢弃", "送交，送信", "脱离，遗弃"]'::jsonb,5,'舍弃，丢弃','句意为：学了小的却丢了大的，我看不出他的明智。此处「遗」作舍弃，丢弃讲。','choice',false,NULL::user_profile,NULL::user_profile),
(489,'11111111-1111-4111-8111-111111111111','遗',5,'「使人遗赵王书」（《廉颇蔺相如列传》）中「遗」的正确释义是？','["丢失，遗失", "给予，赠送", "舍弃，丢弃", "送交，送信", "脱离，遗弃"]'::jsonb,5,'送交，送信','句意为：派人送给赵王一封信。此处「遗」作送交，送信讲。','choice',false,NULL::user_profile,NULL::user_profile),
(490,'11111111-1111-4111-8111-111111111111','遗',5,'「遗世独立」（苏轼《赤壁赋》）中「遗」的正确释义是？','["丢失，遗失", "给予，赠送", "舍弃，丢弃", "送交，送信", "脱离，遗弃"]'::jsonb,5,'脱离，遗弃','句意为：超脱世俗，独立存在。此处「遗」作脱离，遗弃讲。','choice',false,NULL::user_profile,NULL::user_profile),
(491,'11111111-1111-4111-8111-111111111111','贻',6,'「作《师说》以贻之」（韩愈《师说》）中「贻」的正确释义是？','["赠送，赠予", "遗留，留下", "招致"]'::jsonb,3,'赠送，赠予','句意为：写了《师说》来赠送给他。此处「贻」作赠送，赠予讲。','choice',false,NULL::user_profile,NULL::user_profile),
(492,'11111111-1111-4111-8111-111111111111','贻',6,'「贻笑大方」（通用成语）中「贻」的正确释义是？','["赠送，赠予", "遗留，留下", "招致"]'::jsonb,3,'遗留，留下','句意为：留给内行人笑话。此处「贻」作遗留，留下讲。','choice',false,NULL::user_profile,NULL::user_profile),
(493,'11111111-1111-4111-8111-111111111111','贻',6,'「自贻伊戚」（通用成语）中「贻」的正确释义是？','["赠送，赠予", "遗留，留下", "招致"]'::jsonb,3,'招致','句意为：自己给自己招来忧愁。此处「贻」作招致讲。','choice',false,NULL::user_profile,NULL::user_profile),
(494,'11111111-1111-4111-8111-111111111111','易',6,'「秦王以十五城请易寡人之璧」（《廉颇蔺相如列传》）中「易」的正确释义是？','["交换", "容易", "改变，变更"]'::jsonb,3,'交换','句意为：秦王用十五座城池请求交换我的和氏璧。此处「易」作交换讲。','choice',false,NULL::user_profile,NULL::user_profile),
(495,'11111111-1111-4111-8111-111111111111','易',6,'「岂得之难而失之易欤」（欧阳修《五代史伶官传序》）中「易」的正确释义是？','["交换", "容易", "改变，变更"]'::jsonb,3,'容易','句意为：难道是得天下难而失天下容易吗？此处「易」作容易讲。','choice',false,NULL::user_profile,NULL::user_profile),
(496,'11111111-1111-4111-8111-111111111111','易',6,'「大阉之乱，缙绅而能不易其志者」（张溥《五人墓碑记》）中「易」的正确释义是？','["交换", "容易", "改变，变更"]'::jsonb,3,'改变，变更','句意为：当魏忠贤作乱的时候，做官的人能够不改变自己志节的。此处「易」作改变，变更讲。','choice',false,NULL::user_profile,NULL::user_profile),
(497,'11111111-1111-4111-8111-111111111111','易',6,'「天下事有难易乎」（彭端淑《为学》）中「易」的正确释义是？','["交换", "容易", "改变，变更"]'::jsonb,3,'容易','句意为：天下的事情有困难和容易的区别吗？此处「易」作容易讲。','choice',false,NULL::user_profile,NULL::user_profile),
(498,'11111111-1111-4111-8111-111111111111','阴',6,'「朝晖夕阴，气象万千」（范仲淹《岳阳楼记》）中「阴」的正确释义是？','["阴天，阴暗", "山北水南", "暗中，暗地里", "阴冷，寒冷"]'::jsonb,4,'阴天，阴暗','句意为：早晨阳光明媚，傍晚阴暗迷蒙，景象千变万化。此处「阴」作阴天，阴暗讲。','choice',false,NULL::user_profile,NULL::user_profile),
(499,'11111111-1111-4111-8111-111111111111','阴',6,'「指通豫南，达于汉阴」（《愚公移山》）中「阴」的正确释义是？','["阴天，阴暗", "山北水南", "暗中，暗地里", "阴冷，寒冷"]'::jsonb,4,'山北水南','句意为：一直通向豫州南部，到达汉水南岸。此处「阴」作山北水南讲。','choice',false,NULL::user_profile,NULL::user_profile),
(500,'11111111-1111-4111-8111-111111111111','阴',6,'「阴相与谋劫单于母阏氏归汉」（班固《苏武传》）中「阴」的正确释义是？','["阴天，阴暗", "山北水南", "暗中，暗地里", "阴冷，寒冷"]'::jsonb,4,'暗中，暗地里','句意为：暗地里一起谋划劫持单于的母亲阏氏归附汉朝。此处「阴」作暗中，暗地里讲。','choice',false,NULL::user_profile,NULL::user_profile),
(501,'11111111-1111-4111-8111-111111111111','阴',6,'「阴风怒号」（范仲淹《岳阳楼记》）中「阴」的正确释义是？','["阴天，阴暗", "山北水南", "暗中，暗地里", "阴冷，寒冷"]'::jsonb,4,'阴冷，寒冷','句意为：阴冷的风怒吼着。此处「阴」作阴冷，寒冷讲。','choice',false,NULL::user_profile,NULL::user_profile),
(502,'11111111-1111-4111-8111-111111111111','右',6,'「位在廉颇之右」（《廉颇蔺相如列传》）中「右」的正确释义是？','["古代以右为尊，上", "右边", "超过"]'::jsonb,3,'古代以右为尊，上','句意为：官位在廉颇之上。此处「右」作古代以右为尊，上讲。','choice',false,NULL::user_profile,NULL::user_profile),
(503,'11111111-1111-4111-8111-111111111111','右',6,'「右备容臭」（宋濂《送东阳马生序》）中「右」的正确释义是？','["古代以右为尊，上", "右边", "超过"]'::jsonb,3,'右边','句意为：右边挂着香袋。此处「右」作右边讲。','choice',false,NULL::user_profile,NULL::user_profile),
(504,'11111111-1111-4111-8111-111111111111','右',6,'「无出其右者」（通用成语）中「右」的正确释义是？','["古代以右为尊，上", "右边", "超过"]'::jsonb,3,'超过','句意为：没有能超过他的。此处「右」作超过讲。','choice',false,NULL::user_profile,NULL::user_profile),
(505,'11111111-1111-4111-8111-111111111111','再',6,'「后秦击赵者再，李牧连却之」（苏洵《六国论》）中「再」的正确释义是？','["两次", "第二次", "再次"]'::jsonb,3,'两次','句意为：后来秦国两次攻打赵国，李牧接连打退了它。此处「再」作两次讲。','choice',false,NULL::user_profile,NULL::user_profile),
(506,'11111111-1111-4111-8111-111111111111','再',6,'「一鼓作气，再而衰」（《曹刿论战》）中「再」的正确释义是？','["两次", "第二次", "再次"]'::jsonb,3,'第二次','句意为：第一次击鼓能振作士气，第二次击鼓士气就衰落了。此处「再」作第二次讲。','choice',false,NULL::user_profile,NULL::user_profile),
(507,'11111111-1111-4111-8111-111111111111','再',6,'「用讫再火令药熔，以手拂之，其印自落」（沈括《活板》）中「再」的正确释义是？','["两次", "第二次", "再次"]'::jsonb,3,'再次','句意为：用完之后再次用火烘烤，使药熔化，用手轻轻擦拭，活字模自然脱落下来。此处「再」作两次，再次讲。','choice',false,NULL::user_profile,NULL::user_profile),
(508,'11111111-1111-4111-8111-111111111111','造',6,'「怀王使屈原造为宪令」（司马迁《屈原列传》）中「造」的正确释义是？','["制定，创制", "到……去，拜访", "仓促，匆忙"]'::jsonb,3,'制定，创制','句意为：怀王让屈原制定国家法令。此处「造」作制定，创制讲。','choice',false,NULL::user_profile,NULL::user_profile),
(509,'11111111-1111-4111-8111-111111111111','造',6,'「径造庐访成」（蒲松龄《促织》）中「造」的正确释义是？','["制定，创制", "到……去，拜访", "仓促，匆忙"]'::jsonb,3,'到……去，拜访','句意为：直接到成名家拜访他。此处「造」作到……去，拜访讲。','choice',false,NULL::user_profile,NULL::user_profile),
(510,'11111111-1111-4111-8111-111111111111','造',6,'「造次必于是」（《论语》）中「造」的正确释义是？','["制定，创制", "到……去，拜访", "仓促，匆忙"]'::jsonb,3,'仓促，匆忙','句意为：即使在仓促匆忙的时候也一定这样。此处「造」作仓促，匆忙讲。','choice',false,NULL::user_profile,NULL::user_profile),
(511,'11111111-1111-4111-8111-111111111111','贼',6,'「未及见贼而士卒离散」（欧阳修《五代史伶官传序》）中「贼」的正确释义是？','["作乱的人，敌军", "强盗", "祸害"]'::jsonb,3,'作乱的人，敌军','句意为：还没等到见到敌军，士兵就已经逃散了。此处「贼」作乱的人，敌军讲。','choice',false,NULL::user_profile,NULL::user_profile),
(512,'11111111-1111-4111-8111-111111111111','贼',6,'「贼二人得我，我幸皆杀之矣」（柳宗元《童区寄传》）中「贼」的正确释义是？','["作乱的人，敌军", "强盗", "祸害"]'::jsonb,3,'强盗','句意为：两个强盗抓住了我，我侥幸把他们都杀了。此处「贼」作强盗讲。','choice',false,NULL::user_profile,NULL::user_profile),
(513,'11111111-1111-4111-8111-111111111111','贼',6,'「淫侈之俗，日日以长，是天下之大贼也」（贾谊《论积贮疏》）中「贼」的正确释义是？','["作乱的人，敌军", "强盗", "祸害"]'::jsonb,3,'祸害','句意为：奢侈的风气一天天地滋长，这是天下的大祸害。此处「贼」作祸害讲。','choice',false,NULL::user_profile,NULL::user_profile),
(514,'11111111-1111-4111-8111-111111111111','知',6,'「人非生而知之者」（韩愈《师说》）中「知」的正确释义是？','["知道，懂得", "通“智”，智慧", "主持，管理", "感觉，察觉"]'::jsonb,4,'知道，懂得','句意为：人不是生下来就什么都知道的。此处「知」作知道，懂得讲。','choice',false,NULL::user_profile,NULL::user_profile),
(515,'11111111-1111-4111-8111-111111111111','知',6,'「则知明而行无过矣」（《劝学》）中「知」的正确释义是？','["知道，懂得", "通“智”，智慧", "主持，管理", "感觉，察觉"]'::jsonb,4,'通“智”，智慧','句意为：那么就会智慧明达，行为没有过错了。此处「知」作通“智”，智慧讲。','choice',false,NULL::user_profile,NULL::user_profile),
(516,'11111111-1111-4111-8111-111111111111','知',6,'「吾与之共知越国之政」（《勾践灭吴》）中「知」的正确释义是？','["知道，懂得", "通“智”，智慧", "主持，管理", "感觉，察觉"]'::jsonb,4,'主持，管理','句意为：我和他共同主持越国的政事。此处「知」作主持，管理讲。','choice',false,NULL::user_profile,NULL::user_profile),
(517,'11111111-1111-4111-8111-111111111111','知',6,'「不知口体之奉不若人也」（宋濂《送东阳马生序》）中「知」的正确释义是？','["知道，懂得", "通“智”，智慧", "主持，管理", "感觉，察觉"]'::jsonb,4,'感觉，察觉','句意为：不觉得吃的穿的不如别人。此处「知」作感觉，察觉讲。','choice',false,NULL::user_profile,NULL::user_profile),
(518,'11111111-1111-4111-8111-111111111111','致',6,'「以致天下之士」（贾谊《过秦论》）中「致」的正确释义是？','["招纳，招致", "到达", "得到，取得", "表达，述说", "意态，情趣"]'::jsonb,5,'招纳，招致','句意为：来招纳天下的贤士。此处「致」作招纳，招致讲。','choice',false,NULL::user_profile,NULL::user_profile),
(519,'11111111-1111-4111-8111-111111111111','致',6,'「非利足也，而致千里」（《劝学》）中「致」的正确释义是？','["招纳，招致", "到达", "得到，取得", "表达，述说", "意态，情趣"]'::jsonb,5,'到达','句意为：不是脚走得快，却能到达千里之外。此处「致」作到达讲。','choice',false,NULL::user_profile,NULL::user_profile),
(520,'11111111-1111-4111-8111-111111111111','致',6,'「家贫，无从致书以观」（宋濂《送东阳马生序》）中「致」的正确释义是？','["招纳，招致", "到达", "得到，取得", "表达，述说", "意态，情趣"]'::jsonb,5,'得到，取得','句意为：家里贫穷，没有办法得到书来看。此处「致」作得到，取得讲。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(521,'11111111-1111-4111-8111-111111111111','致',6,'「听妇前致词」（杜甫《石壕吏》）中「致」的正确释义是？','["招纳，招致", "到达", "得到，取得", "表达，述说", "意态，情趣"]'::jsonb,5,'表达，述说','句意为：听到老妇人上前诉说。此处「致」作表达，述说讲。','choice',false,NULL::user_profile,NULL::user_profile),
(522,'11111111-1111-4111-8111-111111111111','致',6,'「所以兴怀，其致一也」（王羲之《兰亭集序》）中「致」的正确释义是？','["招纳，招致", "到达", "得到，取得", "表达，述说", "意态，情趣"]'::jsonb,5,'意态，情趣','句意为：触发人们情怀的原因，它的意态情趣是一样的。此处「致」作意态，情趣讲。','choice',false,NULL::user_profile,NULL::user_profile),
(523,'11111111-1111-4111-8111-111111111111','质',6,'「厚币委质事楚」（司马迁《屈原列传》）中「质」的正确释义是？','["通“贽”，见面礼", "正，刚刚", "质地，本体", "砧板"]'::jsonb,4,'通“贽”，见面礼','句意为：用厚礼和见面礼侍奉楚国。此处「质」作通“贽”，见面礼讲。','choice',false,NULL::user_profile,NULL::user_profile),
(524,'11111111-1111-4111-8111-111111111111','质',6,'「质明，避哨竹林中」（文天祥《指南录后序》）中「质」的正确释义是？','["通“贽”，见面礼", "正，刚刚", "质地，本体", "砧板"]'::jsonb,4,'正，刚刚','句意为：天刚亮的时候，在竹林中躲避哨兵。此处「质」作正，刚刚讲。','choice',false,NULL::user_profile,NULL::user_profile),
(525,'11111111-1111-4111-8111-111111111111','质',6,'「玉质而金色」（刘基《卖柑者言》）中「质」的正确释义是？','["通“贽”，见面礼", "正，刚刚", "质地，本体", "砧板"]'::jsonb,4,'质地，本体','句意为：质地像玉一样，颜色像金一样。此处「质」作质地，本体讲。','choice',false,NULL::user_profile,NULL::user_profile),
(526,'11111111-1111-4111-8111-111111111111','质',6,'「君不如肉袒伏斧质请罪」（《廉颇蔺相如列传》）中「质」的正确释义是？','["通“贽”，见面礼", "正，刚刚", "质地，本体", "砧板"]'::jsonb,4,'砧板','句意为：您不如袒露上身伏在斧质上请罪。此处「质」作砧板讲。','choice',false,NULL::user_profile,NULL::user_profile),
(527,'11111111-1111-4111-8111-111111111111','治',6,'「单于使卫律治其事」（班固《苏武传》）中「治」的正确释义是？','["审理，查办", "训练，部署", "治理得好，安定", "医治"]'::jsonb,4,'审理，查办','句意为：单于派卫律审理这个案件。此处「治」作审理，查办讲。','choice',false,NULL::user_profile,NULL::user_profile),
(528,'11111111-1111-4111-8111-111111111111','治',6,'「今治水军八十万众」（司马光《赤壁之战》）中「治」的正确释义是？','["审理，查办", "训练，部署", "治理得好，安定", "医治"]'::jsonb,4,'训练，部署','句意为：现在训练部署了八十万水军。此处「治」作训练，部署讲。','choice',false,NULL::user_profile,NULL::user_profile),
(529,'11111111-1111-4111-8111-111111111111','治',6,'「无为而治」（通用成语）中「治」的正确释义是？','["审理，查办", "训练，部署", "治理得好，安定", "医治"]'::jsonb,4,'治理得好，安定','句意为：什么都不做就能治理得好，天下安定。此处「治」作治理得好，安定讲。','choice',false,NULL::user_profile,NULL::user_profile),
(530,'11111111-1111-4111-8111-111111111111','治',6,'「医之好治不病以为功」（《扁鹊见蔡桓公》）中「治」的正确释义是？','["审理，查办", "训练，部署", "治理得好，安定", "医治"]'::jsonb,4,'医治','句意为：医生喜欢给没病的人治病，把治好病当作自己的功劳。此处「治」作医治讲。','choice',false,NULL::user_profile,NULL::user_profile),
(531,'11111111-1111-4111-8111-111111111111','诸',6,'「投诸渤海之尾」（《愚公移山》）中「诸」的正确释义是？','["之于", "之乎", "各位，众"]'::jsonb,3,'之于','句意为：把它扔到渤海的边上。此处「诸」作之于讲。','choice',false,NULL::user_profile,NULL::user_profile),
(532,'11111111-1111-4111-8111-111111111111','诸',6,'「王尝语庄子以好乐，有诸」（《孟子》）中「诸」的正确释义是？','["之于", "之乎", "各位，众"]'::jsonb,3,'之乎','句意为：大王曾经告诉庄子您爱好音乐，有这回事吗？此处「诸」作之乎讲。','choice',false,NULL::user_profile,NULL::user_profile),
(533,'11111111-1111-4111-8111-111111111111','诸',6,'「诸君而有意，瞻予马首可也」（徐珂《冯婉贞》）中「诸」的正确释义是？','["之于", "之乎", "各位，众"]'::jsonb,3,'各位，众','句意为：各位如果有这个心意，看我的马头行事就可以了。此处「诸」作各位，众讲。','choice',false,NULL::user_profile,NULL::user_profile),
(534,'11111111-1111-4111-8111-111111111111','逐',6,'「逐至东门」（蒲松龄《促织》）中「逐」的正确释义是？','["追赶", "流放，驱逐", "争夺"]'::jsonb,3,'追赶','句意为：一直追赶到东门。此处「逐」作追赶讲。','choice',false,NULL::user_profile,NULL::user_profile),
(535,'11111111-1111-4111-8111-111111111111','逐',6,'「放逐屈原」（司马迁《屈原列传》）中「逐」的正确释义是？','["追赶", "流放，驱逐", "争夺"]'::jsonb,3,'流放，驱逐','句意为：把屈原流放驱逐。此处「逐」作流放，驱逐讲。','choice',false,NULL::user_profile,NULL::user_profile),
(536,'11111111-1111-4111-8111-111111111111','逐',6,'「逐鹿中原」（通用成语）中「逐」的正确释义是？','["追赶", "流放，驱逐", "争夺"]'::jsonb,3,'争夺','句意为：在中原争夺天下。此处「逐」作争夺讲。','choice',false,NULL::user_profile,NULL::user_profile),
(537,'11111111-1111-4111-8111-111111111111','族',6,'「族秦者秦也，非天下也」（杜牧《阿房宫赋》）中「族」的正确释义是？','["灭族", "类，一类人", "筋骨交错聚结之处"]'::jsonb,3,'灭族','句意为：灭掉秦国的是秦国自己，不是天下人。此处「族」作灭族讲。','choice',false,NULL::user_profile,NULL::user_profile),
(538,'11111111-1111-4111-8111-111111111111','族',6,'「士大夫之族」（韩愈《师说》）中「族」的正确释义是？','["灭族", "类，一类人", "筋骨交错聚结之处"]'::jsonb,3,'类，一类人','句意为：士大夫这类人。此处「族」作类，一类人讲。','choice',false,NULL::user_profile,NULL::user_profile),
(539,'11111111-1111-4111-8111-111111111111','族',6,'「每至于族，吾见其难为」（《庖丁解牛》）中「族」的正确释义是？','["灭族", "类，一类人", "筋骨交错聚结之处"]'::jsonb,3,'筋骨交错聚结之处','句意为：每当碰到筋骨交错聚结的地方，我见它难以下手。此处「族」作筋骨交错聚结之处讲。','choice',false,NULL::user_profile,NULL::user_profile),
(540,'11111111-1111-4111-8111-111111111111','卒',6,'「卒相与欢，为刎颈之交」（《廉颇蔺相如列传》）中「卒」的正确释义是？','["最终，终于", "士兵", "死亡", "通“猝”，突然"]'::jsonb,4,'最终，终于','句意为：两人最终和好，成为生死与共的朋友。此处「卒」作最终，终于讲。','choice',false,NULL::user_profile,NULL::user_profile),
(541,'11111111-1111-4111-8111-111111111111','卒',6,'「戍卒叫，函谷举」（杜牧《阿房宫赋》）中「卒」的正确释义是？','["最终，终于", "士兵", "死亡", "通“猝”，突然"]'::jsonb,4,'士兵','句意为：戍边的士兵呐喊起来，函谷关被攻破。此处「卒」作士兵讲。','choice',false,NULL::user_profile,NULL::user_profile),
(542,'11111111-1111-4111-8111-111111111111','卒',6,'「初，鲁肃闻刘表卒」（司马光《赤壁之战》）中「卒」的正确释义是？','["最终，终于", "士兵", "死亡", "通“猝”，突然"]'::jsonb,4,'死亡','句意为：当初，鲁肃听说刘表死了。此处「卒」作死亡讲。','choice',false,NULL::user_profile,NULL::user_profile),
(543,'11111111-1111-4111-8111-111111111111','卒',6,'「卒起不意，尽失其度」（《荆轲刺秦王》）中「卒」的正确释义是？','["最终，终于", "士兵", "死亡", "通“猝”，突然"]'::jsonb,4,'通“猝”，突然','句意为：事情突然发生，没有意料到，大家都失去了常态。此处「卒」作通“猝”，突然讲。','choice',false,NULL::user_profile,NULL::user_profile),
(544,'11111111-1111-4111-8111-111111111111','走',6,'「老翁逾墙走」（杜甫《石壕吏》）中「走」的正确释义是？','["逃跑", "趋向，延伸", "奔跑"]'::jsonb,3,'逃跑','句意为：老翁翻墙逃跑了。此处「走」作逃跑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(545,'11111111-1111-4111-8111-111111111111','走',6,'「骊山北构而西折，直走咸阳」（杜牧《阿房宫赋》）中「走」的正确释义是？','["逃跑", "趋向，延伸", "奔跑"]'::jsonb,3,'趋向，延伸','句意为：骊山从北面建起，向西折去，一直延伸到咸阳。此处「走」作趋向，延伸讲。','choice',false,NULL::user_profile,NULL::user_profile),
(546,'11111111-1111-4111-8111-111111111111','走',6,'「兔走触株」（《守株待兔》）中「走」的正确释义是？','["逃跑", "趋向，延伸", "奔跑"]'::jsonb,3,'奔跑','句意为：兔子奔跑时撞到了树桩上。此处「走」作奔跑讲。','choice',false,NULL::user_profile,NULL::user_profile),
(547,'11111111-1111-4111-8111-111111111111','左',6,'「左右欲刃相如」（《廉颇蔺相如列传》）中「左」的正确释义是？','["身边侍从", "贬官（古代左为卑）", "两边"]'::jsonb,3,'身边侍从','句意为：身边侍从想要杀蔺相如。此处「左」作身边侍从讲。','choice',false,NULL::user_profile,NULL::user_profile),
(548,'11111111-1111-4111-8111-111111111111','左',6,'「予左迁九江郡司马」（白居易《琵琶行并序》）中「左」的正确释义是？','["身边侍从", "贬官（古代左为卑）", "两边"]'::jsonb,3,'贬官（古代左为卑）','句意为：我被贬官为九江郡司马。此处「左」作贬官（古代左为卑）讲。','choice',false,NULL::user_profile,NULL::user_profile),
(549,'11111111-1111-4111-8111-111111111111','左',6,'「东西植松柏，左右种梧桐」（《孔雀东南飞并序》）中「左」的正确释义是？','["身边侍从", "贬官（古代左为卑）", "两边"]'::jsonb,3,'两边','句意为：东西两边种着松柏，左右两边种着梧桐。此处「左」作两边讲。','choice',false,NULL::user_profile,NULL::user_profile),
(550,'11111111-1111-4111-8111-111111111111','坐',6,'「项王、项伯东向坐」（司马迁《鸿门宴》）中「坐」的正确释义是？','["坐下，入座", "通“座”，座位", "因为", "犯罪"]'::jsonb,4,'坐下，入座','句意为：项王、项伯面向东坐下。此处「坐」作坐下，入座讲。','choice',false,NULL::user_profile,NULL::user_profile),
(551,'11111111-1111-4111-8111-111111111111','坐',6,'「因击沛公于坐」（司马迁《鸿门宴》）中「坐」的正确释义是？','["坐下，入座", "通“座”，座位", "因为", "犯罪"]'::jsonb,4,'通“座”，座位','句意为：趁机在座位上袭击沛公。此处「坐」作通“座”，座位讲。','choice',false,NULL::user_profile,NULL::user_profile),
(552,'11111111-1111-4111-8111-111111111111','坐',6,'「停车坐爱枫林晚」（杜牧《山行》）中「坐」的正确释义是？','["坐下，入座", "通“座”，座位", "因为", "犯罪"]'::jsonb,4,'因为','句意为：停下车来，因为喜爱这傍晚的枫林。此处「坐」作因为讲。','choice',false,NULL::user_profile,NULL::user_profile),
(553,'11111111-1111-4111-8111-111111111111','坐',6,'「何坐？坐盗」（《晏子使楚》）中「坐」的正确释义是？','["坐下，入座", "通“座”，座位", "因为", "犯罪"]'::jsonb,4,'犯罪','句意为：犯了什么罪？犯了盗窃罪。此处「坐」作犯罪讲。','choice',false,NULL::user_profile,NULL::user_profile),
(554,'11111111-1111-4111-8111-111111111111','陟',6,'「陟罚臧否，不宜异同」（诸葛亮《出师表》）中「陟」的正确释义是？','["处罚，惩罚", "提拔，晋升", "表扬，赞许", "登高，上升"]'::jsonb,4,'提拔，晋升','句意为：奖惩功过好坏，不应该因在宫中或府中而有所不同。此处「陟」作提拔，晋升讲。','choice',true,NULL::user_profile,NULL::user_profile),
(555,'11111111-1111-4111-8111-111111111111','黜',6,'「三载考绩，三考，黜陟幽明」（《尚书·舜典》）中「黜」的正确释义是？','["罢免，贬退", "废除，排斥"]'::jsonb,2,'罢免，贬退','句意为「三年考核一次政绩，考核三次之后，罢免昏庸的、提拔贤明的」。「黜」与「陟」对举，指罢免、贬退；「废除、排斥」多用于学说制度，与此处考核官吏的语境不合。','choice',true,NULL::user_profile,NULL::user_profile),
(556,'11111111-1111-4111-8111-111111111111','黜',6,'「罢黜百家，独尊儒术」（班固《汉书》）中「黜」的正确释义是？','["罢免，贬退", "废除，排斥"]'::jsonb,2,'废除，排斥','句意为：废除排斥各家学说，只尊崇儒家思想。此处「黜」作废除，排斥讲。','choice',false,NULL::user_profile,NULL::user_profile),
(557,'11111111-1111-4111-8111-111111111111','陟',6,'「陟彼高冈，我马玄黄」（《诗经·周南·卷耳》）中「陟」的正确释义是？','["登上，升上", "提拔，晋升", "越过，跨过", "罢免，贬退"]'::jsonb,4,'登上，升上','句意为「登上那高高的山冈，我的马儿已经疲惫变色」。「陟」本义是由低处走向高处，即登上；「提拔」是它的引申义，须在官职升降的语境里才成立。','choice',false,NULL::user_profile,NULL::user_profile),
(558,'11111111-1111-4111-8111-111111111111','族',6,'「山东豪俊遂并起而亡秦族矣」（贾谊《过秦论》）中「族」的正确释义是？','["家族，宗族", "类，一类人", "灭族", "筋骨交错聚结之处"]'::jsonb,4,'家族，宗族','句意为「崤山以东的英雄豪杰于是一齐起事，灭亡了秦王朝的宗族」。「族」在此指宗族、家族；若解作「灭族」，就成了「灭亡、灭族秦的宗族」，语义重复不通。','choice',false,NULL::user_profile,NULL::user_profile),
(559,'11111111-1111-4111-8111-111111111111','族',6,'「族庖月更刀，折也」（《庄子·庖丁解牛》）中「族」的正确释义是？','["一般的，普通的", "家族，宗族", "灭族", "筋骨交错聚结之处"]'::jsonb,4,'一般的，普通的','句意为「一般的厨师每月就要换一把刀，因为他们是用刀砍断骨头」。「族庖」与上文「良庖」相对，指普通厨师，「族」取「众、一般」之义。','choice',false,NULL::user_profile,NULL::user_profile),
(560,'11111111-1111-4111-8111-111111111111','治',6,'「治于人者食人，治人者食于人」（《孟子·滕文公上》）中「治」的正确释义是？','["治理，统治", "医治", "惩处，审理", "训练，部署"]'::jsonb,4,'治理，统治','句意为「被人统治的人供养别人，统治别人的人受人供养」。「治」是「治理、统治」，「治于人」即被人统治，是这个义项的被动用法。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;
INSERT INTO "question" ("id","class_id","word","group_no","stem","options","option_count","answer","explain","type","patched","_created_by","_updated_by") VALUES
(561,'11111111-1111-4111-8111-111111111111','质',6,'「必以长安君为质，兵乃出」（《战国策·赵策》）中「质」的正确释义是？','["人质，抵押品", "质地，本质", "通「贽」，见面礼", "砧板"]'::jsonb,4,'人质，抵押品','句意为「一定要用长安君作为人质，（齐国的）军队才会出动」。「质」指抵押的人或物；「见面礼」是「贽」的假借义，用于初次求见，与此处语境不符。','choice',false,NULL::user_profile,NULL::user_profile),
(562,'11111111-1111-4111-8111-111111111111','质',6,'「质胜文则野，文胜质则史」（《论语·雍也》）中「质」的正确释义是？','["质朴，朴实", "质地，本质", "人质，抵押品", "正，刚刚"]'::jsonb,4,'质朴，朴实','句意为「质朴超过文采就显得粗野，文采超过质朴就显得虚浮」。「质」与「文」相对，指人内在的质朴；「质地」说的是物品的材料，不合此处论人的语境。','choice',false,NULL::user_profile,NULL::user_profile),
(563,'11111111-1111-4111-8111-111111111111','质',6,'「余立侍左右，援疑质理」（宋濂《送东阳马生序》）中「质」的正确释义是？','["询问，质问", "质朴，朴实", "质地，本质", "通「贽」，见面礼"]'::jsonb,4,'询问，质问','句意为「我站着陪侍在他左右，提出疑难，询问道理」。「援疑质理」中「援」与「质」对举，都是「提出、询问」的意思。','choice',false,NULL::user_profile,NULL::user_profile),
(564,'11111111-1111-4111-8111-111111111111','易',6,'「高祖为亭长，素易诸吏」（《史记·高祖本纪》）中「易」的正确释义是？','["轻视，看不起", "交换", "容易", "改变，变更"]'::jsonb,4,'轻视，看不起','句意为「高祖做亭长时，一向轻视衙门里的那些官吏」。「素易诸吏」说的是态度上的轻慢，不是「交换」，也不是「容易」。','choice',false,NULL::user_profile,NULL::user_profile),
(565,'11111111-1111-4111-8111-111111111111','阴',6,'「佳木秀而繁阴」（欧阳修《醉翁亭记》）中「阴」的正确释义是？','["树荫", "阴天，阴暗", "山的北面、水的南面", "暗中，暗地里"]'::jsonb,4,'树荫','句意为「好的树木枝叶茂盛，形成浓密的树荫」。「阴」通「荫」，指树木遮蔽出的阴凉；「山北水南」是方位义，与「佳木」搭配不通。','choice',false,NULL::user_profile,NULL::user_profile),
(566,'11111111-1111-4111-8111-111111111111','造',6,'「复造候风地动仪」（范晔《张衡传》）中「造」的正确释义是？','["制造，建造", "到……去，拜访", "制定，创制", "仓促，匆忙"]'::jsonb,4,'制造，建造','句意为「又制造了候风地动仪」。「造」指制作器物；「制定」用于法令制度，与这里的器物不搭配。','choice',false,NULL::user_profile,NULL::user_profile),
(567,'11111111-1111-4111-8111-111111111111','坐',6,'「坐糜廪粟而不知耻」（刘基《卖柑者言》）中「坐」的正确释义是？','["徒然，白白地", "因为", "犯罪", "通「座」，座位"]'::jsonb,4,'徒然，白白地','句意为「白白地消耗国家粮库里的粮食却不知道羞耻」。「坐」在这里是「空、徒然」，修饰「糜廪粟」，不是表原因的「因为」。','choice',false,NULL::user_profile,NULL::user_profile),
(568,'11111111-1111-4111-8111-111111111111','陟',6,'「文王陟降，在帝左右」（《诗经·大雅·文王》）中「陟」的正确释义是？','["上升，登上", "提拔，晋升", "罢免，贬退", "越过，跨过"]'::jsonb,4,'上升，登上','句意为「文王的神灵上下于天帝左右」。「陟降」是「上升」与「下降」的对举，此处取本义「上升」，与官职升迁无关。','choice',false,NULL::user_profile,NULL::user_profile),
(569,'11111111-1111-4111-8111-111111111111','易',6,'「易其田畴，薄其税敛」（《孟子·尽心上》）中「易」的正确释义是？','["治理，整治", "交换", "容易", "轻视，看不起"]'::jsonb,4,'治理，整治','句意为「整治他们的田地，减轻他们的赋税」。「易其田畴」是整修农田，「交换」与「田地」搭配不通。','choice',false,NULL::user_profile,NULL::user_profile),
(570,'11111111-1111-4111-8111-111111111111','知',6,'「绝宾客之知」（司马迁《报任安书》）中「知」的正确释义是？','["交往，交好", "知道，懂得", "主持，管理", "通「智」，智慧"]'::jsonb,4,'交往，交好','句意为「断绝与宾客的交往」。「知」在此指交好、往来，「绝」正说明这里说的是人际关系上的切断。','choice',false,NULL::user_profile,NULL::user_profile),
(571,'11111111-1111-4111-8111-111111111111','走',6,'「太史公牛马走司马迁再拜言」（司马迁《报任安书》）中「走」的正确释义是？','["仆人，谦称", "奔跑", "逃跑", "趋向，延伸"]'::jsonb,4,'仆人，谦称','句意为「像牛马一样供人驱使的仆人太史公司马迁再拜陈说」。「牛马走」是自谦之辞，「走」指供人奔走役使的人。','choice',false,NULL::user_profile,NULL::user_profile),
(572,'11111111-1111-4111-8111-111111111111','逐',6,'「逐水草而居」（《汉书·匈奴传》）中「逐」的正确释义是？','["跟随，追随", "追赶", "流放，驱逐", "争夺"]'::jsonb,4,'跟随，追随','句意为「跟随着水草而迁徙居住」。「逐」是「追随」；「追赶」意味着前方有逃跑的对象，不合游牧生活的语境。','choice',false,NULL::user_profile,NULL::user_profile),
(573,'11111111-1111-4111-8111-111111111111','诸',6,'「宋人资章甫而适诸越」（《庄子·逍遥游》）中「诸」的正确释义是？','["于", "之于", "之乎", "各位，众"]'::jsonb,4,'于','句意为「宋国人贩卖礼帽到越国去」。「适诸越」即「到越国去」，「诸」相当于介词「于」；若解作「之于」，句中没有可被代词指代的对象。','choice',false,NULL::user_profile,NULL::user_profile),
(574,'11111111-1111-4111-8111-111111111111','造',6,'「肆成人有德，小子有造」（《诗经·大雅·思齐》）中「造」的正确释义是？','["成就", "制造，建造", "到……去，拜访", "仓促，匆忙"]'::jsonb,4,'成就','句意为「成年人有德行，年轻人有成就」。「有造」即有所成就，「造」指学业、德业上的建树。','choice',false,NULL::user_profile,NULL::user_profile) ON CONFLICT DO NOTHING;

COMMIT;

-- 自检（可手动执行，应返回 16 / 1 / 6 / 574）
-- SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('study_class','question_group','work','question','student','pet','credit_ledger','practice_session','answer_detail','wrong_question','wrong_source','question_report','question_change_log','leaderboard_reset','admin_export_log','announcement');
-- SELECT (SELECT count(*) FROM study_class), (SELECT count(*) FROM question_group), (SELECT count(*) FROM question);
