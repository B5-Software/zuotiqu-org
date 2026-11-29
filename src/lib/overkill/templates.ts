import {
  addDependencies,
  create,
  divideDependencies,
  evaluateDependencies,
  multiplyDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  sqrtDependencies,
  subtractDependencies,
  unaryMinusDependencies,
} from 'mathjs';

const math = create({
  addDependencies,
  divideDependencies,
  evaluateDependencies,
  multiplyDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  sqrtDependencies,
  subtractDependencies,
  unaryMinusDependencies,
});

const evaluate = (expr: string) => math.evaluate(expr);

export type Rng = () => number;
export type Tier = 1 | 2 | 3 | 4 | 5;
export type Values = Record<string, number>;

export interface Solution {
  title: string;
  tier: Tier;
  steps: string[];
}

export interface Built {
  statement: string;
  answer: string;
  solutions: Solution[];
}

export interface Field {
  key: string;
  label: string;
  min: number;
  max: number;
  integer: boolean;
  default: number;
}

export interface OverkillTemplate {
  id: string;
  title: string;
  grade: '小学' | '初中' | '高中';
  fields: Field[];
  random: (rng: Rng) => Values;
  solve: (values: Values) => Built;
}

const int = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
const sgn = (n: number): string => (n < 0 ? `-${-n}` : `+${n}`);
const fmt = (v: number): string => String(Math.round(v * 100) / 100);
const eq = (v: number): string => (Number.isInteger(v) ? String(v) : String.raw`\approx ${fmt(v)}`);
const val = (v: number): string => (Number.isInteger(v) ? String(v) : fmt(v));

function factorize(n: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let m = n;
  for (let p = 2; p * p <= m; p++) {
    let k = 0;
    while (m % p === 0) {
      m /= p;
      k++;
    }
    if (k > 0) out.push([p, k]);
  }
  if (m > 1) out.push([m, 1]);
  return out;
}

function factorText(f: Array<[number, number]>): string {
  if (f.length === 0) return '1';
  return f.map(([p, k]) => (k === 1 ? `${p}` : String.raw`${p}^{${k}}`)).join(String.raw`\times `);
}

function euclid(a: number, b: number): { steps: string[]; g: number } {
  const steps: string[] = [];
  let x = Math.max(a, b);
  let y = Math.min(a, b);
  while (y !== 0) {
    const q = Math.floor(x / y);
    const r = x % y;
    steps.push(String.raw`$${x}=${y}\times${q}+${r}$`);
    x = y;
    y = r;
  }
  steps.push(String.raw`余数为 $0$ 时，除数即为最大公约数 $${x}$。`);
  return { steps, g: x };
}

const linear: OverkillTemplate = {
  id: 'linear',
  title: '一元一次方程',
  grade: '初中',
  fields: [
    { key: 'a', label: 'x 的系数 a', min: -100, max: 100, integer: true, default: 2 },
    { key: 'b', label: '常数项 b', min: -1000, max: 1000, integer: true, default: 3 },
    { key: 'c', label: '等号右边 c', min: -1000, max: 1000, integer: true, default: 11 },
  ],
  random(rng) {
    const a = int(rng, 2, 9) * (rng() < 0.3 ? -1 : 1);
    const x = int(rng, -9, 9);
    const b = int(rng, 1, 20) * (rng() < 0.5 ? -1 : 1);
    return { a, b, c: a * x + b };
  },
  solve({ a, b, c }) {
    if (a === 0) throw new Error('x 的系数 a 不能为 0');
    const value = Number(evaluate(`(${c} - (${b})) / (${a})`));
    const v = val(value);
    const g = String.raw`${a}x${sgn(b)}-${c}`;
    return {
      statement: String.raw`解方程 $${a}x${sgn(b)}=${c}$`,
      answer: String.raw`$x=${v}$`,
      solutions: [
        {
          title: '拉格朗日乘数法',
          tier: 4,
          steps: [
            String.raw`把方程看作约束优化问题，目标函数取 $f(x)=0$。`,
            String.raw`约束条件为 $g(x)=${g}=0$。`,
            String.raw`构造拉格朗日函数 $\mathcal{L}(x,\lambda)=f(x)-\lambda g(x)$。`,
            String.raw`令 $\partial\mathcal{L}/\partial x=0$，得 $\lambda=0$。这一步对结果没有任何贡献。`,
            String.raw`回代约束，解得 $x=${v}$。`,
          ],
        },
        {
          title: '不动点定理',
          tier: 3,
          steps: [
            String.raw`令 $\varphi(x)=x-\frac{${g}}{${a}}$，于是方程等价于 $x=\varphi(x)$。`,
            String.raw`化简得 $\varphi(x)\equiv\frac{${c}${sgn(-b)}}{${a}}$，这是一个常值映射。`,
            String.raw`常值映射的压缩常数为 $0$，由 Banach 不动点定理，不动点唯一，即 $x^*=${v}$。`,
          ],
        },
        {
          title: '牛顿迭代法',
          tier: 2,
          steps: [
            String.raw`令 $f(x)=${g}$，则 $f'(x)=${a}$。`,
            String.raw`取初值 $x_0=0$，迭代 $x_{n+1}=x_n-\frac{f(x_n)}{f'(x_n)}$。`,
            String.raw`$f(0)=${b - c}$，故 $x_1=0-\frac{${b - c}}{${a}}=${v}$。`,
            String.raw`线性函数的牛顿迭代一步就收敛，第二步可以省略。`,
          ],
        },
      ],
    };
  },
};

