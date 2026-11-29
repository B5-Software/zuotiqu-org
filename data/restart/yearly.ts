import type { Rng } from '../../src/lib/rng';
import type { Effects, Stage } from '../../src/lib/restart/types';

export interface YearlyBeat {
  text: string;
  kind: 'quiet' | 'accident';
  effects?: Effects;
}

interface BeatInput {
  age: number;
  stage: Stage;
  flags: Set<string>;
  props: Record<'grade' | 'health' | 'family' | 'joy' | 'network' | 'juan', number>;
}

const POOL: Record<Stage, string[]> = {
  infancy: [
    '学会了把积木叠高再一把推倒，咯咯笑个不停。',
    '在院子里追着一只花猫跑了半条巷子，晚饭多喝了半碗粥。',
    '翻开绘本指着插图问“这是什么”，家里人耐心地答了一下午。',
    '在幼儿园学会了自己系鞋带，走路时低头看了好几眼。',
    '午睡醒来发现窗台上停着一只麻雀，发了十分钟呆。',
    '因为能从一数到二十，被亲戚夸了整整一个春节。',
  ],
  primary: [
    '下课铃一响冲出教室跳皮筋，把红领巾甩在肩后。',
    '数学小测发下来得了九十八分，为丢掉的那两分懊恼了一下午。',
    '放学路上花五毛钱买了一根冰棍，走回家刚好舔完。',
    '练习册背面悄悄画了一排火柴人战斗漫画。',
    '背诵课文卡在最后一句，站在走廊里背了五遍才进教室。',
    '夏天的午后教室吊扇呼呼转，差点在语文课上打瞌睡。',
  ],
  junior: [
    '月考排名贴在黑板旁边，你远远瞄了一眼自己的名字就走了。',
    '晚饭后和同桌绕操场走了三圈，聊完作业又聊新出的漫画。',
    '物理实验课用小灯泡亮起来那一刻，突然觉得电路挺神奇。',
    '把错题本的第一页抄得格外工整，第二页开始字迹放飞。',
    '周五放学天上下起小雨，几个人挤在屋檐下等家长来接。',
  ],
  senior: [
    '桌角的倒计时又翻过去十页，草稿纸攒了厚厚一摞。',
    '晚自习下课吹到一阵凉风，操场上已经有人开始夜跑。',
    '做完一套理综/文综模拟卷，手指肚上沾满了铅笔灰。',
    '课间十分钟趴在桌上睡着了，醒来手臂上印着红印子。',
    '和前后桌偷偷交换了一包辣条，像完成一次地下接头。',
  ],
  college: [
    '在图书馆四楼靠窗抢到插座，看窗外银杏叶黄了又落。',
    '和室友半夜拼单点了顿烧烤，边吃边吐槽下周的早八点名。',
    '选修课上偶然听到一个没听说过的冷门领域，记了半页笔记。',
    '期末周在走廊里背讲义，咖啡一天喝了两杯。',
    '骑着共享单车穿过林荫道去教学楼，赶在打铃前十秒坐下。',
  ],
  work: [
    '早高峰挤上地铁，顺手把昨晚没写完的周报在手机备忘录里补了两行。',
    '发工资那天点了一顿平时舍不得点的外卖，觉得日子还算有盼头。',
    '周六一觉睡到十一点，起来慢悠悠煎了个鸡蛋配牛奶。',
    '帮朋友搬了一趟家，结束后几个人坐在地板上吃盒饭。',
    '工作群突然安静了一整晚，你居然有点不习惯。',
  ],
  midlife: [
    '学会了把手机调成静音放客厅，晚上十点半准时上床看几页闲书。',
    '陪家人在公园走了五千步，发现路边那棵玉兰比去年开得更早。',
    '体检报告没有新增异常项，比任何表彰都让人松一口气。',
    '整理储物间时翻出十几年前的旧笔记本，自己看了一会儿笑出声。',
    '周末自己炖了一锅排骨汤，屋子里满是香味。',
  ],
  later: [
    '清晨去菜市场买了把刚摘的小青菜，顺道和摊主聊了两句天气。',
    '下午泡一壶茶坐在阳台晒太阳，看楼下放学的小朋友跑过去。',
    '把以前一直没看完的大部头小说读完了三分之一，一点也不赶时间。',
    '老朋友打来电话聊了二十分钟，约好等暖和了去公园下棋。',
    '晚饭后沿河边慢慢走了一圈，记起年轻时好像很少这样看晚霞。',
  ],
};

