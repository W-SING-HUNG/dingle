/**
 * 首屏决策卡 + 信任条：数据来自 /api/insights/*。
 * 仅展示接口返回的真实数据；加载中显示骨架占位，失败显示提示与重试入口，不使用编造的兜底数字。
 */
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { Link } from '../../lib/router';
import { Icon } from '../../ui/Icon';
import { Badge, Button, Panel, Skeleton } from '../../ui';

type ShowcaseItem = {
  id: string;
  title: string;
  method: string;
  methodLabel: string;
  voted: number;
  winnerLabel: string | null;
  participantCount: number;
  closedAt: string | null;
  explanation: string[];
};

type Overview = {
  decisionsTotal: number;
  participantsTotal: number;
  medianResolveHours: number;
};

export function HeroDemo() {
  const { data, error, loading, reload } = useAsync(
    () => api.get<{ items: ShowcaseItem[] }>('/api/insights/showcase'),
    []
  );
  const item = data?.items?.[0] ?? null;

  if (loading) {
    return (
      <div className="md-hero-card dg-card" aria-label="已结束的公开决策">
        <Skeleton lines={4} />
      </div>
    );
  }

  if (error) {
    return (
      <Panel>
        <div className="stack-2">
          <strong>公开决策加载失败</strong>
          <span className="t-sm muted">请检查网络后重试。</span>
          <Button size="sm" variant="secondary" icon="refresh" onClick={reload}>
            重试
          </Button>
        </div>
      </Panel>
    );
  }

  if (!item) {
    return (
      <div className="md-hero-card dg-card" aria-label="已结束的公开决策">
        <div className="stack-2">
          <strong>暂无已结束的公开决策</strong>
          <span className="t-sm muted">创建决策并结束后，公开的决策将在此展示。</span>
          <Link href="/new">
            <Button size="sm" variant="primary" icon="plus">
              发起决策
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="md-hero-card dg-card" aria-label="已结束的公开决策">
      <div className="row-between row-2 wrap">
        <div className="row row-2">
          <Badge tone="jade">已定下来</Badge>
          <Badge tone="outline">{item.methodLabel}</Badge>
        </div>
      </div>

      <p className="md-hero-card__title">{item.title}</p>

      <div className="md-hero-card__winner">
        <Icon name="trophy" size={18} className="brand-text" />
        <div className="stack-1">
          <div className="t-xs muted">胜者</div>
          <div className="md-hero-card__winner-name">{item.winnerLabel ?? '未决出'}</div>
        </div>
        <div className="grow" />
        <div className="stack-1" style={{ textAlign: 'right' }}>
          <div className="t-xs muted">参与</div>
          <div className="num md-hero-card__meta">{item.participantCount} 人</div>
        </div>
      </div>

      {item.explanation?.length ? <p className="md-hero-card__note">{item.explanation[0]}</p> : null}

      <div className="hairline" style={{ margin: 'var(--s-4) 0' }} />
      <Link href="/insights" className="md-inline-link row row-2">
        查看更多公开案例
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
        <Button size="sm" variant="quiet" icon="refresh" onClick={reload}>
          重试
        </Button>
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
        中位 <span className="num">{data.medianResolveHours}</span> 小时定下来
      </span>
    </p>
  );
}