const addition: OverkillTemplate = {
  id: 'addition',
  title: '一加一（加法）',
  grade: '小学',
  fields: [
    { key: 'a', label: '第一个加数 a', min: 0, max: 999, integer: true, default: 3 },
    { key: 'b', label: '第二个加数 b', min: 0, max: 999, integer: true, default: 5 },
  ],
  random(rng) {
    return { a: int(rng, 1, 9), b: int(rng, 1, 9) };
  },
  solve({ a, b }) {
    const s = a + b;
    const m = s < 100 ? 100 : 1000;
    return {
      statement: String.raw`计算 $${a}+${b}$`,
      answer: String.raw`$${s}$`,
      solutions: [
        {
          title: '皮亚诺公理',
          tier: 5,
          steps: [
            String.raw`令 $0$ 为自然数，后继函数 $S$ 满足皮亚诺公理。`,
            String.raw`记 $${a}=S^{${a}}(0)$，$${b}=S^{${b}}(0)$。`,
            String.raw`由递归定义 $m+S(n)=S(m+n)$ 与 $m+0=m$，逐步展开得 $${a}+${b}=S^{${s}}(0)$。`,
            String.raw`$S^{${s}}(0)$ 即为 $${s}$。`,
          ],
        },
        {
          title: '集合的基数',
          tier: 2,
          steps: [
            String.raw`构造两个不相交的有限集合 $A$、$B$，满足 $|A|=${a}$，$|B|=${b}$。`,
            String.raw`不相交时，并集的基数满足 $|A\cup B|=|A|+|B|$。`,
            String.raw`因此 $|A\cup B|=${s}$。`,
          ],
        },
        {
          title: `模 ${m} 的加法群`,
          tier: 3,
          steps: [
            String.raw`在群 $\mathbb{Z}/${m}\mathbb{Z}$ 中计算。`,
            String.raw`运算封闭，且 $${a}+${b}=${s}<${m}$，因此无需取模。`,
            String.raw`结果为 $${s}$。`,
          ],
        },
      ],
    };
  },
};

const shortestPath: OverkillTemplate = {
  id: 'shortest-path',
  title: '两点间最短距离',
  grade: '初中',
  fields: [
    { key: 'x1', label: 'P₁ 的横坐标', min: -1000, max: 1000, integer: true, default: 0 },
    { key: 'y1', label: 'P₁ 的纵坐标', min: -1000, max: 1000, integer: true, default: 0 },
    { key: 'x2', label: 'P₂ 的横坐标', min: -1000, max: 1000, integer: true, default: 3 },
    { key: 'y2', label: 'P₂ 的纵坐标', min: -1000, max: 1000, integer: true, default: 4 },
  ],
  random(rng) {
    const x1 = int(rng, -9, 9);
    const y1 = int(rng, -9, 9);
    let x2 = int(rng, -9, 9);
    let y2 = int(rng, -9, 9);
    while (x1 === x2 && y1 === y2) {
      x2 = int(rng, -9, 9);
      y2 = int(rng, -9, 9);
    }
    return { x1, y1, x2, y2 };
  },
  solve({ x1, y1, x2, y2 }) {
    if (x1 === x2 && y1 === y2) throw new Error('两点不能重合');
    const dx = x2 - x1;
    const dy = y2 - y1;
    const value = Number(evaluate(`sqrt((${dx})^2 + (${dy})^2)`));
    const ans = eq(value);
    return {
      statement: String.raw`平面上两点 $P_1(${x1},${y1})$、$P_2(${x2},${y2})$，求两点间的最短距离。`,
      answer: String.raw`$${ans}$`,
      solutions: [
        {
          title: '变分法',
          tier: 4,
          steps: [
            String.raw`设连接两点的曲线为 $y(x)$，弧长泛函为 $J[y]=\int\sqrt{1+y'^2}\,dx$。`,
            String.raw`对 $J$ 取变分，得欧拉–拉格朗日方程 $\frac{d}{dx}\frac{y'}{\sqrt{1+y'^2}}=0$。`,
            String.raw`由此 $y''=0$，最优曲线是直线。`,
            String.raw`代入两端点计算，得最短距离 $${ans}$。`,
          ],
        },
        {
          title: '黎曼几何',
          tier: 5,
          steps: [
            String.raw`在度量 $ds^2=dx^2+dy^2$ 下求两点间的测地线长度。`,
            String.raw`测地线方程为 $\ddot{\gamma}^k+\Gamma^k_{ij}\dot{\gamma}^i\dot{\gamma}^j=0$，平直空间的克氏符号 $\Gamma^k_{ij}$ 全部为零。`,
            String.raw`因此测地线就是直线，积分弧长 $\int ds$ 得 $${ans}$。`,
          ],
        },
        {
          title: '勾股定理',
          tier: 1,
          steps: [
            String.raw`以横向距离 $${Math.abs(dx)}$、纵向距离 $${Math.abs(dy)}$ 作为直角边。`,
            String.raw`由勾股定理，斜边即为所求距离，得 $${ans}$。`,
          ],
        },
      ],
    };
  },
};