const CONDITIONAL_BEATS: Array<{ test: (i: BeatInput) => boolean; text: string }> = [
  { test: (i) => i.flags.has('dating') && !i.flags.has('married') && !i.flags.has('divorced'), text: '周末和喜欢的人一起去逛旧书摊、压马路，时间过得特别快。' },
  { test: (i) => i.flags.has('married') && !i.flags.has('divorced'), text: '下班回家家里亮着一盏灯，两个人为晚饭吃面还是吃饭猜拳。' },
  { test: (i) => i.flags.has('has_kid') && i.age >= 26 && i.age <= 48, text: '半夜听见孩子翻身踢被子，起身掖好被角又站着看了一会儿。' },
  { test: (i) => i.flags.has('has_house'), text: '去五金店买了个新灯泡自己换上，在属于自己的客厅里踩实了地面。' },
  { test: (i) => i.flags.has('startup') && i.age < 60, text: '自己带的小摊子起起伏伏，但账目和方向都握在自己手里。' },
  { test: (i) => i.flags.has('off_ladder'), text: '早已不看任何同龄人进度条，按照自己的节拍过完平淡踏实的一年。' },
  { test: (i) => i.props.juan >= 75, text: '日程表填得满满当当，连周末午休都忍不住再刷几页材料。' },
];

const MICRO_INCIDENTS: Array<{ minAge: number; maxAge: number; text: string; kind: 'quiet' | 'accident'; effects: Effects }> = [
  { minAge: 6, maxAge: 17, text: '体育课跑步不小心蹭破膝盖，去医务室贴了块创可贴。', kind: 'accident', effects: { health: -2, joy: -1 } },
  { minAge: 18, maxAge: 55, text: '雨天骑电瓶车拐弯打滑摔了一跤，幸好只擦伤手肘，衣服全湿了。', kind: 'accident', effects: { health: -3, joy: -2 } },
  { minAge: 12, maxAge: 65, text: '在旧外套口袋里翻出一张不知什么时候塞进去的五十元纸币，晚饭加了个鸡腿。', kind: 'quiet', effects: { joy: 4, family: 1 } },
  { minAge: 22, maxAge: 60, text: '吃路边夜宵吃坏肚子挂了半天吊瓶，从此发誓少点冰饮。', kind: 'accident', effects: { health: -4, joy: -2 } },
  { minAge: 30, maxAge: 90, text: '老同学顺路来你城市出差，拉着你吃了一顿热气腾腾的火锅。', kind: 'quiet', effects: { joy: 4, network: 3 } },
  { minAge: 60, maxAge: 105, text: '下雨天在台阶边差点踩空，幸好及时扶住栏杆，吓出一身冷汗。', kind: 'accident', effects: { health: -3, joy: -2 } },
];

export function pickYearlyBeat(input: BeatInput, rng: Rng): YearlyBeat {
  const roll = rng();
  if (roll < 0.14) {
    const valid = MICRO_INCIDENTS.filter((m) => input.age >= m.minAge && input.age <= m.maxAge);
    if (valid.length > 0) {
      const pick = valid[Math.floor(rng() * valid.length)];
      return { text: pick.text, kind: pick.kind, effects: pick.effects };
    }
  }
  if (roll < 0.38) {
    const cond = CONDITIONAL_BEATS.filter((c) => c.test(input));
    if (cond.length > 0) {
      const pick = cond[Math.floor(rng() * cond.length)];
      return { text: pick.text, kind: 'quiet' };
    }
  }
  const pool = POOL[input.stage];
  const text = pool[Math.floor(rng() * pool.length)];
  return { text, kind: 'quiet' };
}
