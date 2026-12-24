/**
 * 决定卡：Canvas 2D 手写绘制，高度按内容自适应，下载 PNG 与系统分享。
 * 像素比 ≥ 2；长标题自动换行，长选项名省略号截断，不溢出画布。
 * 配色跟随品牌：暖纸、墨字、朱红、玉绿、浅线。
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

const BRAND = '#C2321E';
const INK = '#191614';
const JADE = '#0D6B58';
const LINE = '#E6E0D4';
const PAPER = '#F7F5F0';
const PAPER_2 = '#EFEBE3';

/** 32×32 方章与收敛符号（与 BrandMark 一致） */
const BASE_D = 'M8 1 H24 A7 7 0 0 1 31 8 V24 A7 7 0 0 1 24 31 H8 A7 7 0 0 1 1 24 V8 A7 7 0 0 1 8 1 Z';
const SYMBOL_D =
  'M6.71 7.59 L5.09 10.81 L11.83 14.20 L5.90 14.20 L5.90 17.80 L11.83 17.80 L5.09 21.19 L6.71 24.41 L19.83 17.80 L26.90 17.80 L26.90 14.20 L19.83 14.20 L6.71 7.59 Z';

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

function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 32, size / 32);
  const base = new Path2D(BASE_D);
  const symbol = new Path2D(SYMBOL_D);
  ctx.fillStyle = BRAND;
  ctx.fill(base);
  ctx.fillStyle = PAPER;
  ctx.fill(symbol);
  ctx.restore();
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

interface Layout {
  height: number;
  titleLines: string[];
  winners: string[];
  rows: ResultRow[];
  subtitle: string;
  verdict: string;
}

function computeLayout(ctx: CanvasRenderingContext2D, d: DecisionDTO, result: Result): Layout {
  const titleLines = wrapLines(ctx, d.title, CONTENT_W);
  const winners = winnerLabels(result, d.options);
  const rows = (result.ranking || []).slice(0, 5);
  const c = result.counts;
  const verdict =
    d.method === 'yes_no'
      ? result.passed
        ? '表决通过'
        : '未通过'
      : winners.length
        ? '最终胜者'
        : '暂无胜者';
  const subtitle = `${c.participants} 人参与 · 参与率 ${Math.round(c.participationPct)}% · ${c.voted} 张有效选票`;

  const titleBlock = titleLines.length * 56;
  const verdictBlock = d.method === 'yes_no' ? 90 : winners.length * 76;
  const rowsBlock = rows.length * 82;
  const height = Math.max(720, 132 + 24 + titleBlock + 20 + verdictBlock + 20 + 36 + 44 + rowsBlock + 170);
  return { height, titleLines, winners, rows, subtitle, verdict };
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
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, layout.height);

  /* 头部品牌 */
  drawMark(ctx, M, 52, 34);
  ctx.fillStyle = INK;
  ctx.font = `700 28px ${FONT}`;
  ctx.fillText('定了 Dingle', M + 46, 78);
  ctx.fillStyle = '#6B635A';
  ctx.font = `500 22px ${FONT}`;
  const right = '群体决策记录';
  ctx.fillText(right, W - M - ctx.measureText(right).width, 78);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(M, 124);
  ctx.lineTo(W - M, 124);
  ctx.stroke();

  /* 标题 */
  let y = 188;
  ctx.fillStyle = INK;
  ctx.font = `800 44px ${FONT}`;
  for (const line of layout.titleLines) {
    ctx.fillText(line, M, y);
    y += 56;
  }
  y += 24;

  /* 胜者 / 表决结论 */
  const verdictColor = d.method === 'yes_no' ? (result.passed ? JADE : BRAND) : BRAND;
  ctx.fillStyle = '#6B635A';
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText(layout.verdict, M, y);
  y += 50;
  if (d.method === 'yes_no') {
    ctx.fillStyle = verdictColor;
    ctx.font = `800 58px ${FONT}`;
    ctx.fillText(result.passed ? '表决通过' : '未通过', M, y);
    y += 90;
  } else if (layout.winners.length) {
    ctx.fillStyle = verdictColor;
    ctx.font = `800 54px ${FONT}`;
    for (const w of layout.winners) {
      ctx.fillText(truncate(ctx, w, CONTENT_W), M, y);
      y += 76;
    }
  }
  y += 20;

  /* 参与概况 */
  ctx.fillStyle = '#6B635A';
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(layout.subtitle, M, y);
  y += 44;

  /* Top 5 横条 */
  const maxShare = Math.max(1, ...layout.rows.map((r) => r.share || 0));
  layout.rows.forEach((r, i) => {
    const label = truncate(ctx, `${i + 1}. ${r.label}`, CONTENT_W - 220);
    ctx.fillStyle = INK;
    ctx.font = `600 28px ${FONT}`;
    ctx.fillText(label, M, y);
    const scoreText = d.method === 'score' ? `${Math.round(r.score)} 分` : `${Math.round(r.score * 10) / 10}`;
    ctx.fillStyle = '#6B635A';
    ctx.font = `500 22px ${FONT}`;
    ctx.fillText(scoreText, W - M - ctx.measureText(scoreText).width, y);
    ctx.fillStyle = PAPER_2;
    traceRoundRect(ctx, M, y + 16, CONTENT_W, 14, 2.5);
    ctx.fill();
    ctx.fillStyle = BRAND;
    traceRoundRect(ctx, M, y + 16, CONTENT_W * ((r.share || 0) / maxShare), 14, 2.5);
    ctx.fill();
    y += 82;
  });

  /* 底部：日期 + 短哈希 + 品牌 */
  const hash = result.integrity?.hash || '';
  const date = result.integrity?.computedAt
    ? new Date(result.integrity.computedAt).toLocaleDateString('zh-CN')
    : new Date(d.createdAt).toLocaleDateString('zh-CN');
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(M, layout.height - 130);
  ctx.lineTo(W - M, layout.height - 130);
  ctx.stroke();
  ctx.fillStyle = '#6B635A';
  ctx.font = `500 21px ${FONT}`;
  ctx.fillText(`${date} · 完整性哈希 ${hash.slice(0, 12)}`, M, layout.height - 84);
  drawMark(ctx, W - M - 34, layout.height - 108, 34);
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
        style={{ width: '100%', height: 'auto', borderRadius: 16, boxShadow: 'var(--sh-3)' }}
        aria-label="决定卡预览"
      />
      <div className="row row-2 wrap">
        <Button variant="primary" size="sm" icon="download" loading={pending} onClick={download}>
          下载决定卡 PNG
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
