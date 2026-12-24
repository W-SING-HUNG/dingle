/**
 * 三大能力模块的小型可视化（纯 CSS / 手写 SVG，静态示例）。
 * - DecisionViz：胜者条 + 排序选票缩略列表
 * - SplitViz：最少转账流向缩略图
 * - ScheduleViz：7 天 × 4 人班表缩略矩阵
 */
import { Icon } from '../../ui/Icon';

/* ---------------- 决策：胜者条 + 排序选票缩略 ---------------- */

const DECISION_ROWS = [
  { label: '潮汕牛肉火锅', rank: 1, lead: true },
  { label: '烧烤', rank: 2, lead: false },
  { label: '日料', rank: 3, lead: false }
];

export function DecisionViz() {
  return (
    <div className="md-viz">
      <div className="md-viz__win">
        <Icon name="trophy" size={15} className="brand-text" />
        <span className="md-viz__win-label">胜者</span>
        <strong className="md-viz__win-name">潮汕牛肉火锅</strong>
      </div>
      <ol className="md-viz__rank">
        {DECISION_ROWS.map((r) => (
          <li key={r.label} className={r.lead ? 'md-viz__rank--lead' : ''}>
            <span className="md-viz__rank-num num">{r.rank}</span>
            <span className="truncate">{r.label}</span>
            {r.lead ? <Icon name="check" size={14} className="jade-text" /> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------------- 分配：最少转账流向 ---------------- */

export function SplitViz() {
  const nodes = [
    { id: 'm1', name: '阿航', x: 42, y: 38 },
    { id: 'm2', name: '大文', x: 42, y: 122 },
    { id: 'm3', name: '小满', x: 218, y: 80 }
  ];
  const arrows = [
    { from: 'm1', to: 'm3', label: '¥86.00', lx: 122, ly: 44 },
    { from: 'm2', to: 'm3', label: '¥24.00', lx: 122, ly: 130 }
  ];
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const R = 24;

  return (
    <div className="md-viz md-viz--split">
      <svg
        viewBox="0 0 260 160"
        className="md-viz__svg"
        role="img"
        aria-label="三人 AA 分账转账示意图：阿航付给小满 86 元，大文付给小满 24 元，共两笔结清"
      >
        <defs>
          <marker
            id="md-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-3)" />
          </marker>
        </defs>
        {arrows.map((a, i) => {
          const s = byId[a.from];
          const t = byId[a.to];
          const dx = t.x - s.x;
          const dy = t.y - s.y;
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          return (
            <g key={i}>
              <line
                x1={s.x + ux * R}
                y1={s.y + uy * R}
                x2={t.x - ux * (R + 2)}
                y2={t.y - uy * (R + 2)}
                stroke="var(--ink-3)"
                strokeWidth="1.6"
                markerEnd="url(#md-arrow)"
              />
              <text x={a.lx} y={a.ly} textAnchor="middle" className="num" fontSize="11" fill="var(--ink-2)">
                {a.label}
              </text>
            </g>
          );
        })}
        {nodes.map((n) => (
          <g key={n.id}>
            <circle cx={n.x} cy={n.y} r={R} fill="var(--surface)" stroke="var(--line-2)" strokeWidth="1.2" />
            <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12" fill="var(--ink-2)">
              {n.name}
            </text>
          </g>
        ))}
      </svg>
      <span className="md-viz__tag">最少 2 笔结清</span>
    </div>
  );
}

/* ---------------- 排班：7 天 × 4 人 ---------------- */

const DAYS = ['一', '二', '三', '四', '五', '六', '日'];
const PEOPLE = ['阿航', '小满', '大文', '小周'];
/* 格子值：who 值班 / off 休息 / 空 未排 */
const GRID: Record<string, Record<number, { who?: string; off?: boolean }>> = {
  阿航: { 0: {}, 1: { who: '阿航' }, 2: {}, 3: { off: true }, 4: {}, 5: { who: '阿航' }, 6: {} },
  小满: { 0: { who: '小满' }, 1: {}, 2: { off: true }, 3: {}, 4: { who: '小满' }, 5: {}, 6: {} },
  大文: { 0: {}, 1: { off: true }, 2: { who: '大文' }, 3: {}, 4: {}, 5: {}, 6: { who: '大文' } },
  小周: { 0: { off: true }, 1: {}, 2: {}, 3: { who: '小周' }, 4: { off: true }, 5: { who: '小周' }, 6: {} }
};

export function ScheduleViz() {
  return (
    <div className="md-viz md-viz--schedule">
      <div className="md-sched" role="img" aria-label="一周排班示意图：4 名成员、7 天，标出值班与休息">
        <div className="md-sched__corner" />
        {DAYS.map((d) => (
          <div className="md-sched__head" key={d}>
            周{d}
          </div>
        ))}
        {PEOPLE.map((p) => (
          <div key={p} className="contents">
            <div className="md-sched__label">{p}</div>
            {DAYS.map((_, day) => {
              const cell = GRID[p][day];
              return (
                <div
                  key={day}
                  className={`md-sched__cell ${cell.who ? 'md-sched__cell--on' : ''} ${
                    cell.off ? 'md-sched__cell--off' : ''
                  }`}
                  aria-label={
                    cell.who ? `${p} 周${DAYS[day]} 值班` : cell.off ? `${p} 周${DAYS[day]} 休息` : ''
                  }
                >
                  {cell.who ? '值' : cell.off ? '休' : ''}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="md-viz__legend">
        <span className="md-viz__legend-item">
          <i className="md-viz__swatch md-viz__swatch--on" /> 值班
        </span>
        <span className="md-viz__legend-item">
          <i className="md-viz__swatch md-viz__swatch--off" /> 休息
        </span>
        <span className="md-viz__legend-item">
          <i className="md-viz__swatch" /> 未排
        </span>
      </div>
    </div>
  );
}