const arithmeticSum: OverkillTemplate = {
  id: 'arithmetic-sum',
  title: '1 加到 n',
  grade: '初中',
  fields: [{ key: 'n', label: '上限 n', min: 1, max: 100000, integer: true, default: 100 }],
  random(rng) {
    return { n: int(rng, 5, 100) };
  },
  solve({ n }) {
    const value = Number(evaluate(`${n} * (${n} + 1) / 2`));
    return {
      statement: String.raw`计算 $1+2+3+\cdots+${n}$`,
      answer: String.raw`$${value}$`,
      solutions: [
        {
          title: '拉格朗日插值',
          tier: 4,
          steps: [
            String.raw`设部分和 $S_n=1+2+\cdots+n$ 是关于 $n$ 的多项式，已知其次数不超过 $2$。`,
            String.raw`取 $n=0,1,2$ 三个点，$S_0=0$，$S_1=1$，$S_2=3$。`,
            String.raw`构造二次拉格朗日插值多项式，化简得 $S_n=\frac{n^2+n}{2}$。`,
            String.raw`代入 $n=${n}$，得 $S_{${n}}=${value}$。`,
          ],
        },
        {
          title: '离散积分',
          tier: 3,
          steps: [
            String.raw`把求和视为离散积分：$\sum_{k=1}^{n}k\approx\int_0^n x\,dx=\frac{n^2}{2}$。`,
            String.raw`欧拉–麦克劳林公式给出修正项 $\frac{n}{2}$，两项相加得 $\frac{n^2+n}{2}$。`,
            String.raw`代入 $n=${n}$，结果为 $${value}$。`,
          ],
        },
        {
          title: '高斯配对',
          tier: 1,
          steps: [
            String.raw`把 $1$ 与 $${n}$ 配对，$2$ 与 $${n - 1}$ 配对，依此类推。`,
            String.raw`每对之和为 $${n + 1}$。奇数个时取中间项作修正，结果为 $${value}$。`,
          ],
        },
      ],
    };
  },
};

const triangleAngles: OverkillTemplate = {
  id: 'triangle-angles',
  title: '三角形内角和',
  grade: '小学',
  fields: [
    { key: 'a', label: '第一个内角 A（度）', min: 1, max: 178, integer: true, default: 60 },
    { key: 'b', label: '第二个内角 B（度）', min: 1, max: 178, integer: true, default: 70 },
  ],
  random(rng) {
    return { a: int(rng, 20, 80), b: int(rng, 20, 80) };
  },
  solve({ a, b }) {
    if (a + b >= 180) throw new Error('两个内角之和必须小于 180°');
    const value = 180 - a - b;
    return {
      statement: String.raw`三角形的两个内角分别为 $${a}^\circ$ 和 $${b}^\circ$，求第三个内角。`,
      answer: String.raw`$${value}^\circ$`,
      solutions: [
        {
          title: '高斯–博内公式',
          tier: 5,
          steps: [
            String.raw`平面三角形的高斯曲率处处为零，$\iint K\,dA=0$。`,
            String.raw`由高斯–博内公式，三个外角之和为 $2\pi$，因此内角和为 $\pi$。`,
            String.raw`故第三角为 $180^\circ-${a}^\circ-${b}^\circ=${value}^\circ$。`,
          ],
        },
        {
          title: '球面几何修正',
          tier: 2,
          steps: [
            String.raw`若把三角形画在球面上，内角和会大于 $180^\circ$。`,
            String.raw`但本题画在草稿纸上，所以内角和仍是 $180^\circ$。`,
            String.raw`第三角为 $${value}^\circ$。`,
          ],
        },
        {
          title: '线性代数',
          tier: 3,
          steps: [
            String.raw`设三个内角为未知向量 $(\alpha,\beta,\gamma)$，约束写成 $\begin{pmatrix}1&1&1\end{pmatrix}\begin{pmatrix}\alpha\\\beta\\\gamma\end{pmatrix}=180$。`,
            String.raw`代入 $\alpha=${a}$，$\beta=${b}$，解得 $\gamma=${value}$。`,
          ],
        },
      ],
    };
  },
};

