/**
 * 决策卡：Canvas 2D 手写绘制，高度按内容自适应，下载 PNG 与系统分享。
 * 像素比 ≥ 2；长标题自动换行，长选项名省略号截断，不溢出画布。
 * 颜色从设计令牌读取，令牌缺失时使用模块内回退值。
 */
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../ui';
import { downloadBlob } from '../../lib/download';
import { toast } from '../../lib/toast';
import { winnerLabels } from './meta';
import type { DecisionDTO, Result, ResultRow } from './types';

const W = 1080;
const M = 80;
const CONTENT_W = W - M * 2;
const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans SC",sans-serif';

interface CardColors {
  ink: string;
  muted: string;
  paper2: string;
  line: string;
  brand: string;
  paper: string;
  jade: string;
}

/** 读取 CSS 变量；变量缺失或为空时回退到给定字面量。 */
function readToken(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function readColors(): CardColors {
  return {
    ink: readToken('--ink', '#191411'),
    muted: readToken('--muted', '#7b7067'),
    paper2: readToken('--paper-2', '#f2ece2'),
    line: readToken('--line', '#e7dfd3'),
    brand: readToken('--brand', '#c8341f'),
    paper: readToken('--paper', '#faf7f2'),
    jade: readToken('--jade', '#0f6b57')
  };
}

/** 圆角路径：优先使用 ctx.roundRect，不支持该 API 的浏览器回退为手写圆弧路径。 */
function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

interface Layout {
  height: number;
  titleLines: string[];
  winners: string[];
  rows: ResultRow[];
  subtitle: string;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const chars = [...text];
  const lines: string[] = [];
  let line = '';
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function truncate(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function computeLayout(ctx: CanvasRenderingContext2D, d: DecisionDTO, result: Result): Layout {
  const titleLines = wrapLines(ctx, d.title, CONTENT_W);
  const winners = winnerLabels(result, d.options);
  const rows = (result.ranking || []).slice(0, 5);
  const c = result.counts;
  const subtitle = `${c.participants} 人参与 · 参与率 ${Math.round(c.participationPct)}% · ${c.voted} 张有效选票`;

  const titleBlock = titleLines.length * 56;
  const verdictBlock = d.method === 'yes_no' ? 90 : winners.length * 80;
  const subtitleBlock = 36;
  const rowsBlock = rows.length * 86;
  const height = Math.max(
    760,
    132 + 30 + titleBlock + 18 + verdictBlock + 18 + subtitleBlock + 44 + rowsBlock + 180
  );
  return { height, titleLines, winners, rows, subtitle };
}

function drawCard(canvas: HTMLCanvasElement, d: DecisionDTO, result: Result) {
  const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
  const measure = canvas.getContext('2d');
  if (!measure) return;
  const layout = computeLayout(measure, d, result);

  canvas.width = W * dpr;
  canvas.height = layout.height * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, layout.height);
  const colors = readColors();
  ctx.fillStyle = colors.paper;
  ctx.fillRect(0, 0, W, layout.height);

  /* 头部品牌 */
  ctx.fillStyle = colors.brand;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('定了 · DINGLE', M, 96);
  ctx.fillStyle = colors.muted;
  ctx.font = `500 24px ${FONT}`;
  const right = '群体决策记录';
  ctx.fillText(right, W - M - ctx.measureText(right).width, 96);
  ctx.strokeStyle = colors.line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(M, 132);
  ctx.lineTo(W - M, 132);
  ctx.stroke();

  /* 标题 */
  let y = 196;
  ctx.fillStyle = colors.ink;
  ctx.font = `800 46px ${FONT}`;
  for (const line of layout.titleLines) {
    ctx.fillText(line, M, y);
    y += 56;
  }
  y += 30;

  /* 胜者 / 表决结论 */
  if (d.method === 'yes_no') {
    ctx.fillStyle = result.passed ? colors.jade : colors.brand;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText(result.passed ? '表决通过' : '未通过', M, y);
    y += 90;
  } else if (layout.winners.length) {
    ctx.fillStyle = colors.brand;
    ctx.font = `800 60px ${FONT}`;
    for (const w of layout.winners) {
      ctx.fillText(truncate(ctx, w, CONTENT_W), M, y);
      y += 80;
    }
  }
  y += 18;

  /* 参与概况 */
  ctx.fillStyle = colors.muted;
  ctx.font = `500 26px ${FONT}`;
  ctx.fillText(layout.subtitle, M, y);
  y += 36;

  /* Top 5 横条 */
  const maxShare = Math.max(1, ...layout.rows.map((r) => r.share || 0));
  y += 44;
  layout.rows.forEach((r, i) => {
    const label = truncate(ctx, `${i + 1}. ${r.label}`, CONTENT_W - 220);
    ctx.fillStyle = colors.ink;
    ctx.font = `600 30px ${FONT}`;
    ctx.fillText(label, M, y);
    const scoreText = d.method === 'score' ? `${Math.round(r.score)} 分` : `${Math.round(r.score * 10) / 10}`;
    ctx.fillStyle = colors.muted;
    ctx.font = `500 24px ${FONT}`;
    ctx.fillText(scoreText, W - M - ctx.measureText(scoreText).width, y);
    ctx.fillStyle = colors.paper2;
    traceRoundRect(ctx, M, y + 18, CONTENT_W, 26, 13);
    ctx.fill();
    ctx.fillStyle = colors.brand;
    traceRoundRect(ctx, M, y + 18, CONTENT_W * ((r.share || 0) / maxShare), 26, 13);
    ctx.fill();
    y += 86;
  });

  /* 底部：哈希 + 品牌 */
  const hash = result.integrity?.hash || '';
  ctx.strokeStyle = colors.line;
  ctx.beginPath();
  ctx.moveTo(M, layout.height - 150);
  ctx.lineTo(W - M, layout.height - 150);
  ctx.stroke();
  ctx.fillStyle = colors.muted;
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText(`完整性哈希 ${hash.slice(0, 12)}`, M, layout.height - 100);
  ctx.fillStyle = colors.brand;
  ctx.font = `700 26px ${FONT}`;
  const brand = '定了';
  ctx.fillText(brand, W - M - ctx.measureText(brand).width, layout.height - 100);
}

export function DecisionCardCanvas({ decision, result }: { decision: DecisionDTO; result: Result }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (canvasRef.current) drawCard(canvasRef.current, decision, result);
  }, [decision, result]);

  const toBlob = (cb: (blob: Blob | null) => void) => {
    canvasRef.current?.toBlob(cb, 'image/png');
  };

  const download = () => {
    setPending(true);
    toBlob((blob) => {
      setPending(false);
      if (!blob) {
        toast.error('图片生成失败，请重试');
        return;
      }
      downloadBlob(blob, `dingle-${decision.id}.png`);
    });
  };

  const share = async () => {
    if (typeof navigator === 'undefined' || !navigator.canShare) return;
    toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `dingle-${decision.id}.png`, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: decision.title });
        } catch {
          /* 取消分享 */
        }
      }
    });
  };

  return (
    <div className="stack-3">
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: 'auto', borderRadius: 'var(--r-lg)', boxShadow: 'var(--sh-3)' }}
        aria-label="决策卡预览"
      />
      <div className="row row-2 wrap">
        <Button variant="primary" size="sm" icon="download" loading={pending} onClick={download}>
          下载图片
        </Button>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <Button variant="secondary" size="sm" icon="share" onClick={share}>
            分享图片
          </Button>
        )}
      </div>
    </div>
  );
}
