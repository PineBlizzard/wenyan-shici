/**
 * 小文台词库（抄 `交付\小文台词库.md`，24 条按形态 + 4 条通用 + 2 条特殊）
 *
 * 口径（方案 4.3）：按当前形态随机取一条，**同一次会话不相邻重复**；
 * 特殊台词固定触发、不参与随机池。
 */
import { petFormOf } from '@shared/api.interface';

/** 五档形态各 4 条，下标与 PET_FORMS 同序 */
const FORM_LINES: readonly string[][] = [
  [
    '吾乃……咦，还没孵出来呢。',
    '壳里闷得慌，快喂我一口。',
    '啵——差一点就破壳了。',
    '且待些时日，吾自破壳而出。',
  ],
  [
    '学而时习之，不亦……饿了。',
    '肚子圆，学问也圆。',
    '再答对三题，我给你摇尾巴。',
    '勿以题少而不为。',
  ],
  [
    '今日之我，胜昨日之我。',
    '书卷卷好了，就等你来读。',
    '角长了，胆子也长了。',
    '温故而知新，可以去喂我了。',
  ],
  [
    '你这几日的功夫，我都看在眼里。',
    '不急，慢慢来，稳者胜。',
    '氅披上了，气也沉了。',
    '错题不羞，不回头才羞。',
  ],
  [
    '云从龙，你从题。',
    '满身金光，不如你多答一题。',
    '我在此处，替你镇着场子。',
    '学海无涯，我陪你渡。',
  ],
];

const COMMON_LINES = [
  '累了就歇会儿，我不跑。',
  '点我做什么？我只是一只小麒麟。',
  '今日学分，攒够了吗？',
  '你答题，我长个儿，公平。',
];

/** 首次进站（localStorage 只显示一次） */
export const PET_FIRST_LINE = '双击或长按我，能打开面板；拖我也行～';
/** 满级后点喂养（决策 152） */
export const PET_MAX_LEVEL_LINE = '我已经满级啦，学分留着给我买衣服吧～';

let lastLine = '';

function pickFrom(pool: readonly string[], avoid: string): string {
  const candidates = pool.length > 1 ? pool.filter((line) => line !== avoid) : [...pool];
  return candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0] ?? '';
}

/** 随机一句：形态 4 条 + 通用 4 条同池，避开上一次说过的那条 */
export function pickPetLine(level: number): string {
  const formLines = FORM_LINES[petFormOf(level)] ?? FORM_LINES[0];
  const pool = [...formLines, ...COMMON_LINES];
  const line = pickFrom(pool, lastLine);
  lastLine = line;
  return line;
}

/** 喂养成功后宠物说的话：服务端有兜底台词，前端优先用服务端那句 */
export function pickFeedLine(level: number, fromServer?: string): string {
  const line = fromServer?.trim() ? fromServer : pickFrom(FORM_LINES[petFormOf(level)] ?? [], lastLine);
  lastLine = line;
  return line;
}


/**
 * R8-06 签到台词：与服务端 CHECKIN_LINES 同两句（gained=10 用签到台词，gained=0 服务端回「今天已经签过啦」）。
 * 服务端有返回就用服务端的，空白时按本地两句兜底。
 */
const CHECKIN_LINES = [
  '签到 +10，今天也一起加油。',
  '又见面了，学分 +10～',
];

export function pickCheckinLine(fromServer?: string): string {
  const line = fromServer?.trim() ? fromServer : pickFrom(CHECKIN_LINES, lastLine);
  lastLine = line;
  return line;
}
