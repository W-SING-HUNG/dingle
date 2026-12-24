/**
 * 首屏活演示：本地真实演算的小型决策面板。
 * 三种规则（单选 / 批准投票 / 排序投票）即时重算，胜者与排行随规则切换；
 * 真实平台统计数据由 TrustStrip 通过 /api/insights/overview 读取，不使用编造数字。
 */
import { useMemo, useState } from 'react';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { Link } from '../../lib/router';
import { Badge, BarList, Segmented } from '../../ui';
import { Icon } from '../../ui/Icon';

type Rule = 'single' | 'approval' | 'ranking';

const OPTIONS = [
  { id: 'hotpot', label: '潮汕牛肉火锅' },
  { id: 'bbq', label: '烧烤' },
  { id: 'sushi', label: '日料' },
  { id: 'milktea', label: '奶茶' }
];

/** 分组选票：count 为该组人数，ranked 为偏好顺序；批准投票取前两位为认可项 */
const BALLOTS: { count: number; ranked: string[] }[] = [
  { count: 4, ranked: ['hotpot', 'bbq', 'sushi', 'milktea'] },
  { count: 3, ranked: ['bbq', 'hotpot', 'sushi', 'milktea'] },
  { count: 2, ranked: ['sushi', 'hotpot', 'bbq', 'milktea'] },
  { count: 2, ranked: ['milktea', 'bbq', 'sushi', 'hotpot'] },
  { count: 1, ranked: ['hotpot', 'sushi', 'bbq', 'milktea'] }
];

const TOTAL = BALLOTS.reduce((s, b) => s + b.count, 0);

const RULE_LABEL: Record<Rule, string> = {
  single: '单选',
  approval: '批准投票',
  ranking: '排序投票'
};

/** Schulze 最强路径（Floyd-Warshall），返回每个选项的两两胜出对数 */
function schulzeWins(p: number[][]): number[] {
  const n = OPTIONS.length;
  const d = p.map((row, i) => row.map((v, j) => (i === j ? 0 : v > p[j][i] ? v : 0)));
  const w = d.map((r) => r.slice());
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        w[i][j] = Math.max(w[i][j], Math.min(w[i][k], w[k][j]));
      }
    }
  }
  return OPTIONS.map((_, i) => {
    let c = 0;
    for (let j = 0; j < n; j += 1) {
      if (i !== j && w[i][j] > w[j][i]) c += 1;
    }
    return c;
  });
}

export function HeroDemo() {
  const [rule, setRule] = useState<Rule>('single');

  const calc = useMemo(() => {
    const idx = OPTIONS.map((o) => o.id);
    // 两两对比矩阵 p[i][j]：认为 i 优于 j 的人数
    const p = OPTIONS.map(() => OPTIONS.map(() => 0));
    const first = OPTIONS.map(() => 0);
    const approval = OPTIONS.map(() => 0);
    BALLOTS.forEach((b) => {
      b.ranked.forEach((x, i) => {
        b.ranked.slice(i + 1).forEach((y) => {
          p[idx.indexOf(x)][idx.indexOf(y)] += b.count;
        });
      });
      first[idx.indexOf(b.ranked[0])] += b.count;
      b.ranked.slice(0, 2).forEach((x) => {
        approval[idx.indexOf(x)] += b.count;
      });
    });
    const wins = schulzeWins(p);
    const score = rule === 'single' ? first : rule === 'approval' ? approval : wins;
    const winnerIdx = score.indexOf(Math.max(...score));
    return { p, first, approval, wins, score, winnerIdx };
  }, [rule]);

  const winner = OPTIONS[calc.winnerIdx];
  const others = OPTIONS.map((_, i) => i).filter((i) => i !== calc.winnerIdx);

  const note =
    rule === 'single'
      ? `${winner.label} 获得 ${calc.first[calc.winnerIdx]} 张第一选择，是第一选择最多的选项；其余 ${TOTAL - calc.first[calc.winnerIdx]} 人把它排在首位之外。`
      : rule === 'approval'
        ? `${winner.label} 被 ${calc.approval[calc.winnerIdx]} 名参与者列入前两位认可，认可人数高于其余选项。`
        : `两两对比中，${winner.label} 对 ${OPTIONS[others[0]].label} ${calc.p[calc.winnerIdx][others[0]]}:${calc.p[others[0]][calc.winnerIdx]}、对 ${OPTIONS[others[1]].label} ${calc.p[calc.winnerIdx][others[1]]}:${calc.p[others[1]][calc.winnerIdx]}，每场对比都胜出。`;

  const items = OPTIONS.map((o, i) => ({
    label: o.label,
    value: calc.score[i],
    lead: i === calc.winnerIdx,
    note: rule === 'ranking' ? `胜 ${calc.wins[i]}/${OPTIONS.length - 1} 组对比` : undefined
  }));

  return (
    <div className="md-hero-card dg-card" aria-label="群体决策规则演示面板">
      <div className="row-between row-2 wrap">
        <Badge tone="jade" dot>
          示例演示
        </Badge>
        <Segmented<Rule>
          value={rule}
          onChange={setRule}
          ariaLabel="切换表决规则"
          options={[
            { value: 'single', label: '单选' },
            { value: 'approval', label: '批准' },
            { value: 'ranking', label: '排序' }
          ]}
        />
      </div>

      <p className="md-hero-card__title">周五晚上吃什么</p>

      <BarList
        items={items}
        tone="brand"
        showShare={false}
        formatValue={(v) => (rule === 'ranking' ? `${v} 胜` : `${v} 票`)}
      />

      <div className="md-hero-card__winner" role="status" aria-live="polite">
        <Icon name="trophy" size={18} className="brand-text" />
        <div className="stack-1">
          <div className="t-xs muted">最终选定</div>
          <div className="md-hero-card__winner-name">{winner.label}</div>
        </div>
      </div>
      <p className="md-hero-card__note">{note}</p>

      <div className="hairline" style={{ margin: 'var(--s-2) 0 0' }} />
      <div className="row-between row-2 wrap md-hero-card__foot">
        <span className="num md-hero-card__mono">
          {TOTAL} 人 · {RULE_LABEL[rule]} · winner: {winner.label}
        </span>
        <Badge tone="outline" icon="shield">
          可独立复核
        </Badge>
      </div>
      <Link href="/insights" className="md-inline-link row row-2">
        查看公开案例
        <Icon name="arrow-right" size={15} />
      </Link>
    </div>
  );
}

export function TrustStrip() {
  const { data, error, loading, reload } = useAsync(() => api.get<Overview>('/api/insights/overview'), []);
  const ready = Boolean(data && data.decisionsTotal > 0);

  if (loading) {
    return (
      <p className="md-trust t-xs muted" aria-label="统计数据加载中">
        统计数据加载中…
      </p>
    );
  }

  if (error || !ready || !data) {
    return (
      <p className="md-trust t-xs muted row row-2" style={{ gap: 8 }}>
        <span>统计数据暂不可用</span>
        <button type="button" className="dg-btn dg-btn--quiet dg-btn--sm" onClick={reload}>
          重试
        </button>
      </p>
    );
  }

  return (
    <p className="md-trust t-xs muted">
      <span className="num">已记录 {data.decisionsTotal} 个决策</span>
      <span className="dot" aria-hidden="true" />
      <span className="num">{data.participantsTotal} 人次参与</span>
      <span className="dot" aria-hidden="true" />
      <span>
        中位 <span className="num">{data.medianResolveHours}</span> 小时办结
      </span>
    </p>
  );
}

type Overview = {
  decisionsTotal: number;
  participantsTotal: number;
  medianResolveHours: number;
};
