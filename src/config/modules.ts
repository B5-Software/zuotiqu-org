export type ModuleStatus = 'live' | 'soon';

export interface SiteModule {
  id:
    | 'wiki'
    | 'chaogang'
    | 'restart'
    | 'run'
    | 'run3d'
    | 'gaokao'
    | 'zhiyaoxuebusi'
    | 'card'
    | 'wrongbook'
    | 'omr';
  code: string;
  title: string;
  href: string;
  badge: string;
  summary: string;
  status: ModuleStatus;
  external?: boolean;
}

export const modules: SiteModule[] = [
  {
    id: 'wiki',
    code: '卷一',
    title: '黑话 Wiki',
    href: '/wiki',
    badge: '词典 · 30 词条',
    summary: '收录做题区与校园内卷黑话，支持别名模糊检索、出处考证与词条投稿。',
    status: 'live',
  },
  {
    id: 'chaogang',
    code: '卷二',
    title: '超纲解法生成器',
    href: '/chaogang',
    badge: '数学 · 15 题型',
    summary: '把小学奥数和初中填空题放进拉格朗日、黎曼几何与泛函框架里求解，答案由 mathjs 实算校验。',
    status: 'live',
  },
  {
    id: 'restart',
    code: '卷三',
    title: '做题区版人生重开',
    href: '/restart',
    badge: '模拟 · 120+ 事件',
    summary: '40 个天赋与六维开局，经历 0–105 岁随机寿限、恋爱结婚、突发意外与遗产继承，附逐年年表与 28 项成就。',
    status: 'live',
  },
  {
    id: 'run',
    code: '卷四',
    title: '做题区快跑',
    href: '/run',
    badge: '经典 2D · Canvas',
    summary: '在草稿纸跑道上飞驰，躲避作业堆、早八闹钟、家长群 @ 与月考排名榜，收集满分卷与洛必达无敌。',
    status: 'live',
  },
  {
    id: 'run3d',
    code: '卷四·3D',
    title: '做题区快跑 3D',
    href: '/run3d',
    badge: '3D · 六城 WebGL',
    summary: '纯架空六城第三人称 3D 跑酷（城市以字母代称：B市 / S市 / Z市 / H市 / X市 / W市）：答案门、标签负重、KPI 压机、铃声冻结与千年阶梯；分数线、估值线、KPI、倒计时、落榜、统一规格追在身后，后视镜里看得见它。',
    status: 'live',
  },
  {
    id: 'gaokao',
    code: '卷五',
    title: '全国志愿资料库',
    href: '/gaokao',
    badge: '3,240校 · 31省',
    summary: '收录 3,240 所全国高校名录与 31 省官方招考入口，接入陕西 2026 真实一分一段与高校录取实录，纯本地演算。',
    status: 'live',
  },
  {
    id: 'zhiyaoxuebusi',
    code: '卷六',
    title: '只要学不死，就往死里学',
    href: 'https://只要学不死.做题区.org/',
    badge: '外部 · 校园模拟',
    summary: '从高三到大学与社会，完整体验学习压力、时间分配与人生选择的互动校园模拟游戏。',
    status: 'live',
    external: true,
  },
  {
    id: 'card',
    code: '卷七',
    title: '准考证 & 成绩单生成器',
    href: '/card',
    badge: '整活 · PNG 导出',
    summary: '自由定制做题区综合考场准考证或期末成绩单，调出六维指标与红笔评语，一键生成高清 PNG 分享图。',
    status: 'live',
  },
  {
    id: 'wrongbook',
    code: '卷八',
    title: '荒诞错题本',
    href: '/wrongbook',
    badge: '诊断 · 18 错题',
    summary: '专门记录刷题执念、早八内耗与唯分数陷阱的错因剖析与题外正解，支持自录错题并导出 Markdown。',
    status: 'live',
  },
  {
    id: 'omr',
    code: '卷九',
    title: '2B 答题卡速涂挑战赛',
    href: '/omr',
    badge: '手速 · 机读挑战',
    summary: '模拟交卷前最后 30 秒的极速 2B 填涂，支持键鼠与触屏涂卡，考后打印光学阅卷机回执单。',
    status: 'live',
  },
];
