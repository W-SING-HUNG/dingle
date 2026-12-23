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
    <div className="dg-bars" role="group" aria-label="选项得票排行">
      {items.map((it, i) => {
        const share = it.share != null ? it.share : (it.value / max) * 100;
        const valueText = formatValue
          ? formatValue(it.value)
          : `${Math.round(it.value * 10) / 10}${showShare ? unit : ''}`;
        return (
          <div
            className={`dg-bar ${tone === 'jade' ? 'dg-bar--jade' : ''}`}
            data-lead={it.lead ? 'true' : 'false'}
            key={i}
          >
            <div className="dg-bar__label">
              {it.lead ? (
                <span className="dg-bar__lead">1</span>
              ) : (
                <span className="num muted dg-bar__rank">{i + 1}</span>
              )}
              <span className="truncate">{it.label}</span>
              {it.note ? <span className="t-xs muted nowrap">{it.note}</span> : null}
            </div>
            <div
              className="dg-bar__value"
              aria-label={`${typeof it.label === 'string' ? it.label : '选项'}：${valueText}`}
            >
              {valueText}
            </div>
            <div className="dg-bar__track">
              <div
                className="dg-bar__fill"
                style={{
                  width: `${it.value > 0 ? Math.max(2, Math.min(100, share)) : 0}%`
                }}
              />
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
  /* 容器仅为窄屏横向滚动提供键盘可达焦点，本身不承担交互；矩阵单元格为只读数据。 */
  /* eslint-disable jsx-a11y/no-noninteractive-tabindex */
  return (
    <div className="dg-matrix-scroll" role="group" aria-label="两两对比矩阵（窄屏可横向滚动）" tabIndex={0}>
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
  /* eslint-enable jsx-a11y/no-noninteractive-tabindex */
}

/* ----------------------------- 柱状图 ----------------------------- */

export function ColumnChart({
  data,
  height = 120,
  tone = 'var(--brand)',
  labels = true
}: {
  data: { label: string; value: number }[];
  height?: number;
  tone?: string;
  labels?: boolean;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = Math.max(1, Math.ceil(data.length / 5));
  const cols = `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))`;
  const shown = new Set<number>();
  data.forEach((_, i) => {
    if (i % step === 0) shown.add(i);
  });
  const lastIdx = data.length - 1;
  const lastTick = [...shown].pop() ?? -1;
  if (lastIdx >= 0 && lastIdx - lastTick >= 2) shown.add(lastIdx);
  return (
    <div role="img" aria-label={`数值分布柱状图：${data.map((d) => `${d.label} ${d.value}`).join('，')}`}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: cols,
          alignItems: 'end',
          gap: 6,
          height,
          paddingTop: 8,
          borderBottom: '1px solid var(--line-2)',
          backgroundImage: 'linear-gradient(to bottom, var(--line) 1px, transparent 1px)',
          backgroundSize: '100% 33.333%'
        }}
      >
        {data.map((d, i) => (
          <div
            key={`${d.label}-${i}`}
            title={`${d.label}：${d.value}`}
            style={{
              height: `${d.value > 0 ? Math.max(4, (d.value / max) * 100) : 0}%`,
              background: d.value ? tone : 'transparent',
              borderRadius: '3px 3px 0 0',
              transition: 'height var(--dur) var(--ease)'
            }}
          />
        ))}
      </div>
      {labels ? (
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 6, marginTop: 6 }}>
          {data.map((d, i) => (
            <div
              key={`${d.label}-${i}`}
              className="muted"
              title={d.label}
              style={{
                fontSize: 11,
                lineHeight: 1.3,
                textAlign: 'center',
                whiteSpace: 'nowrap',
                overflow: 'visible'
              }}
            >
              {shown.has(i) ? d.label : ''}
            </div>
          ))}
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
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth="6.5" />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tone}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={`${(v / 100) * c} ${c}`}
          />
        </g>
      </svg>
      <div
        style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}
      >
        <div>
          <div className="num" style={{ fontSize: size * 0.27, fontWeight: 700, lineHeight: 1.1 }}>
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
    <div className="stack-1 dg-voteprog">
      <div className="row-between t-xs">
        <span className="muted">{label}</span>
        <span className="num dg-voteprog__count">
          {voted}/{total} · {p}%
        </span>
      </div>
      <div className="dg-progress dg-progress--thin dg-progress--jade">
        <div className="dg-progress__fill" style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}