const circleArea: OverkillTemplate = {
  id: 'circle-area',
  title: '圆的面积',
  grade: '初中',
  fields: [{ key: 'r', label: '半径 r', min: 0.1, max: 10000, integer: false, default: 3 }],
  random(rng) {
    return { r: int(rng, 1, 9) };
  },
  solve({ r }) {
    const value = Number(evaluate(`pi * ${r}^2`));
    const ans = eq(value);
    return {
      statement: String.raw`半径为 $${r}$ 的圆，求面积（结果保留两位小数）。`,
      answer: String.raw`$${ans}$`,
      solutions: [
        {
          title: '莱布尼茨积分',
          tier: 4,
          steps: [
            String.raw`圆面积 $A=\int_0^{${r}}2\pi t\,dt$，其中 $2\pi t$ 是半径为 $t$ 的圆周长。`,
            String.raw`计算得 $A=\pi\cdot ${r}^2$，即 $${ans}$。`,
          ],
        },
        {
          title: '格林公式',
          tier: 4,
          steps: [
            String.raw`由格林公式 $\oint x\,dy=\iint dx\,dy$，取圆周 $x=${r}\cos\theta$，$y=${r}\sin\theta$。`,
            String.raw`$\oint x\,dy=\int_0^{2\pi}${r}^2\cos^2\theta\,d\theta=\pi ${r}^2$，即 $${ans}$。`,
          ],
        },
        {
          title: '蒙特卡洛积分',
          tier: 3,
          steps: [
            String.raw`在边长为 $${fmt(2 * r)}$ 的正方形内均匀撒点，统计落在圆内的比例 $p$。`,
            String.raw`面积估计为 $(${fmt(2 * r)})^2 p$。`,
            String.raw`撒点数趋于无穷时，估计值收敛到 $${ans}$。`,
          ],
        },
      ],
    };
  },
};

const chickenRabbit: OverkillTemplate = {
  id: 'chicken-rabbit',
  title: '鸡兔同笼',
  grade: '小学',
  fields: [
    { key: 'heads', label: '总头数', min: 1, max: 100000, integer: true, default: 36 },
    { key: 'legs', label: '总腿数', min: 0, max: 400000, integer: true, default: 104 },
  ],
  random(rng) {
    const chicken = int(rng, 1, 20);
    const rabbit = int(rng, 1, 20);
    return { heads: chicken + rabbit, legs: 2 * chicken + 4 * rabbit };
  },
  solve({ heads, legs }) {
    const diff = legs - 2 * heads;
    if (diff < 0 || diff % 2 !== 0) throw new Error('腿数应为偶数，且不少于头数的两倍');
    const rabbit = diff / 2;
    const chicken = heads - rabbit;
    if (chicken < 0) throw new Error('腿数太多：每只动物最多 4 条腿');
    return {
      statement: String.raw`鸡兔同笼，共 $${heads}$ 个头、$${legs}$ 条腿，问兔有几只？`,
      answer: String.raw`兔 $${rabbit}$ 只，鸡 $${chicken}$ 只`,
      solutions: [
        {
          title: '线性规划单纯形法',
          tier: 4,
          steps: [
            String.raw`决策变量为鸡数 $c$ 与兔数 $r$，约束为 $c+r=${heads}$，$2c+4r=${legs}$。`,
            String.raw`可行域退化为一个点，单纯形法在第一次迭代时就到达该顶点。`,
            String.raw`解得 $r=${rabbit}$，$c=${chicken}$。`,
          ],
        },
        {
          title: '矩阵求逆',
          tier: 3,
          steps: [
            String.raw`写成矩阵形式 $\begin{pmatrix}1&1\\2&4\end{pmatrix}\begin{pmatrix}c\\r\end{pmatrix}=\begin{pmatrix}${heads}\\${legs}\end{pmatrix}$。`,
            String.raw`系数矩阵的行列式为 $2\neq 0$，可逆，左乘逆矩阵。`,
            String.raw`得 $r=${rabbit}$。`,
          ],
        },
        {
          title: '拉格朗日乘数法',
          tier: 5,
          steps: [
            String.raw`令目标函数 $f(c,r)=r$，约束为 $g(c,r)=c+r-${heads}=0$ 与 $k(c,r)=2c+4r-${legs}=0$。`,
            String.raw`两个约束确定唯一的可行点，乘子只是把它算出来两次。`,
            String.raw`最终 $r=${rabbit}$。`,
          ],
        },
      ],
    };
  },
};

