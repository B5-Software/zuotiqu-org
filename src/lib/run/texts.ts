import type { Rng } from '../rng';
import type { ObstacleKind } from './world';

const FAIL: Record<ObstacleKind, string[]> = {
  homework: [
    '作业堆把你压住了。它对每个人都一样，不是针对你。',
    '这摞作业还没写完，但你已经跑了很远。',
    '五三和黄冈同时从天而降，草稿纸也没能接住。',
    '周末作业写到一半发现还有背面，脚下一滑。',
    '老师说“就布置两张小卷子”，结果双面印了十六版。',
    '先把这一摞放一放，明天再决定从哪一页翻开。',
  ],
  alarm: [
    '闹钟响了。今天的第一节课，依然是八点。',
    '又被叫醒了。休息一下，闹钟会等你。',
    '你按掉了第 7 个延后闹钟，终于没跑过第 8 个。',
    '早八的铃声总比太阳先一步抵达床头。',
    '“再睡五分钟”是人类历史上最脆弱的承诺。',
    '没关系，就算迟到一分钟，地球也照样转。',
  ],
  notice: [
    '家长群@了你。一条通知，比障碍物还准。',
    '群里发了一条通知。消息很多，可以先关掉一会儿。',
    '“请各位收到请回复”——结果你跳晚了半拍。',
    '教务系统忽然发来一条“选课截止提醒”。',
    '学习群有人接龙今晚刷到第几套了，你当场踩空。',
    '手机免打扰开了之后，世界安静了不少。',
  ],
  ranking: [
    '排名榜刷新了。一个数字，装不下你整个人。',
    '月考排名榜挡住了去路。榜单会变，你也会。',
    '被张贴在走廊正中间的红榜绊了一跤。',
    '前一名比你高 0.5 分，但风吹过来的时候，你们一样凉快。',
    '名次栏只够写三位数，写不下你做过的所有白日梦。',
    '走出这张榜单的影子，前面的草稿纸还宽得很。',
  ],
};

const GENERIC = [
  '先停一下，喝口水，再跑也不迟。',
  '这一局结束了。分数会过去，你还在。',
  '草稿纸用完了，刚好可以抬头看看窗外。',
];

export function pickFailText(kind: ObstacleKind | null, rng: Rng): string {
  const pool = kind ? FAIL[kind] : GENERIC;
  return pool[Math.floor(rng() * pool.length)];
}

export function rankTitle(score: number): string {
  if (score >= 1500) return '特级做题区永动机';
  if (score >= 900) return '高阶草稿纸冲锋手';
  if (score >= 450) return '早八走廊疾走生';
  if (score >= 150) return '刚撕完一页五三';
  return '课间散步路过选手';
}
