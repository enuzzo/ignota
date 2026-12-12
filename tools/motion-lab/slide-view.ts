import { sampleAgent } from './swim';
import { unitAt } from '../../src/genome/hash';

const colours = ['#8dffdc', '#ffbc7d', '#afb4ff', '#ff90ad'];
const tau = Math.PI * 2;
const dust = Array.from({ length: 240 }, (_, i) => [0, 1, 2].map((s) => unitAt(2102206390, i, s + 13)));

export function slideView(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  function resize(scale: number) {
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
  }
  function oval(x: number, y: number, rx: number, ry: number) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  }
  function draw(t: number, flags: { trails: boolean; agents: boolean; silhouette: boolean }) {
    const w = canvas.width,
      h = canvas.height,
      scale = Math.min(w, h) / 2;
    const flat = flags.silhouette;
    ctx.setTransform(scale, 0, 0, -scale, w / 2, h / 2);
    const fill = ctx.createRadialGradient(-0.19, 0.14, 0.05, 0, 0, 1.34);
    fill.addColorStop(0, '#13353f');
    fill.addColorStop(1, '#070f17');
    ctx.fillStyle = flat ? '#0d1a1b' : fill;
    ctx.fillRect(-w / scale, -h / scale, (2 * w) / scale, (2 * h) / scale);
    if (!flat) {
      ctx.fillStyle = '#93d4df52';
      for (const [x, y, r] of dust) {
        const d = 0.002 + 0.004 * r;
        ctx.fillRect(
          2 * x - 1 + 0.018 * Math.sin(t * 0.37 + y),
          2 * y - 1 + 0.012 * Math.cos(0.52 * t + x),
          d,
          d,
        );
      }
      ctx.lineWidth = 0.003;
      for (let i = 0; i < 80; i++) {
        ctx.save();
        ctx.rotate((tau * i) / 80);
        ctx.strokeStyle = i % 5 ? '#6aa0a650' : '#a0c5c780';
        ctx.beginPath();
        ctx.moveTo(0.97, 0);
        ctx.lineTo(i % 5 ? 0.958 : 0.938, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
    const state = colours.map((_, i) => sampleAgent(i, t));
    if (flags.trails)
      for (const [i, colour] of colours.entries()) {
        // Sample by simulation time so trail length and resolution survive scrubbing.
        ctx.strokeStyle = colour;
        ctx.fillStyle = colour;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const n = 112;
        let last = sampleAgent(i, Math.max(0, t - 4));
        for (let j = 1; j <= n; j++) {
          const u = t - 4 + (4 * j) / n;
          if (u <= 0) continue;
          const p = sampleAgent(i, u);
          ctx.globalAlpha = 0.11 + (0.85 * j) / n;
          ctx.lineWidth = 0.004 + (0.006 * j) / n;
          ctx.beginPath();
          ctx.moveTo(last.x, last.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          if (j % 7 === 0 || j === n) {
            oval(p.x, p.y, 0.009, 0.009);
            ctx.fill();
          }
          last = p;
        }
        ctx.globalAlpha = 1;
      }
    if (flags.agents)
      for (const [i, p] of state.entries()) {
        const col = flat ? '#f4e6cd' : colours[i];
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.lineWidth = 0.007;
        ctx.lineCap = 'round';
        ctx.strokeStyle = col;
        if (i === 0)
          for (const side of [-1, 1]) {
            const phase = side === 1 ? p.phaseA : p.phaseB;
            ctx.beginPath();
            let x = 0.058,
              y = 0.019 * side;
            ctx.moveTo(x, y);
            for (let j = 0; j < 14; j++) {
              const u = j / 14,
                angle = side * (0.48 + 1.04 * Math.sin(phase - 1.5 * u) + u * 0.35);
              x += 0.008 * Math.cos(angle);
              y += 0.008 * Math.sin(angle);
              ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        if (i) {
          ctx.beginPath();
          ctx.moveTo(-0.049, 0);
          ctx.lineWidth = 0.004;
          for (let j = 0; j <= 15; j++) {
            const u = j / 15;
            ctx.lineTo(-0.049 - 0.084 * u, 0.018 * u * Math.sin(p.phaseA - 9 * u));
          }
          ctx.stroke();
        }
        if (i === 0) oval(0, 0, 0.08, 0.062);
        else {
          ctx.beginPath();
          ctx.roundRect(-0.061, -0.026, 0.122, 0.052, 0.026);
        }
        if (!flat) {
          ctx.shadowColor = col;
          ctx.shadowBlur = scale * 0.052;
          const core = ctx.createLinearGradient(0, -0.045, 0, 0.045);
          core.addColorStop(0, col + '72');
          core.addColorStop(0.52, col + 'ad');
          core.addColorStop(1, col + '33');
          ctx.fillStyle = core;
        } else ctx.fillStyle = col;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 0.005;
        ctx.stroke();
        if (!flat) {
          ctx.fillStyle = col;
          oval(-0.023, 0.002, i ? 0.011 : 0.025, i ? 0.011 : 0.032);
          ctx.fill();
          ctx.fillStyle = '#f6ffe8';
          oval(0.025, 0.007, i ? 0.006 : 0.012, i ? 0.006 : 0.012);
          ctx.fill();
        }
        ctx.restore();
      }
    return state[0].turning;
  }
  return { resize, draw };
}