const percent: OverkillTemplate = {
  id: 'percent',
  title: '求百分之几',
  grade: '小学',
  fields: [
    { key: 'total', label: '总数', min: 0, max: 1000000, integer: false, default: 200 },
    { key: 'p', label: '百分比 p（%）', min: 0, max: 100, integer: false, default: 30 },
  ],
  random(rng) {
    return {
      total: int(rng, 2, 50) * 10,
      p: [5, 10, 20, 25, 30, 40, 50, 60, 75][int(rng, 0, 8)],
    };
  },
  solve({ total, p }) {
    const value = (total * p) / 100;
    const ans = fmt(value);
    return {
      statement: String.raw`$${total}$ 的 ${val(p)}% 是多少？`,
      answer: String.raw`$${ans}$`,
      solutions: [
        {
          title: '勒贝格积分',
          tier: 4,
          steps: [
            String.raw`取计数测度 $\mu$，令 $\Omega$ 为含有 $${total}$ 个单位的集合，$\mu(\Omega)=${total}$。`,
            String.raw`子集 $A\subseteq\Omega$ 占比为 ${val(p)}%，由勒贝格积分 $\mu(A)=\int_A d\mu$，得 $\mu(A)=${ans}$。`,
          ],
        },
        {
          title: '概率论',
          tier: 3,
          steps: [
            String.raw`令每个单位独立地以概率 $${val(p)}\%$ 被选中，记随机变量为 $X$。`,
            String.raw`其期望为 $\mathbb{E}[X]=${total}\times${val(p)}\%=${ans}$。`,
          ],
        },
        {
          title: '分数约分',
          tier: 1,
          steps: [
            String.raw`把 ${val(p)}% 写成 $\frac{${val(p)}}{100}$，约分后再乘以 $${total}$。`,
            String.raw`结果为 $${ans}$。`,
          ],
        },
      ],
    };
  },
};

const gcdTemplate: OverkillTemplate = {
  id: 'gcd',
  title: '最大公约数',
  grade: '初中',
  fields: [
    { key: 'a', label: '第一个数 a', min: 1, max: 1000000, integer: true, default: 36 },
    { key: 'b', label: '第二个数 b', min: 1, max: 1000000, integer: true, default: 24 },
  ],
  random(rng) {
    const a = int(rng, 6, 120);
    let b = int(rng, 6, 120);
    while (b === a) b = int(rng, 6, 120);
    return { a, b };
  },
  solve({ a, b }) {
    const { steps: euclidSteps, g } = euclid(a, b);
    const fa = factorize(a);
    const fb = factorize(b);
    const common = fa
      .map(([p, k]) => {
        const kb = fb.find(([q]) => q === p)?.[1] ?? 0;
        return [p, Math.min(k, kb)] as [number, number];
      })
      .filter(([, k]) => k > 0);
    return {
      statement: String.raw`求 $${a}$ 与 $${b}$ 的最大公约数。`,
      answer: String.raw`$${g}$`,
      solutions: [
        {
          title: '理想论',
          tier: 5,
          steps: [
            String.raw`在整数环 $\mathbb{Z}$ 中，考虑由 $${a}$ 与 $${b}$ 生成的理想 $I=(${a},${b})$。`,
            String.raw`$\mathbb{Z}$ 是主理想整环，故 $I=(d)$，由 Bézout 恒等式可知 $d=\gcd(${a},${b})$。`,
            String.raw`因此 $I=(${g})$，生成元即为最大公约数 $${g}$。`,
          ],
        },
        {
          title: '欧几里得算法',
          tier: 2,
          steps: euclidSteps,
        },
        {
          title: '素因数分解',
          tier: 3,
          steps: [
            String.raw`$${a}=${factorText(fa)}$，$${b}=${factorText(fb)}$。`,
            String.raw`取公共素因子的最小幂次，得 $${factorText(common)}$。`,
            String.raw`结果为 $${g}$。`,
          ],
        },
      ],
    };
  },
};

