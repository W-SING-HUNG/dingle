/**
 * 算法可信度区的可切换小演示：
 * 3 个选项、7 张排序票（按票数分组写死），纯前端计算。
 * 切换「多数制 / 排序投票」看两种规则选出的胜者不同。
 */
import { useMemo, useState } from 'react';
import { Segmented } from '../../ui/core';
import { Icon } from '../../ui/Icon';

type Method = 'plurality' | 'ranking';

const OPTIONS = [
  { id: 'A', label: '方案甲' },
  { id: 'B', label: '方案乙' },
  { id: 'C', label: '方案丙' }
];

/** 分组选票：count 为这一组的人数，ranked 为偏好顺序 */
const BALLOTS: { count: number; ranked: string[] }[] = [
  { count: 3, ranked: ['A', 'B', 'C'] },
  { count: 2, ranked: ['B', 'C', 'A'] },
  { count: 2, ranked: ['C', 'B', 'A'] }
];

const TOTAL = BALLOTS.reduce((s, b) => s + b.count, 0);

function schulzeRanking(p: number[][]) {
  const n = OPTIONS.length;
  // d[i][j]：i 击败 j 的强度（仅当 i 两两胜出）
  const d = p.map((row, i) => row.map((v, j) => (i === j ? 0 : v > p[j][i] ? v : 0)));
  // 最强路径宽度（Floyd-Warshall）
  const w = d.map((r) => r.slice());
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        w[i][j] = Math.max(w[i][j], Math.min(w[i][k], w[k][j]));
      }
    }
  }
  const wins = OPTIONS.map((_, i) => {
    let c = 0;
    for (let j = 0; j < n; j += 1) {
      if (i !== j && w[i][j] > w[j][i]) c += 1;
    }
    return c;
  });
  return { w, wins };
}

export function AlgoExplainer() {
  const [method, setMethod] = useState<Method>('ranking');

  const calc = useMemo(() => {
    // 两两对比矩阵 p[i][j]：认为 i 优于 j 的人数
    const p = OPTIONS.map(() => OPTIONS.map(() => 0));
    BALLOTS.forEach((b) => {
      b.ranked.forEach((x, i) => {
        b.ranked.slice(i + 1).forEach((y) => {
          const ix = OPTIONS.findIndex((o) => o.id === x);
          const iy = OPTIONS.findIndex((o) => o.id === y);
          p[ix][iy] += b.count;
        });
      });
    });
    // 多数制：只数第一选择
    const first = OPTIONS.map(() => 0);
    BALLOTS.forEach((b) => {
      first[OPTIONS.findIndex((o) => o.id === b.ranked[0])] += b.count;
    });
    const { wins } = schulzeRanking(p);
    const pluralityIdx = first.indexOf(Math.max(...first));
    const rankingIdx = wins.indexOf(Math.max(...wins));
    return { p, first, wins, pluralityIdx, rankingIdx };
  }, []);

  const winnerIdx = method === 'plurality' ? calc.pluralityIdx : calc.rankingIdx;
  const winner = OPTIONS[winnerIdx];

  const note =
    method === 'plurality'
      ? `多数制仅统计第一选择：${winner.label} 获得 ${calc.first[winnerIdx]} 张第一选择，即为胜者；将其排在最后的有 ${TOTAL - calc.first[winnerIdx]} 人。`
      : `两两对比里，${winner.label} 对甲 ${calc.p[winnerIdx][0] ?? 0}:${calc.p[0][winnerIdx] ?? 0}、对丙 ${calc.p[winnerIdx][2] ?? 0}:${calc.p[2][winnerIdx] ?? 0}，每场都赢，是 Condorcet 胜者；Schulze 沿最强路径排序，选出它。`;

  return (
    <div className="md-algo" aria-label="投票规则对比示意">
      <div className="row-between wrap row-2">
        <div className="t-sm muted">7 张排序票（按偏好分组）</div>
        <Segmented<Method>
          value={method}
          onChange={setMethod}
          ariaLabel="切换投票规则"
          options={[
            { value: 'plurality', label: '多数制' },
            { value: 'ranking', label: '排序投票' }
          ]}
        />
      </div>

      <ul className="md-algo__ballots">
        {BALLOTS.map((b, i) => (
          <li key={i} className="md-algo__ballot">
            <span className="num md-algo__ballot-count">{b.count} 人</span>
            <span className="md-algo__ballot-rank">
              {b.ranked.map((id, k) => {
                const opt = OPTIONS.find((o) => o.id === id);
                return (
                  <span key={id} className="md-algo__rank-item">
                    {k > 0 ? <span className="muted">＞</span> : null}
                    {opt?.label}
                  </span>
                );
              })}
            </span>
          </li>
        ))}
      </ul>

      <div className="md-algo__result" role="status" aria-live="polite">
        <div className="row row-2">
          <Icon name="trophy" size={18} className="brand-text" />
          <span className="t-xs muted">当前规则选出</span>
        </div>
        <div className="md-algo__winner">{winner.label}</div>
        <p className="t-sm muted" style={{ lineHeight: 'var(--lh-normal)' }}>
          {note}
        </p>
      </div>

      {method === 'ranking' ? (
        <div className="md-algo__matrix" aria-label="两两对比矩阵">
          <div
            className="dg-matrix"
            style={{
              gridTemplateColumns: `minmax(72px, 1.3fr) repeat(${OPTIONS.length}, minmax(44px, 1fr))`
            }}
          >
            <div className="dg-matrix__head">优于</div>
            {OPTIONS.map((o) => (
              <div className="dg-matrix__head" key={o.id}>
                {o.label}
              </div>
            ))}
            {OPTIONS.map((row, i) => (
              <div key={row.id} className="contents">
                <div
                  className="dg-matrix__head"
                  style={{ justifyContent: 'flex-start', color: 'var(--ink-2)' }}
                >
                  {row.label}
                </div>
                {OPTIONS.map((col, j) => {
                  if (i === j) {
                    return (
                      <div className="dg-matrix__cell" data-self="true" key={col.id}>
                        —
                      </div>
                    );
                  }
                  const a = calc.p[i][j];
                  const b = calc.p[j][i];
                  return (
                    <div className="dg-matrix__cell num" data-win={a > b ? 'true' : 'false'} key={col.id}>
                      {a}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="md-algo__bars">
          {OPTIONS.map((o, i) => (
            <div className="dg-bar" key={o.id} data-lead={i === winnerIdx ? 'true' : 'false'}>
              <div className="dg-bar__label">
                <span className="truncate">{o.label}</span>
              </div>
              <div className="dg-bar__value num">{calc.first[i]} 票</div>
              <div className="dg-bar__track">
                <div className="dg-bar__fill" style={{ width: `${(calc.first[i] / TOTAL) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
