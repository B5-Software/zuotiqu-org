import { PLAYER, VIEW, type Obstacle, type Pickup, type World } from './world';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface FxState {
  particles: Particle[];
  popups: FloatingPopup[];
  shake: number;
}

export function createFxState(): FxState {
  return { particles: [], popups: [], shake: 0 };
}

export interface Assets {
  head: HTMLImageElement | null;
}

interface Palette {
  paper: string;
  paperCard: string;
  ink: string;
  grid: string;
  margin: string;
  sketch: string;
  red: string;
  blue: string;
  yellow: string;
  green: string;
  brown: string;
  warn: string;
}

function paletteFor(score: number): Palette {
  if (score >= 1200) {
    // 深夜台灯自习室模式
    return {
      paper: '#171b24',
      paperCard: '#222836',
      ink: '#efeae0',
      grid: 'rgba(130, 165, 235, 0.12)',
      margin: 'rgba(240, 93, 99, 0.35)',
      sketch: 'rgba(239, 234, 224, 0.09)',
      red: '#f05d63',
      blue: '#7aa7f7',
      yellow: '#f5c84c',
      green: '#4ade80',
      brown: '#c28538',
      warn: '#3b2b18',
    };
  }
  if (score >= 700) {
    // 黄昏晚自习前夕
    return {
      paper: '#f5ead6',
      paperCard: '#fff9ed',
      ink: '#1d1f27',
      grid: 'rgba(180, 95, 45, 0.12)',
      margin: 'rgba(185, 28, 34, 0.28)',
      sketch: 'rgba(29, 31, 39, 0.075)',
      red: '#b91c22',
      blue: '#1e4b8f',
      yellow: '#f6c445',
      green: '#1e6b45',
      brown: '#8a5a00',
      warn: '#fdecc8',
    };
  }
  // 晨间标准考卷
  return {
    paper: '#f6f2e7',
    paperCard: '#fcfbf7',
    ink: '#181a1f',
    grid: 'rgba(30, 75, 143, 0.12)',
    margin: 'rgba(185, 28, 34, 0.26)',
    sketch: 'rgba(30, 75, 143, 0.08)',
    red: '#b91c22',
    blue: '#1e4b8f',
    yellow: '#f6c445',
    green: '#1e6b45',
    brown: '#8a5a00',
    warn: '#fdf3d7',
  };
}

type Pose = 'run' | 'jump' | 'duck' | 'cheer' | 'fall' | 'buried';

function poseOf(w: World): Pose {
  if (w.status === 'over') return w.deadBy === 'homework' ? 'buried' : 'fall';
  if (w.t < w.cheerUntil) return 'cheer';
  if (!w.player.onGround) return 'jump';
  if (w.player.ducking) return 'duck';
  return 'run';
}

export function drawWorld(ctx: CanvasRenderingContext2D, w: World, assets: Assets, fx?: FxState): void {
  const pal = paletteFor(w.score);
  ctx.save();
  if (fx && fx.shake > 0.1) {
    const sx = (Math.sin(w.t * 95) * fx.shake) | 0;
    const sy = (Math.cos(w.t * 110) * fx.shake * 0.7) | 0;
    ctx.translate(sx, sy);
  }

  ctx.fillStyle = pal.paper;
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);

  drawGridAndSketches(ctx, w.distance, pal);
  drawSpeedLines(ctx, w, pal);
  drawGround(ctx, w.distance, pal);

  for (const o of w.obstacles) drawObstacle(ctx, o, w.t, pal);
  for (const p of w.pickups) drawPickup(ctx, p, w.t, pal);
  drawPlayer(ctx, w, assets, pal);

  if (w.shield && w.status === 'running') {
    const h = w.player.ducking ? PLAYER.duckH : PLAYER.standH;
    const top = VIEW.GROUND - w.player.bottom - h;
    ctx.save();
    ctx.strokeStyle = pal.blue;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(PLAYER.x + PLAYER.w / 2, top + h / 2 - 4, 34, h / 2 + 16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (w.t < w.invincibleUntil && w.status === 'running') {
    ctx.save();
    ctx.strokeStyle = pal.green;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 7]);
    ctx.strokeRect(PLAYER.x - 14, VIEW.GROUND - PLAYER.standH - 20, PLAYER.w + 28, PLAYER.standH + 28);
    ctx.restore();
  }

  if (fx) {
    drawParticles(ctx, fx.particles);
    drawPopups(ctx, fx.popups);
  }

  ctx.restore();
}

const MATH_DOODLES = ['∫ f(x)dx = ?', 'lim x→0', '100 ✓', 'Δ = b²-4ac', 'y = ax²+bx+c', '∀ε > 0'];