const pythagoras: OverkillTemplate = {
  id: 'pythagoras',
  title: '勾股定理',
  grade: '初中',
  fields: [
    { key: 'a', label: '直角边 a', min: 0.001, max: 100000, integer: false, default: 3 },
    { key: 'b', label: '直角边 b', min: 0.001, max: 100000, integer: false, default: 4 },
  ],
  random(rng) {
    return { a: int(rng, 3, 30), b: int(rng, 3, 30) };
  },
  solve({ a, b }) {
    const value = Number(evaluate(`sqrt((${a})^2 + (${b})^2)`));
    const ans = eq(value);
    const sq = fmt(a * a + b * b);
    return {
      statement: String.raw`直角三角形的两条直角边分别为 $${val(a)}$ 和 $${val(b)}$，求斜边长（保留两位小数）。`,
      answer: String.raw`$${ans}$`,
      solutions: [
        {
          title: '复数的模',
          tier: 3,
          steps: [
            String.raw`令复数 $z=${val(a)}+${val(b)}i$，其模为 $|z|=\sqrt{${val(a)}^2+${val(b)}^2}$。`,
            String.raw`复数的模即欧氏距离，结果为 $${ans}$。`,
          ],
        },
        {
          title: '欧几里得范数',
          tier: 4,
          steps: [
            String.raw`在 $\mathbb{R}^2$ 上赋予欧几里得范数 $\|\cdot\|_2$，取向量 $v=(${val(a)},${val(b)})$。`,
            String.raw`范数满足三角不等式与齐次性，斜边长即为 $\|v\|_2=${ans}$。`,
          ],
        },
        {
          title: '内积',
          tier: 1,
          steps: [
            String.raw`$\langle v,v\rangle=${val(a)}^2+${val(b)}^2=${sq}$。`,
            String.raw`开平方即得 $${ans}$。`,
          ],
        },
      ],
    };
  },
};

const averageTemplate: OverkillTemplate = {
  id: 'average',
  title: '两数平均数',
  grade: '小学',
  fields: [
    { key: 'a', label: '第一个数 a', min: -10000, max: 10000, integer: false, default: 80 },
    { key: 'b', label: '第二个数 b', min: -10000, max: 10000, integer: false, default: 100 },
  ],
  random(rng) {
    return { a: int(rng, 10, 95), b: int(rng, 10, 95) };
  },
  solve({ a, b }) {
    const value = Number(evaluate(`((${a}) + (${b})) / 2`));
    const ans = eq(value);
    return {
      statement: String.raw`求 $${val(a)}$ 与 $${val(b)}$ 的算术平均数。`,
      answer: String.raw`$${ans}$`,
      solutions: [
        {
          title: 'L2 最小二乘极值',
          tier: 4,
          steps: [
            String.raw`定义经验风险泛函 $L(m)=(m-${val(a)})^2+(m-${val(b)})^2$。`,
            String.raw`对 $m$ 求导并令一阶变分为零：$\frac{dL}{dm}=2(m-${val(a)})+2(m-${val(b)})=0$。`,
            String.raw`因 $L''(m)=4>0$，全局唯一极小值点即为 $m=${ans}$。`,
          ],
        },
        {
          title: '离散型均匀分布期望',
          tier: 3,
          steps: [
            String.raw`构造有限样本空间 $\Omega=\{\omega_1,\omega_2\}$ 与均匀测度 $\mathbb{P}(\omega_i)=\frac{1}{2}$。`,
            String.raw`定义随机变量 $X(\omega_1)=${val(a)},\;X(\omega_2)=${val(b)}$。`,
            String.raw`数学期望 $\mathbb{E}[X]=\int_{\Omega} X\,d\mathbb{P}=\frac{${val(a)}+${val(b)}}{2}=${ans}$。`,
          ],
        },
        {
          title: '离散傅里叶直流分量',
          tier: 5,
          steps: [
            String.raw`将序列 $x[0]=${val(a)},\;x[1]=${val(b)}$ 视为长度 $N=2$ 的周期信号。`,
            String.raw`计算零频离散傅里叶系数 $X[0]=\sum_{n=0}^{1} x[n]e^{-i 2\pi \cdot 0 \cdot n/2}$。`,
            String.raw`按 Parseval 归一化还原直流偏置 $\frac{1}{N}X[0]=${ans}$。`,
          ],
        },
      ],
    };
  },
};

