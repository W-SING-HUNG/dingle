/**
 * /app 工作台：登录后的首页。
 * 数据：GET /api/me/overview；决策类型复用 decision/types 的 DecisionDTO。
 */
import { useMemo, useState } from 'react';
import { useAction, useAsync, useCountdown, useDocTitle } from '../lib/hooks';
import { api, errorText } from '../lib/api';
import { Link, navigate } from '../lib/router';
import { useSession } from '../lib/session';
import { fmtDate, fmtRelative } from '../lib/format';
import { toast } from '../lib/toast';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorPanel,
  Field,
  Icon,
  Input,
  Modal,
  Panel,
  Progress,
  Select,
  Skeleton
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
  title: string | null;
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

const PURPOSE_OPTIONS = [
  { id: 'dorm', label: '宿舍' },
  { id: 'family', label: '家庭' },
  { id: 'club', label: '社团' },
  { id: 'team', label: '团队' },
  { id: 'class', label: '班级' },
  { id: 'other', label: '其他' }
];

/** 按动态类型解析可跳转路由；无关联对象时返回 null */
function activityHref(a: ActivityItem): string | null {
  if (!a.refId) return null;
  if (a.refType === 'decision') return `/d/${a.refId}`;
  if (a.refType === 'space') return `/space/${a.refId}`;
  if (a.refType === 'split') return `/split/${a.refId}`;
  if (a.refType === 'schedule') return `/schedule/${a.refId}`;
  return null;
}