function drawGridAndSketches(ctx: CanvasRenderingContext2D, distance: number, pal: Palette): void {
  // 28px/56px 考卷格线
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  const offset = distance % 56;
  ctx.beginPath();
  for (let x = -offset; x <= VIEW.W; x += 56) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, VIEW.GROUND);
  }
  for (let y = 0; y <= VIEW.GROUND; y += 56) {
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW.W, y);
  }
  ctx.stroke();

  // 笔记本红双线装订边
  ctx.strokeStyle = pal.margin;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.lineTo(VIEW.W, 34);
  ctx.moveTo(0, 38);
  ctx.lineTo(VIEW.W, 38);
  ctx.stroke();

  // 慢速视差数学涂鸦
  ctx.save();
  ctx.fillStyle = pal.sketch;
  ctx.font = '700 20px "Noto Serif SC", Georgia, serif';
  const span = 1440;
  const slow = (distance * 0.28) % span;
  for (let i = 0; i < MATH_DOODLES.length; i++) {
    const x = ((i * 240 - slow + span) % span) - 120;
    const y = 84 + (i % 3) * 62;
    ctx.fillText(MATH_DOODLES[i], x, y);
  }
  ctx.restore();
}

function drawSpeedLines(ctx: CanvasRenderingContext2D, w: World, pal: Palette): void {
  const boosted = w.t < w.caffeineUntil || w.t < w.invincibleUntil;
  if (!boosted || w.status !== 'running') return;
  ctx.save();
  ctx.strokeStyle = w.t < w.invincibleUntil ? pal.green : pal.yellow;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const y = 58 + i * 44;
    const len = 70 + (i % 3) * 45;
    const x = VIEW.W - (((w.distance * 2.2 + i * 190) % (VIEW.W + 200)) - 80);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGround(ctx: CanvasRenderingContext2D, distance: number, pal: Palette): void {
  ctx.fillStyle = pal.paperCard;
  ctx.fillRect(0, VIEW.GROUND, VIEW.W, VIEW.H - VIEW.GROUND);
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, VIEW.GROUND);
  ctx.lineTo(VIEW.W, VIEW.GROUND);
  ctx.stroke();

  // 尺子刻度跑道线
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 2;
  const tickOffset = distance % 40;
  ctx.beginPath();
  for (let x = -tickOffset; x <= VIEW.W; x += 40) {
    ctx.moveTo(x, VIEW.GROUND + 1);
    ctx.lineTo(x, VIEW.GROUND + (Math.round((x + distance) / 40) % 2 === 0 ? 14 : 8));
  }
  ctx.stroke();
}

function drawObstacle(ctx: CanvasRenderingContext2D, o: Obstacle, t: number, pal: Palette): void {
  const top = VIEW.GROUND - o.bottom - o.h;
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = pal.ink;

  if (o.kind === 'homework') {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? pal.paperCard : pal.paper;
      const sx = o.x + i * 2;
      const sy = top + i * 14;
      const sw = o.w - i * 4;
      ctx.fillRect(sx, sy, sw, 14);
      ctx.strokeRect(sx, sy, sw, 14);
    }
    ctx.fillStyle = pal.blue;
    ctx.font = '700 12px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('作业堆', o.x + o.w / 2, top + 11);
  } else if (o.kind === 'alarm') {
    const cx = o.x + o.w / 2;
    const cy = top + o.h / 2 + 2;
    const jiggle = Math.sin(t * 28) * 1.4;
    ctx.translate(cx + jiggle, cy);
    ctx.fillStyle = pal.paperCard;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -10);
    ctx.moveTo(0, 0);
    ctx.lineTo(7, 3);
    ctx.stroke();
    ctx.fillStyle = pal.red;
    ctx.beginPath();
    ctx.arc(-14, -14, 4.5, 0, Math.PI * 2);
    ctx.arc(14, -14, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (o.kind === 'notice') {
    ctx.fillStyle = pal.warn;
    ctx.fillRect(o.x, top, o.w, o.h);
    ctx.strokeStyle = pal.red;
    ctx.strokeRect(o.x, top, o.w, o.h);
    ctx.fillStyle = pal.red;
    ctx.font = '700 13px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('家长群@你', o.x + o.w / 2, top + 20);
  } else {
    ctx.fillStyle = pal.paperCard;
    ctx.fillRect(o.x, top, o.w, o.h);
    ctx.strokeRect(o.x, top, o.w, o.h);
    ctx.fillStyle = pal.red;
    ctx.fillRect(o.x, top, o.w, 22);
    ctx.fillStyle = '#fff';
    ctx.font = '700 13px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('红榜', o.x + o.w / 2, top + 16);
    ctx.fillStyle = pal.blue;
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(o.x + 7, top + 32 + i * 13, o.w - 14 - (i % 2) * 8, 5);
    }
  }
  ctx.restore();
}