const rectArea: OverkillTemplate = {
  id: 'rect-area',
  title: '长方形面积',
  grade: '小学',
  fields: [
    { key: 'w', label: '长 w', min: 0.01, max: 10000, integer: false, default: 6 },
    { key: 'h', label: '宽 h', min: 0.01, max: 10000, integer: false, default: 4 },
  ],
  random(rng) {
    return { w: int(rng, 2, 30), h: int(rng, 2, 20) };
  },
  solve({ w, h }) {
    const value = Number(evaluate(`(${w}) * (${h})`));
    const ans = eq(value);
    return {
      statement: String.raw`一个长方形的长为 $${val(w)}$、宽为 $${val(h)}$，求它的面积。`,
      answer: String.raw`$${ans}$`,
      solutions: [
        {
          title: '二重勒贝格积分',
          tier: 4,
          steps: [
            String.raw`将长方形视作可测集 $D=[0,${val(w)}]\times[0,${val(h)}]\subset\mathbb{R}^2$。`,
            String.raw`由富比尼（Fubini）定理，测度 $m(D)=\iint_D 1\,d\mu=\int_0^{${val(h)}}\left(\int_0^{${val(w)}}1\,dx\right)dy$。`,
            String.raw`逐次积分得面积为 $${ans}$。`,
          ],
        },
        {
          title: '格林公式边界环路积分',
          tier: 5,
          steps: [
            String.raw`取逆时针定向边界 $\partial D$ 与向量场 $F(x,y)=(0,x)$，其旋度恒为 $1$。`,
            String.raw`由格林公式，面积 $S=\oint_{\partial D} x\,dy=\int_0^{${val(h)}} ${val(w)}\,dy$。`,
            String.raw`沿四条边求和后，仅有右侧竖边贡献非零通量，结果为 $${ans}$。`,
          ],
        },
        {
          title: '线性变换雅可比行列式',
          tier: 3,
          steps: [
            String.raw`单位正方形 $[0,1]^2$ 经线性映射 $T=\begin{pmatrix}${val(w)} & 0\\ 0 & ${val(h)}\end{pmatrix}$ 变为目标矩形。`,
            String.raw`面积缩放因子等于雅可比行列式绝对值 $|\det(T)|=|${val(w)}\cdot ${val(h)}-0|$。`,
            String.raw`从而所求面积为 $${ans}$。`,
          ],
        },
      ],
    };
  },
};

const distanceTime: OverkillTemplate = {
  id: 'distance-time',
  title: '匀速运动求路程',
  grade: '小学',
  fields: [
    { key: 'v', label: '速度 v', min: 0.1, max: 1000, integer: false, default: 12 },
    { key: 't', label: '时间 t', min: 0.1, max: 1000, integer: false, default: 3 },
  ],
  random(rng) {
    return { v: int(rng, 3, 25), t: int(rng, 2, 12) };
  },
  solve({ v, t }) {
    const value = Number(evaluate(`(${v}) * (${t})`));
    const ans = eq(value);
    return {
      statement: String.raw`一辆车以 $${val(v)}\,\mathrm{m/s}$ 的恒定速度行驶了 $${val(t)}\,\mathrm{s}$，求行驶路程（单位：$\mathrm{m}$）。`,
      answer: String.raw`$${ans}\,\mathrm{m}$`,
      solutions: [
        {
          title: '欧拉-拉格朗日作用量极值',
          tier: 5,
          steps: [
            String.raw`自由质点拉格朗日量 $\mathcal{L}=\frac{1}{2}m\dot{x}^2$，作用量 $S[x]=\int_0^{${val(t)}} \mathcal{L}\,d\tau$。`,
            String.raw`代入欧拉-拉格朗日方程 $\frac{d}{d\tau}\frac{\partial \mathcal{L}}{\partial \dot{x}}-\frac{\partial \mathcal{L}}{\partial x}=0$，得 $\ddot{x}=0$。`,
            String.raw`结合初值 $x(0)=0,\;\dot{x}(0)=${val(v)}$，解得 $x(${val(t)})=${ans}\,\mathrm{m}$。`,
          ],
        },
        {
          title: '常微分方程初值问题',
          tier: 3,
          steps: [
            String.raw`建立一阶线性 ODE：$\frac{ds}{d\tau}=${val(v)}$，初值 $s(0)=0$。`,
            String.raw`利用 Picard-Lindelöf 定理保证解唯一，直接积分得 $s(${val(t)})=\int_0^{${val(t)}} ${val(v)}\,d\tau$。`,
            String.raw`算得最终位移为 $${ans}\,\mathrm{m}$。`,
          ],
        },
        {
          title: '一维伽利略群平移不变性',
          tier: 4,
          steps: [
            String.raw`在等速惯性系中，时间平移算子 $U(\tau)=\exp(\tau \cdot ${val(v)}\partial_x)$ 作用在初始坐标 $0$ 上。`,
            String.raw`展开泰勒级数并截断至一阶精确项，得到末位置 $${ans}\,\mathrm{m}$。`,
          ],
        },
      ],
    };
  },
};

