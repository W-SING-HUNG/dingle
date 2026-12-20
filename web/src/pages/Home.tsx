/**
 * /app 工作台：登录后的首页。
 * 数据：GET /api/me/overview；决策类型复用 decision/types 的 DecisionDTO。
 */
import { useMemo, useState } from 'react';
import { useAsync, useCountdown, useDocTitle } from '../lib/hooks';
import { api, errorText } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useSession } from '../lib/session';
import { fmtRelative } from '../lib/format';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorPanel,
  Icon,
  Progress,
  Skeleton,
  Stat,
  Turnout
} from '../ui';
import { METHOD_META } from './decision/meta';
import type { DecisionDTO } from './decision/types';
import './workspace.css';

type SpaceItem = {
  id: string;
  name: string;
  purposeLabel: string;
  memberCount: number;
  openDecisionCount: number;
};

type ActivityItem = {
  id: number;
  kind: string;
  label: string;
  refType: string | null;
  refId: string | null;
  at: string;
};

type Overview = {
  openDecisions: DecisionDTO[];
  pendingDecisions: DecisionDTO[];
  recentSpaces: SpaceItem[];
  stats: {
    decisionsCreated: number;
    votesCast: number;
    spaces: number;
    avgResolveHours: number;
  };
  activity: ActivityItem[];
};

type StatusFilter = 'all' | 'pending' | 'open';
type SortKey = 'newest' | 'deadline';

/** 结果一句话：胜者名 / 并列 / 表决是否通过 */
function winnerLabel(d: DecisionDTO): string | null {
  if (!d.result) return null;
  const r = d.result;
  const voted = r.counts?.voted ?? d.votedCount ?? 0;
  if (d.method === 'yes_no') {
    if (r.passed === true) return '表决通过';
    if (r.passed === false) return '未通过';
  }
  const labelOf = (id: string) => d.options?.find((o) => o.id === id)?.label;
  if (r.winner) {
    const label = labelOf(r.winner);
    return label ? `胜者：${label}` : '已出结果';
  }
  if (Array.isArray(r.winners) && r.winners.length && voted > 0) {
    const labels = r.winners.map(labelOf).filter((v): v is string => Boolean(v));
    if (labels.length) {
      return labels.length > 1 ? `并列：${labels.join('、')}` : `胜者：${labels[0]}`;
    }
  }
  return null;
}

const KIND_LABEL: Record<string, string> = {
  'user.login': '登录了账号',
  'user.register': '注册了账号'
};

/** 按动态类型解析可跳转路由；无关联对象时返回 null */
function activityHref(a: ActivityItem): string | null {
  if (!a.refId) return null;
  if (a.refType === 'decision') return `/d/${a.refId}`;
  if (a.refType === 'space') return `/space/${a.refId}`;
  if (a.refType === 'split') return `/split/${a.refId}`;
  if (a.refType === 'schedule') return `/schedule/${a.refId}`;
  return null;
}

/** 按当前时段返回问候语 */
function greeting(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return '早上好';
  if (h >= 11 && h < 14) return '中午好';
  if (h >= 14 && h < 18) return '下午好';
  return '晚上好';
}

