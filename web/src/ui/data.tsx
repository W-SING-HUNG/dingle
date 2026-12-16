/**
 * UI Kit — 数据可视化（全手写 SVG，不引图表库）
 */
import type { ReactNode } from 'react';

/* ----------------------------- 横条排行 ----------------------------- */

export function BarList({
  items,
  tone = 'brand',
  showShare = true,
  unit = '%',
  formatValue
}: {
  items: { label: ReactNode; value: number; share?: number; note?: ReactNode; lead?: boolean }[];
  tone?: 'brand' | 'jade';
  showShare?: boolean;
  unit?: string;
  formatValue?: (v: number) => string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="dg-bars" role="img" aria-label="选项得票排行">
      {items.map((it, i) => {
        const share = it.share != null ? it.share : (it.value / max) * 100;
        return (
          <div
            className={`dg-bar ${tone === 'jade' ? 'dg-bar--jade' : ''}`}
            data-lead={it.lead ? 'true' : 'false'}
            key={i}
          >
            <div className="dg-bar__label">
              {it.lead ? (
                <span
                  style={{
                    display: 'inline-grid',
                    placeItems: 'center',
                    width: 18,
                    height: 18,
                    borderRadius: 5,
                    background: tone === 'jade' ? 'var(--jade)' : 'var(--brand)',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 800,
                    flex: 'none'
                  }}
                >
                  1
                </span>
              ) : (
                <span className="num muted" style={{ minWidth: 18, fontSize: 'var(--t-xs)' }}>
                  {i + 1}
                </span>
              )}
              <span className="truncate">{it.label}</span>
              {it.note ? <span className="t-xs muted nowrap">{it.note}</span> : null}
            </div>
            <div className="dg-bar__value">
              {formatValue
                ? formatValue(it.value)
                : `${Math.round(it.value * 10) / 10}${showShare ? unit : ''}`}
            </div>
            <div className="dg-bar__track">
              <div className="dg-bar__fill" style={{ width: `${Math.max(1.5, Math.min(100, share))}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PairwiseMatrix({
  options,
  matrix,
  winnerId
}: {
  options: { id: string; label: string }[];
  matrix: number[][];
  winnerId?: string | null;
}) {
  if (!Array.isArray(matrix) || !matrix.length) {
    return <div className="t-sm muted">这种方法不产生两两对比。</div>;
  }
  return (
    <div
      style={{ overflowX: 'auto', paddingBottom: 4 }}
      role="group"
      aria-label="两两对比矩阵（窄屏可横向滚动）"
      tabIndex={0}
    >
      <table className="dg-matrix-table">
        <caption className="sr-only">
          两两对比矩阵：每行与每列的两个选项比较，单元格数字表示认为行选项优于列选项的人数
        </caption>
        <thead>
          <tr>
            <th scope="col" className="dg-matrix-table__corner">
              谁更受欢迎
            </th>
            {options.map((o) => (
              <th scope="col" key={o.id}>
                {o.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {options.map((row, i) => (
            <tr key={row.id}>
              <th scope="row">
                {row.label}
                {row.id === winnerId ? ' · 胜者' : ''}
              </th>
              {options.map((col, j) => {
                if (i === j) {
                  return (
                    <td className="dg-matrix-table__self" key={col.id}>
                      —
                    </td>
                  );
                }
                const a = matrix[i]?.[j] ?? 0;
                const b = matrix[j]?.[i] ?? 0;
                const win = a > b;
                return (
                  <td
                    className="num"
                    data-win={win ? 'true' : 'false'}
                    key={col.id}
                    title={`${row.label} 优于 ${col.label}：${a} 人；反向：${b} 人`}
                  >
                    {a}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ----------------------------- 柱状图 ----------------------------- */

export function ColumnChart({
  data,
  height = 120,
  tone = 'var(--ink)',
  labels = true
}: {
  data: { label: string; value: number }[];
  height?: number;
  tone?: string;
  labels?: boolean;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = Math.max(1, Math.ceil(data.length / 7));
  const cols = `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))`;
  return (
    <div role="img" aria-label={`数值分布柱状图：${data.map((d) => `${d.label} ${d.value}`).join('，')}`}>
      <div style={{ display: 'grid', gridTemplateColumns: cols, alignItems: 'end', gap: 6, height }}>
        {data.map((d, i) => (
          <div
            key={`${d.label}-${i}`}
            title={`${d.label}：${d.value}`}
            style={{
              height: `${Math.max(3, (d.value / max) * 100)}%`,
              background: d.value ? tone : 'var(--paper-3)',
              borderRadius: '4px 4px 2px 2px',
              transition: 'height var(--dur) var(--ease)'
            }}
          />
        ))}
      </div>
      {labels ? (
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 6, marginTop: 6 }}>
          {data.map((d, i) =>
            i % step === 0 || i === data.length - 1 ? (
              <div
                key={`${d.label}-${i}`}
                className="t-xs muted"
                style={{
                  gridColumn: `${i + 1} / span ${i === data.length - 1 ? 1 : Math.min(step, data.length - i)}`,
                  fontSize: 10,
                  whiteSpace: 'nowrap',
                  overflow: 'visible'
                }}
              >
                {d.label}
              </div>
            ) : null
          )}
        </div>
      ) : null}
    </div>
  );
}

/* ----------------------------- 评分环 ----------------------------- */

export function ScoreRing({
  score,
  size = 96,
  label,
  sub
}: {
  score: number;
  size?: number;
  label?: string;
  sub?: string;
}) {
  const v = Math.max(0, Math.min(100, score));
  const r = (size - 12) / 2;
  const c = 2 * Math.PI * r;
  const tone = v >= 80 ? 'var(--jade)' : v >= 60 ? 'var(--gold)' : 'var(--brand)';
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${label || '评分'} ${Math.round(v)}`}
      >
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--paper-3)" strokeWidth="8" />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tone}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${(v / 100) * c} ${c}`}
          />
        </g>
      </svg>
      <div
        style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}
      >
        <div>
          <div className="num" style={{ fontSize: size * 0.26, fontWeight: 800, lineHeight: 1 }}>
            {Math.round(v)}
          </div>
          {sub ? <div className="t-xs muted">{sub}</div> : null}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- 计票进度 ----------------------------- */

export function Turnout({
  voted,
  total,
  label = '参与率'
}: {
  voted: number;
  total: number;
  label?: string;
}) {
  const p = total ? Math.round((voted / total) * 100) : 0;
  return (
    <div className="stack-1" style={{ minWidth: 120 }}>
      <div className="row-between t-xs">
        <span className="muted">{label}</span>
        <span className="num" style={{ fontWeight: 700 }}>
          {voted}/{total} · {p}%
        </span>
      </div>
      <div className="dg-progress dg-progress--thin">
        <div className="dg-progress__fill" style={{ width: `${p}%`, background: 'var(--jade)' }} />
      </div>
    </div>
  );
}