const slopeTemplate: OverkillTemplate = {
  id: 'slope',
  title: '两点连线斜率',
  grade: '初中',
  fields: [
    { key: 'x1', label: 'x1', min: -500, max: 500, integer: true, default: 1 },
    { key: 'y1', label: 'y1', min: -500, max: 500, integer: true, default: 2 },
    { key: 'x2', label: 'x2', min: -500, max: 500, integer: true, default: 5 },
    { key: 'y2', label: 'y2', min: -500, max: 500, integer: true, default: 10 },
  ],
  random(rng) {
    const x1 = int(rng, -10, 10);
    const x2 = x1 + int(rng, 1, 10);
    return { x1, y1: int(rng, -15, 15), x2, y2: int(rng, -15, 15) };
  },
  solve({ x1, y1, x2, y2 }) {
    if (x1 === x2) throw new Error('x1 与 x2 不能相等（否则直线垂直，斜率不存在）');
    const value = Number(evaluate(`((${y2}) - (${y1})) / ((${x2}) - (${x1}))`));
    const ans = eq(value);
    const dx = x2 - x1;
    const dy = y2 - y1;
    return {
      statement: String.raw`求平面上两点 $(${x1},${y1})$ 与 $(${x2},${y2})$ 连线的斜率。`,
      answer: String.raw`$${ans}$`,
      solutions: [
        {
          title: '弗雷歇导数线性算子',
          tier: 4,
          steps: [
            String.raw`构造过两点的仿射映射 $f:\mathbb{R}\to\mathbb{R}$，满足 $f(${x1})=${y1},\;f(${x2})=${y2}$。`,
            String.raw`其 Fréchet 导数 $Df(x_0)$ 为满足 $\lim_{h\to 0}\frac{|f(x_0+h)-f(x_0)-Df(x_0)h|}{|h|}=0$ 的有界线性算子。`,
            String.raw`取 $h=${dx}$ 即得算子矩阵元 $k=\frac{${dy}}{${dx}}=${ans}$。`,
          ],
        },
        {
          title: '复平面辐角正切',
          tier: 3,
          steps: [
            String.raw`将两点偏移量映射为复数 $z=(${x2}-(${x1}))+(${y2}-(${y1}))i=${dx}${sgn(dy)}i$。`,
            String.raw`斜率即辐角正切 $\tan(\arg z)=\frac{\operatorname{Im}(z)}{\operatorname{Re}(z)}$。`,
            String.raw`代入实部与虚部，得斜率为 $${ans}$。`,
          ],
        },
        {
          title: '格拉斯曼流形局部坐标',
          tier: 5,
          steps: [
            String.raw`所有过原点的方向向量构成实射影空间 $\mathbb{R}P^1 \cong \mathrm{Gr}(1,2)$。`,
            String.raw`取方向向量 $v=(${dx},${dy})$ 的非齐次仿射坐标卡 $[1:k]$，解得 $k=${ans}$。`,
          ],
        },
      ],
    };
  },
};

const discountTemplate: OverkillTemplate = {
  id: 'discount',
  title: '商品打折现价',
  grade: '小学',
  fields: [
    { key: 'price', label: '原价（元）', min: 1, max: 100000, integer: false, default: 100 },
    { key: 'rate', label: '几折（如 8 表示八折）', min: 0.5, max: 9.9, integer: false, default: 8 },
  ],
  random(rng) {
    return { price: int(rng, 20, 500), rate: int(rng, 1, 9) };
  },
  solve({ price, rate }) {
    const value = Number(evaluate(`(${price}) * (${rate}) / 10`));
    const ans = eq(value);
    const factor = fmt(rate / 10);
    return {
      statement: String.raw`一件原价 $${val(price)}$ 元的练习册按 $${val(rate)}$ 折出售，求折后价格（元）。`,
      answer: String.raw`$${ans}$ 元`,
      solutions: [
        {
          title: '巴拿赫空间压缩映射',
          tier: 4,
          steps: [
            String.raw`在完备度量空间 $(\mathbb{R}, |\cdot|)$ 上定义算子 $T(x)=${factor}x$，其 Lipschitz 常数 $q=${factor}<1$。`,
            String.raw`虽然唯一不动点 $x^*=0$ 代表“打折打到免费”，但单步迭代 $T(${val(price)})$ 仍保持严格压缩。`,
            String.raw`计算单次压缩结果 $T(${val(price)})=${ans}$ 元。`,
          ],
        },
        {
          title: '对数群同态变换',
          tier: 3,
          steps: [
            String.raw`利用群同态 $\ln:(\mathbb{R}^+,\times)\to(\mathbb{R},+)$，把折扣乘法转为对数加法。`,
            String.raw`求 $\exp\big(\ln(${val(price)})+\ln(${factor})\big)$，回到原空间得 $${ans}$ 元。`,
          ],
        },
        {
          title: '一维测度缩放拉回',
          tier: 5,
          steps: [
            String.raw`将价格区间 $[0,${val(price)}]$ 视作带标度的一维流形，施加微分同胚 $\phi(u)=${factor}u$。`,
            String.raw`测度拉回系数为 $|\phi'(u)|=${factor}$，积分区间长度变为 $${ans}$ 元。`,
          ],
        },
      ],
    };
  },
};

export const TEMPLATES: OverkillTemplate[] = [
  linear,
  addition,
  shortestPath,
  arithmeticSum,
  triangleAngles,
  circleArea,
  chickenRabbit,
  percent,
  gcdTemplate,
  pythagoras,
  averageTemplate,
  rectArea,
  distanceTime,
  slopeTemplate,
  discountTemplate,
];