/** 工作台首屏快捷入口：发起决策、公平分配、排班 */
function QuickEntries() {
  const entries = [
    {
      href: '/new',
      icon: 'plus' as const,
      title: '发起决策',
      desc: '确定就餐、出行等事项，通过链接收集参与者选票。'
    },
    {
      href: '/split',
      icon: 'scale' as const,
      title: '公平分配',
      desc: '完成 AA、房租与物品分配的精确分摊。'
    },
    {
      href: '/schedule',
      icon: 'calendar' as const,
      title: '排班',
      desc: '轮流值班与排班，生成均衡清晰的班表。'
    }
  ];
  return (
    <div className="ws-entries">
      {entries.map((e) => (
        <Link key={e.href} href={e.href} className="ws-entry">
          <span className="ws-entry__icon">
            <Icon name={e.icon} size={20} />
          </span>
          <span className="stack-1">
            <span className="ws-entry__title">{e.title}</span>
            <span className="ws-entry__desc">{e.desc}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

/** 待投票决策卡片：展示方法、所属空间与截止倒计时 */
function PendingCard({ d }: { d: DecisionDTO }) {
  const countdown = useCountdown(d.deadline);
  return (
    <Card hover className="ws-dcard">
      <div className="ws-dcard__top">
        <div className="grow">
          <Link href={`/d/${d.id}`} className="ws-dcard__title clamp-2">
            {d.title}
          </Link>
          <div className="ws-dcard__meta">
            <Badge tone="brand">{METHOD_META[d.method]?.label || '决策'}</Badge>
            {d.spaceName ? <span className="t-xs muted">{d.spaceName}</span> : null}
            {countdown.text ? (
              <span className="t-xs muted row row-2 nowrap">
                <Icon name="clock" size={13} />
                <span className="num">剩 {countdown.text}</span>
              </span>
            ) : null}
          </div>
        </div>
      </div>
      <div className="ws-dcard__foot">
        <Turnout voted={d.votedCount} total={d.participantCount} label="参与率" />
        <Button variant="primary" size="sm" iconRight="arrow-right" onClick={() => navigate(`/d/${d.id}`)}>
          参与投票
        </Button>
      </div>
    </Card>
  );
}

/** 进行中决策卡片：展示参与进度、截止时间与胜者结论 */
function OpenCard({ d }: { d: DecisionDTO }) {
  const countdown = useCountdown(d.deadline);
  const winner = winnerLabel(d);
  return (
    <Card hover className="ws-dcard">
      <div className="ws-dcard__top">
        <div className="grow">
          <Link href={`/d/${d.id}`} className="ws-dcard__title clamp-2">
            {d.title}
          </Link>
          <div className="ws-dcard__meta">
            <Badge tone="outline">{METHOD_META[d.method]?.label || '决策'}</Badge>
            {d.spaceName ? <span className="t-xs muted">{d.spaceName}</span> : null}
          </div>
        </div>
      </div>
      <div className="stack-2">
        <Progress thin value={d.participationPct} />
        <div className="row-between t-xs">
          <span className="muted">
            参与{' '}
            <span className="num">
              {d.votedCount}/{d.participantCount}
            </span>
          </span>
          {countdown.text ? (
            <span className="muted nowrap">
              <span className="num">{countdown.text}</span> 后截止
            </span>
          ) : (
            <span className="muted">不限截止时间</span>
          )}
        </div>
      </div>
      <div className="ws-dcard__foot">
        {winner ? (
          <span className="t-sm jade-text">{winner}</span>
        ) : (
          <span className="muted t-sm">进行中</span>
        )}
        <Link href={`/d/${d.id}`} className="ws-dcard__link">
          查看 <Icon name="chevron-right" size={14} />
        </Link>
      </div>
    </Card>
  );
}

const FILTER_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'pending', label: '待我投票' },
  { value: 'open', label: '进行中' }
];

export default function Home() {
  useDocTitle('工作台');
  const { user, loading: sessionLoading } = useSession();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const overview = useAsync<Overview>(() => api.get('/api/me/overview'), [], {
    enabled: Boolean(user)
  });

  const visible = useMemo(() => {
    const pendingAll = overview.data?.pendingDecisions || [];
    const openAll = overview.data?.openDecisions || [];
    const pending = statusFilter === 'open' ? [] : pendingAll;
    const open = statusFilter === 'pending' ? [] : openAll;
    const sorter =
      sortBy === 'deadline'
        ? (a: DecisionDTO, b: DecisionDTO) => {
            const ta = a.deadline ? Date.parse(a.deadline) : Number.POSITIVE_INFINITY;
            const tb = b.deadline ? Date.parse(b.deadline) : Number.POSITIVE_INFINITY;
            return ta - tb;
          }
        : (a: DecisionDTO, b: DecisionDTO) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return { pending: [...pending].sort(sorter), open: [...open].sort(sorter) };
  }, [overview.data, statusFilter, sortBy]);

  if (sessionLoading) {
    return (
      <div className="page ws-page">
        <div className="dg-loading-page">
          <div className="dg-spinner" aria-label="正在加载" />
        </div>
      </div>
    );
  }

  /* 未登录：不报错，给引导 + 直接可用的入口 */
  if (!user) {
    return (
      <div className="page ws-page">
        <section className="ws-hero">
          <div>
            <div className="eyebrow">工作台</div>
            <h1 className="ws-hero__title">登录后同步你的空间与决策</h1>
            <p className="ws-hero__sub">
              未登录可查看公开洞察；发起决策、投票与分配需注册身份，以保留参与记录。
            </p>
          </div>
          <div className="ws-hero__actions">
            <Button
              variant="primary"
              icon="login"
              onClick={() => navigate(`/login?next=${encodeURIComponent('/app')}`)}
            >
              登录 / 注册
            </Button>
            <Link href="/insights">
              <Button variant="ghost" icon="bar-chart">
                查看洞察
              </Button>
            </Link>
          </div>
        </section>
        <section className="ws-section">
          <QuickEntries />
        </section>
      </div>
    );
  }

  if (overview.loading) {
    return (
      <div className="page ws-page">
        <div className="stack-4">
          <Skeleton lines={2} />
          <Skeleton lines={3} />
          <Skeleton lines={3} />
        </div>
      </div>
    );
  }

  if (overview.error) {
    return (
      <div className="page ws-page">
        <ErrorPanel
          title="工作台数据读取失败"
          desc={errorText(overview.error)}
          onRetry={() => overview.reload()}
        />
      </div>
    );
  }

  const o = overview.data;
  if (!o) return null;

  const spaces = o.recentSpaces || [];
  const activity = o.activity || [];
  const pending = visible.pending;
  const open = visible.open;
  const decisionsEmpty = pending.length === 0 && open.length === 0;
  const isEmpty = decisionsEmpty && spaces.length === 0;

  const summary = pending.length
    ? `${pending.length} 个决策待投票`
    : open.length
      ? `${open.length} 个决策进行中`
      : '暂无进行中的决策';

  return (
    <div className="page ws-page">
      {/* 欢迎区 */}
      <section className="ws-hero">
        <div>
          <div className="eyebrow">工作台</div>
          <h1 className="ws-hero__title">
            {greeting()}，{user.name}
          </h1>
          <p className="ws-hero__sub">{summary}。</p>
        </div>
        <div className="ws-hero__actions">
          <Link href="/new">
            <Button variant="primary" icon="plus">
              发起决策
            </Button>
          </Link>
          <Link href="/split">
            <Button variant="secondary" icon="scale">
              公平分配
            </Button>
          </Link>
          <Link href="/schedule">
            <Button variant="secondary" icon="calendar">
              排班
            </Button>
          </Link>
        </div>
      </section>

      {isEmpty ? (
        <section className="ws-section">
          <Card>
            <EmptyState
              icon="inbox"
              title="暂无决策，可从常用事项开始"
              desc="将链接发送至群体，参与者投票后生成可核对的结果。"
              action={
                <Link href="/new">
                  <Button size="sm" variant="primary" icon="plus">
                    发起决策
                  </Button>
                </Link>
              }
            />
          </Card>
          <div className="ws-section">
            <QuickEntries />
          </div>
        </section>
      ) : (
        <>
          {/* 筛选与排序 */}
          <section className="ws-section">
            <div className="row-between wrap" style={{ gap: 12 }}>
              <div className="row row-2 wrap" role="group" aria-label="按状态筛选决策">
                {FILTER_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.value}
                    active={statusFilter === opt.value}
                    onClick={() => setStatusFilter(opt.value)}
                  >
                    {opt.label}
                  </Chip>
                ))}
              </div>
              <label className="row row-2 nowrap" style={{ gap: 8 }}>
                <span className="t-xs muted nowrap">排序</span>
                <select
                  aria-label="排序方式"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="dg-select"
                >
                  <option value="newest">最新创建</option>
                  <option value="deadline">截止最近</option>
                </select>
              </label>
            </div>
          </section>

          {/* 待我投票：最优先 */}
          {pending.length > 0 && (
            <section className="ws-section">
              <div className="ws-section__head">
                <h2 className="ws-section__title">待我投票</h2>
                <span className="ws-section__hint">待投票决策，投票后移至进行中列表</span>
              </div>
              <div className="ws-list">
                {pending.map((d) => (
                  <PendingCard key={d.id} d={d} />
                ))}
              </div>
            </section>
          )}

          {/* 进行中 */}
          <section className="ws-section">
            <div className="ws-section__head">
              <h2 className="ws-section__title">进行中</h2>
              {open.length === 0 ? <span className="ws-section__hint">暂无进行中的决策</span> : null}
            </div>
            {open.length > 0 ? (
              <div className="ws-grid">
                {open.map((d) => (
                  <OpenCard key={d.id} d={d} />
                ))}
              </div>
            ) : (
              <Card>
                <EmptyState
                  icon="list"
                  title={decisionsEmpty ? '当前筛选下没有决策' : '暂无进行中的决策'}
                  desc={
                    decisionsEmpty
                      ? '换个筛选条件看看，或发起新决策。'
                      : '可发起新决策，或从所属空间查看历史记录。'
                  }
                  action={
                    statusFilter !== 'all' ? (
                      <Button size="sm" variant="ghost" onClick={() => setStatusFilter('all')}>
                        清除筛选
                      </Button>
                    ) : (
                      <Link href="/new">
                        <Button size="sm" variant="primary" icon="plus">
                          发起决策
                        </Button>
                      </Link>
                    )
                  }
                />
              </Card>
            )}
          </section>

          {/* 我的空间 */}
          <section className="ws-section">
            <div className="ws-section__head">
              <h2 className="ws-section__title">我的空间</h2>
              <span className="ws-section__hint">集中管理宿舍、家庭、社团、团队的空间</span>
            </div>
            {spaces.length > 0 ? (
              <div className="ws-grid ws-grid--2">
                {spaces.map((s) => (
                  <Card key={s.id} hover className="ws-dcard">
                    <div className="ws-dcard__top">
                      <div className="grow">
                        <Link href={`/space/${s.id}`} className="ws-dcard__title">
                          {s.name}
                        </Link>
                        <div className="ws-dcard__meta">
                          <Badge tone="outline">{s.purposeLabel}</Badge>
                        </div>
                      </div>
                    </div>
                    <div className="ws-dcard__foot">
                      <span className="t-xs muted">
                        <span className="num">{s.memberCount}</span> 人 ·{' '}
                        <span className="num">{s.openDecisionCount}</span> 个进行中
                      </span>
                      <Link href={`/space/${s.id}`} className="ws-dcard__link">
                        进入 <Icon name="chevron-right" size={14} />
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <EmptyState
                  icon="users"
                  title="还没有加入空间"
                  desc="空间集中管理群体的决策、分配与排班；凭邀请码加入。"
                  action={
                    <Link href="/new">
                      <Button size="sm" variant="primary" icon="plus">
                        发起决策
                      </Button>
                    </Link>
                  }
                />
              </Card>
            )}
          </section>

          {/* 数字卡 */}
          <section className="ws-section">
            <div className="ws-stats">
              <Card padSm>
                <Stat label="我创建的决策" value={o.stats.decisionsCreated} unit="个" />
              </Card>
              <Card padSm>
                <Stat label="投出的票" value={o.stats.votesCast} unit="张" />
              </Card>
              <Card padSm>
                <Stat label="加入的空间" value={o.stats.spaces} unit="个" />
              </Card>
              <Card padSm>
                <Stat
                  label="平均办结耗时"
                  value={o.stats.avgResolveHours ? o.stats.avgResolveHours : '—'}
                  unit={o.stats.avgResolveHours ? '小时' : ''}
                  hint={o.stats.avgResolveHours ? '从发起到办结' : '暂无已结束决策'}
                />
              </Card>
            </div>
          </section>

          {/* 动态 */}
          <section className="ws-section">
            <div className="ws-section__head">
              <h2 className="ws-section__title">最近动态</h2>
            </div>
            <Card padSm>
              {activity.length > 0 ? (
                <div className="ws-activity">
                  {activity.map((a) => {
                    const href = activityHref(a);
                    const inner = (
                      <>
                        <span className="dot" aria-hidden="true" />
                        <span className="ws-activity__body">
                          <span className="ws-activity__label">{KIND_LABEL[a.kind] || a.label}</span>
                        </span>
                        <span className="ws-activity__time">{fmtRelative(a.at)}</span>
                      </>
                    );
                    return href ? (
                      <Link key={a.id} href={href} className="ws-activity__item">
                        {inner}
                      </Link>
                    ) : (
                      <div key={a.id} className="ws-activity__item">
                        {inner}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState icon="clock" title="暂无动态" desc="参与的决策与加入的空间将在此展示。" />
              )}
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