function activityIcon(a: ActivityItem): Parameters<typeof Icon>[0]['name'] {
  if (a.refType === 'decision') return 'list';
  if (a.refType === 'space') return 'users';
  if (a.refType === 'split') return 'wallet';
  if (a.refType === 'schedule') return 'calendar';
  return 'user';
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

/** 决策紧凑行卡：状态色条 + 标题方法 + 截止与参与进度，整卡可点 */
function DecisionRow({ d, status }: { d: DecisionDTO; status: 'pending' | 'open' }) {
  const countdown = useCountdown(d.deadline);
  const soon = Boolean(d.deadline) && countdown.text !== null && !countdown.text.includes('天');
  return (
    <Link href={`/d/${d.id}`} className="ws-drow">
      <span className="ws-drow__bar" data-status={status} aria-hidden="true" />
      <div className="ws-drow__main">
        <div className="ws-drow__top">
          <span className="ws-drow__title clamp-2">{d.title}</span>
          <Badge tone="outline">{METHOD_META[d.method]?.label || '决策'}</Badge>
        </div>
        <div className="ws-drow__meta">
          <span className="truncate">{d.spaceName || '独立决策'}</span>
          <span className="ws-drow__dot" aria-hidden="true" />
          {d.deadline ? (
            soon ? (
              <span className="ws-drow__deadline">
                <Icon name="clock" size={13} />
                <span className="num">剩 {countdown.text}</span>
              </span>
            ) : (
              <span>截止 {fmtDate(d.deadline)}</span>
            )
          ) : (
            <span>不限截止时间</span>
          )}
          <span className="ws-drow__dot" aria-hidden="true" />
          <span className="num">
            {d.votedCount}/{d.participantCount} 已投
          </span>
        </div>
      </div>
      <div className="ws-drow__side">
        <span className="ws-drow__status" data-status={status}>
          {status === 'pending' ? '待投票' : '进行中'}
        </span>
        <Progress thin value={d.participationPct} label="参与进度" />
        <Icon name="chevron-right" size={16} className="ws-drow__chevron" />
      </div>
    </Link>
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
  const [spaceModal, setSpaceModal] = useState<'create' | 'join' | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPurpose, setDraftPurpose] = useState('dorm');
  const [draftCode, setDraftCode] = useState('');

  const overview = useAsync<Overview>(() => api.get('/api/me/overview'), [], {
    enabled: Boolean(user)
  });

  const createAction = useAction(async () => {
    const name = draftName.trim();
    if (name.length < 2 || name.length > 30) {
      toast.error('空间名称需为 2–30 个字');
      return;
    }
    const res = await api.post<{ space: SpaceItem }>('/api/spaces', { name, purpose: draftPurpose });
    toast.success('空间已创建');
    setSpaceModal(null);
    setDraftName('');
    overview.reload();
    navigate(`/space/${res.space.id}`);
  });

  const joinAction = useAction(async () => {
    const code = draftCode.trim();
    if (!code) {
      toast.error('请填写邀请码');
      return;
    }
    await api.post('/api/spaces/join', { code });
    toast.success('已加入空间');
    setSpaceModal(null);
    setDraftCode('');
    overview.reload();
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

  const kpis = [
    {
      key: 'pending',
      label: '待我投票',
      value: pending.length,
      hint: '等你参与表决',
      active: statusFilter === 'pending',
      onClick: () => setStatusFilter('pending'),
      tone: pending.length > 0 ? ('brand' as const) : undefined
    },
    {
      key: 'open',
      label: '进行中',
      value: open.length,
      hint: '已投票的决策',
      active: statusFilter === 'open',
      onClick: () => setStatusFilter('open')
    },
    { key: 'spaces', label: '我的空间', value: spaces.length, hint: '群体共同事项' },
    { key: 'votes', label: '累计投票', value: o.stats.votesCast, hint: '已投出的票数', unit: '张' }
  ];

  const filterCount = (v: StatusFilter) =>
    v === 'pending' ? pending.length : v === 'open' ? open.length : pending.length + open.length;

  return (
    <div className="page ws-page">
      {/* 页头行 */}
      <section className="ws-hero">
        <div className="stack-2">
          <div className="eyebrow">工作台</div>
          <h1 className="ws-hero__title">
            {greeting()}，{user.name}
          </h1>
          <p className="ws-hero__sub">
            今天 {fmtDate(new Date().toISOString())}
            {pending.length > 0 ? ` · ${pending.length} 个决策待你投票` : ' · 暂无待投票的决策'}
          </p>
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

      {/* KPI 统计带 */}
      <section className="ws-kpis">
        {kpis.map((k) => (
          <Card
            key={k.key}
            padSm
            className={`ws-kpi${k.active ? ' is-active' : ''}`}
            onClick={k.onClick}
            as={k.onClick ? 'button' : 'div'}
          >
            <span className="ws-kpi__label">{k.label}</span>
            <span className="ws-kpi__value" data-tone={k.tone}>
              <span className="num">{k.value}</span>
              {k.unit ? <span className="ws-kpi__unit">{k.unit}</span> : null}
            </span>
            <span className="ws-kpi__hint">{k.hint}</span>
          </Card>
        ))}
      </section>

      <div className="ws-layout">
        {/* 主区：我的决策 */}
        <section className="ws-main">
          <div className="ws-toolbar">
            <div className="row row-2 wrap" role="group" aria-label="按状态筛选决策">
              {FILTER_OPTIONS.map((opt) => (
                <Chip
                  key={opt.value}
                  active={statusFilter === opt.value}
                  onClick={() => setStatusFilter(opt.value)}
                >
                  {opt.label}
                  <span className="num ws-chip__count">{filterCount(opt.value)}</span>
                </Chip>
              ))}
            </div>
            <label className="row row-2 nowrap" style={{ gap: 8 }} htmlFor="home-sort">
              <span className="t-xs muted nowrap">排序</span>
              <Select
                id="home-sort"
                aria-label="排序方式"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
              >
                <option value="newest">最新创建</option>
                <option value="deadline">截止最近</option>
              </Select>
            </label>
          </div>

          {decisionsEmpty ? (
            <Card>
              <EmptyState
                icon="inbox"
                title="当前没有需要你投票的决策"
                desc="发起新决策并把链接发给群体，参与者投票后会集中展示在这里。"
                action={
                  <Link href="/new">
                    <Button size="sm" variant="primary" icon="plus">
                      发起新决策
                    </Button>
                  </Link>
                }
              />
            </Card>
          ) : (
            <div className="ws-list">
              {pending.map((d) => (
                <DecisionRow key={d.id} d={d} status="pending" />
              ))}
              {open.map((d) => (
                <DecisionRow key={d.id} d={d} status="open" />
              ))}
            </div>
          )}
        </section>

        {/* 右栏：我的空间 + 最近动态 */}
        <aside className="ws-side">
          <Panel className="ws-side__panel">
            <div className="ws-side__head">
              <h2 className="ws-side__title">我的空间</h2>
            </div>
            {spaces.length > 0 ? (
              <div className="ws-space-list">
                {spaces.map((s) => (
                  <Link key={s.id} href={`/space/${s.id}`} className="ws-space-row">
                    <span className="ws-space-row__icon" aria-hidden="true">
                      <Icon name="users" size={16} />
                    </span>
                    <span className="grow">
                      <span className="ws-space-row__name">{s.name}</span>
                      <span className="ws-space-row__sub">
                        <span className="num">{s.memberCount}</span> 人 ·{' '}
                        <span className="num">{s.openDecisionCount}</span> 个进行中
                      </span>
                    </span>
                    <Icon name="chevron-right" size={16} className="ws-drow__chevron" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="ws-side__empty">还没有加入空间，凭邀请码加入即可。</div>
            )}
            <div className="ws-side__actions">
              <Button variant="secondary" size="sm" icon="plus" onClick={() => setSpaceModal('create')}>
                新建空间
              </Button>
              <Button variant="secondary" size="sm" icon="key" onClick={() => setSpaceModal('join')}>
                加入空间
              </Button>
            </div>
          </Panel>

          <Panel className="ws-side__panel">
            <div className="ws-side__head">
              <h2 className="ws-side__title">最近动态</h2>
            </div>
            {activity.length > 0 ? (
              <div className="ws-activity">
                {activity.map((a) => {
                  const href = activityHref(a);
                  const body = a.title ? `${a.label}「${a.title}」` : a.label;
                  const inner = (
                    <>
                      <span className="ws-activity__icon" aria-hidden="true">
                        <Icon name={activityIcon(a)} size={15} />
                      </span>
                      <span className="ws-activity__body">
                        <span className="ws-activity__label">{body}</span>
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
          </Panel>
        </aside>
      </div>

      {/* 新建空间弹窗 */}
      <Modal
        open={spaceModal === 'create'}
        title="新建空间"
        onClose={() => !createAction.pending && setSpaceModal(null)}
        footer={
          <>
            <Button variant="ghost" disabled={createAction.pending} onClick={() => setSpaceModal(null)}>
              取消
            </Button>
            <Button variant="primary" loading={createAction.pending} onClick={() => void createAction.run()}>
              创建空间
            </Button>
          </>
        }
      >
        <div className="stack-3">
          <Field label="空间名称" required hint="2–30 个字">
            <Input
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={30}
              placeholder="比如：302 宿舍"
              aria-label="空间名称"
            />
          </Field>
          <Field label="空间用途" required>
            <Select
              value={draftPurpose}
              onChange={(e) => setDraftPurpose(e.target.value)}
              aria-label="空间用途"
            >
              {PURPOSE_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>

      {/* 加入空间弹窗 */}
      <Modal
        open={spaceModal === 'join'}
        title="加入空间"
        onClose={() => !joinAction.pending && setSpaceModal(null)}
        footer={
          <>
            <Button variant="ghost" disabled={joinAction.pending} onClick={() => setSpaceModal(null)}>
              取消
            </Button>
            <Button variant="primary" loading={joinAction.pending} onClick={() => void joinAction.run()}>
              加入空间
            </Button>
          </>
        }
      >
        <Field label="邀请码" required hint="向空间发起人索取邀请码">
          <Input
            value={draftCode}
            onChange={(e) => setDraftCode(e.target.value)}
            maxLength={40}
            placeholder="输入邀请码"
            aria-label="邀请码"
          />
        </Field>
      </Modal>
    </div>
  );
}
