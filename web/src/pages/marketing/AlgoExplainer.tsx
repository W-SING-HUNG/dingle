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
  const opponents = OPTIONS.map((_, i) => i).filter((i) => i !== winnerIdx);
  const [firstOpp, secondOpp] = opponents;

  const note =
    method === 'plurality'
      ? `多数制仅统计第一选择：${winner.label} 获得 ${calc.first[winnerIdx]} 张第一选择，即为胜者；将其排在最后的有 ${TOTAL - calc.first[winnerIdx]} 人。`
      : `两两对比里，${winner.label} 对 ${OPTIONS[firstOpp].label} ${calc.p[winnerIdx][firstOpp] ?? 0}:${calc.p[firstOpp][winnerIdx] ?? 0}、对 ${OPTIONS[secondOpp].label} ${calc.p[winnerIdx][secondOpp] ?? 0}:${calc.p[secondOpp][winnerIdx] ?? 0}，每场都赢，是 Condorcet 胜者；Schulze 沿最强路径排序，选出它。`;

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
        /* 横向滚动矩阵需键盘可达：容器本身只承担滚动焦点，不承担交互。 */
        /* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */
        <div className="md-algo__matrix" aria-label="两两对比矩阵" tabIndex={0}>
          <table className="dg-matrix-table">
            <caption className="sr-only">两两对比矩阵：单元格数字表示认为行选项优于列选项的人数</caption>
            <thead>
              <tr>
                <th scope="col" className="dg-matrix-table__corner">
                  优于
                </th>
                {OPTIONS.map((o) => (
                  <th scope="col" key={o.id}>
                    {o.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {OPTIONS.map((row, i) => (
                <tr key={row.id}>
                  <th scope="row">{row.label}</th>
                  {OPTIONS.map((col, j) => {
                    if (i === j) {
                      return (
                        <td className="dg-matrix-table__self" key={col.id}>
                          —
                        </td>
                      );
                    }
                    const a = calc.p[i][j];
                    const b = calc.p[j][i];
                    return (
                      <td className="num" data-win={a > b ? 'true' : 'false'} key={col.id}>
                        {a}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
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