function drawPickup(ctx: CanvasRenderingContext2D, p: Pickup, t: number, pal: Palette): void {
  const styles: Record<Pickup['kind'], { fill: string; label: string; text: string }> = {
    perfect: { fill: pal.yellow, label: '满分', text: '#181a1f' },
    coffee: { fill: pal.brown, label: '咖', text: '#fff' },
    draft: { fill: pal.blue, label: '稿', text: '#fff' },
    lhopital: { fill: pal.green, label: '洛', text: '#fff' },
  };
  const style = styles[p.kind];
  const y = p.y + Math.sin(t * 4.5 + p.id) * 3.5;
  ctx.save();
  ctx.fillStyle = style.fill;
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = style.text;
  ctx.font = '700 12px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(style.label, p.x, y + 1);
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, width: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawPlayer(ctx: CanvasRenderingContext2D, w: World, assets: Assets, pal: Palette): void {
  const pose = poseOf(w);
  const feetX = PLAYER.x + PLAYER.w / 2;
  const feetY = VIEW.GROUND - w.player.bottom;
  const ph = w.distance / 14;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (pose === 'fall') {
    ctx.translate(feetX, feetY);
    ctx.rotate(1.35);
    ctx.translate(-feetX, -feetY);
  }

  const hipY = feetY - (pose === 'duck' ? 16 : 26);
  const shoulderY = feetY - (pose === 'duck' ? 22 : 46);
  const shoulderX = pose === 'duck' ? feetX + 14 : feetX;
  const hipX = pose === 'duck' ? feetX - 6 : feetX;

  let legA: [number, number];
  let legB: [number, number];
  let armA: [number, number];
  let armB: [number, number];
  if (pose === 'run') {
    const a = Math.sin(ph) * 0.7;
    legA = [hipX + Math.sin(a) * 26, hipY + Math.cos(a) * 26];
    legB = [hipX - Math.sin(a) * 26, hipY + Math.cos(a) * 26];
    armA = [shoulderX - Math.sin(a) * 18, shoulderY + Math.cos(a) * 18];
    armB = [shoulderX + Math.sin(a) * 18, shoulderY + Math.cos(a) * 18];
  } else if (pose === 'jump') {
    legA = [hipX - 8, hipY + 20];
    legB = [hipX + 8, hipY + 18];
    armA = [shoulderX - 8, shoulderY - 18];
    armB = [shoulderX + 10, shoulderY - 16];
  } else if (pose === 'duck') {
    legA = [hipX + 22, hipY + 12];
    legB = [hipX + 20, hipY + 4];
    armA = [shoulderX + 16, shoulderY + 4];
    armB = [shoulderX + 14, shoulderY + 12];
  } else if (pose === 'cheer') {
    legA = [hipX - 8, hipY + 26];
    legB = [hipX + 8, hipY + 26];
    armA = [shoulderX - 18, shoulderY - 22];
    armB = [shoulderX + 18, shoulderY - 22];
  } else {
    legA = [hipX - 10, hipY + 22];
    legB = [hipX + 10, hipY + 22];
    armA = [shoulderX - 14, shoulderY + 14];
    armB = [shoulderX + 14, shoulderY + 14];
  }

  line(ctx, hipX, hipY, legA[0], legA[1], 7, pal.ink);
  line(ctx, hipX, hipY, legB[0], legB[1], 7, pal.ink);
  line(ctx, shoulderX, shoulderY, shoulderX, hipY, 22, pal.blue);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(shoulderX - 9, shoulderY - 2);
  ctx.lineTo(shoulderX, shoulderY + 8);
  ctx.lineTo(shoulderX + 9, shoulderY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  line(ctx, shoulderX, shoulderY, armA[0], armA[1], 6, pal.blue);
  line(ctx, shoulderX, shoulderY, armB[0], armB[1], 6, pal.blue);

  const bob = pose === 'run' ? Math.sin(ph * 2) * 1.5 : 0;
  const headSize = pose === 'duck' ? 40 : 52;
  const headCx = pose === 'duck' ? feetX + 16 : feetX;
  const headCy = (pose === 'duck' ? feetY - 24 : feetY - 60) + bob;
  if (assets.head) {
    ctx.drawImage(assets.head, headCx - headSize / 2, headCy - headSize / 2, headSize, headSize);
  } else {
    ctx.fillStyle = pal.paperCard;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(headCx, headCy, headSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  if (pose === 'buried') drawHomeworkPile(ctx, feetX, feetY, pal);
}

function drawHomeworkPile(ctx: CanvasRenderingContext2D, feetX: number, feetY: number, pal: Palette): void {
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const x = feetX - 44 + i * 3;
    const y = feetY - 58 + i * 12;
    ctx.fillStyle = i % 2 ? pal.paperCard : pal.paper;
    ctx.fillRect(x, y, 96 - i * 6, 14);
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, 96 - i * 6, 14);
  }
  ctx.fillStyle = pal.red;
  ctx.font = '700 14px "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('作业堆', feetX, feetY - 46);
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const pt of particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPopups(ctx: CanvasRenderingContext2D, popups: FloatingPopup[]): void {
  for (const pop of popups) {
    const alpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pop.color;
    ctx.font = '700 15px "Noto Serif SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}
