/**
 * /me 我的：资料、我的空间与决策、分账与排班、账号设置。
 * 数据：GET /api/me/overview、GET /api/splits、GET /api/schedules。
 */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useAction, useAsync, useDocTitle } from '../lib/hooks';
import { api, errorText } from '../lib/api';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';
import { fmtDate, fmtDuration, fmtRelative } from '../lib/format';
import { toast } from '../lib/toast';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorPanel,
  Field,
  Icon,
  Input,
  Modal,
  Panel,
  Skeleton,
  Tabs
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

type SplitItem = {
  id: string;
  kind: string;
  kindLabel: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

type ScheduleItem = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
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
};

type TabKey = 'spaces' | 'tools' | 'settings';

/** 我的决策紧凑行卡 */
function DecisionRow({ d, pending }: { d: DecisionDTO; pending: boolean }) {
  return (
    <Link href={`/d/${d.id}`} className="ws-drow">
      <span className="ws-drow__bar" data-status={pending ? 'pending' : 'open'} aria-hidden="true" />
      <div className="ws-drow__main">
        <div className="ws-drow__top">
          <span className="ws-drow__title clamp-2">{d.title}</span>
          <Badge tone="outline">{METHOD_META[d.method]?.label || '决策'}</Badge>
        </div>
        <div className="ws-drow__meta">
          {d.deadline ? <span>截止 {fmtDate(d.deadline)}</span> : <span>不限截止时间</span>}
          <span className="ws-drow__dot" aria-hidden="true" />
          <span className="num">
            {d.votedCount}/{d.participantCount} 已投
          </span>
        </div>
      </div>
      <div className="ws-drow__side">
        <span className="ws-drow__status" data-status={pending ? 'pending' : 'open'}>
          {pending ? '待投票' : '进行中'}
        </span>
        <Icon name="chevron-right" size={16} className="ws-drow__chevron" />
      </div>
    </Link>
  );
}

export default function Account() {
  useDocTitle('我的');
  const { user, logout, refresh } = useSession();
  const [tab, setTab] = useState<TabKey>('spaces');

  const overview = useAsync<Overview>(() => api.get('/api/me/overview'), [], { enabled: Boolean(user) });
  const splitsRes = useAsync<{ items: SplitItem[] }>(() => api.get('/api/splits'), [], {
    enabled: Boolean(user)
  });
  const schedulesRes = useAsync<{ items: ScheduleItem[] }>(() => api.get('/api/schedules'), [], {
    enabled: Boolean(user)
  });

  const [draftName, setDraftName] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const nameAction = useAction(async () => {
    const name = draftName.trim();
    if (name.length < 2 || name.length > 30) {
      toast.error('姓名需为 2–30 个字');
      return;
    }
    const res = await api.patch<{ user: { name: string } }>('/api/me/name', { name });
    toast.success('姓名已更新');
    setDraftName('');
    await refresh();
    return res;
  });

  const passwordAction = useAction(async () => {
    if (newPassword.length < 8) {
      toast.error('新密码至少 8 位');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('两次输入的新密码不一致');
      return;
    }
    await api.patch('/api/me/password', { oldPassword, newPassword });
    toast.success('密码已更新');
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
  });

  const deleteAction = useAction(async () => {
    await api.del('/api/me');
    toast.success('账号已注销');
    await logout();
  });

  const logoutAction = useAction(async () => {
    await logout();
  });

  if (!user) return null;

  const o = overview.data;
  const splits = splitsRes.data?.items || [];
  const schedules = schedulesRes.data?.items || [];
  const decisions = [...(o?.pendingDecisions || []), ...(o?.openDecisions || [])];
  const spaces = o?.recentSpaces || [];

  const statCards = o?.stats
    ? [
        { label: '我的空间', value: o.stats.spaces, hint: '已加入的群体' },
        { label: '我创建的决策', value: o.stats.decisionsCreated, hint: '发起过的事项' },
        { label: '已投出的票', value: o.stats.votesCast, hint: '参与过的表决' },
        { label: '平均办结耗时', value: fmtDuration(o.stats.avgResolveHours), hint: '从发起到办结' }
      ]
    : [];

  const toolCards = [
    { label: '分账方案', value: splits.length, hint: 'AA / 房租 / 物品分配' },
    { label: '排班方案', value: schedules.length, hint: '轮流值班与排班' },
    {
      label: '最近更新',
      value: fmtRelative(
        [splits[0]?.updatedAt, schedules[0]?.updatedAt].filter(Boolean).sort((a, b) => (a! > b! ? -1 : 1))[0]
      ),
      hint: '分账与排班中最新改动'
    }
  ];

  const panels: Record<TabKey, ReactNode> = {
    spaces: (
      <div className="stack-4">
        <div className="ws-kpis">
          {statCards.map((k) => (
            <Card key={k.label} padSm className="ws-kpi">
              <span className="ws-kpi__label">{k.label}</span>
              <span className="ws-kpi__value">
                <span className="num">{k.value}</span>
              </span>
              <span className="ws-kpi__hint">{k.hint}</span>
            </Card>
          ))}
        </div>

        <Panel className="ws-side__panel">
          <div className="ws-side__head">
            <h2 className="ws-side__title">我的空间</h2>
            <span className="t-xs muted">{spaces.length} 个</span>
          </div>
          {spaces.length > 0 ? (
            <div className="ws-space-list">
              {spaces.map((s: SpaceItem) => (
                <Link key={s.id} href={`/space/${s.id}`} className="ws-space-row">
                  <span className="ws-space-row__icon" aria-hidden="true">
                    <Icon name="users" size={16} />
                  </span>
                  <span className="grow">
                    <span className="ws-space-row__name">{s.name}</span>
                    <span className="ws-space-row__sub">
                      {s.purposeLabel} · <span className="num">{s.memberCount}</span> 人 ·{' '}
                      <span className="num">{s.openDecisionCount}</span> 个进行中
                    </span>
                  </span>
                  <Icon name="chevron-right" size={16} className="ws-drow__chevron" />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="users"
              title="还没有加入空间"
              desc="凭邀请码加入同学的空间，即可在这里查看共同事项。"
            />
          )}
        </Panel>

        <Panel className="ws-side__panel">
          <div className="ws-side__head">
            <h2 className="ws-side__title">我的决策</h2>
            <span className="t-xs muted">{decisions.length} 个</span>
          </div>
          {decisions.length > 0 ? (
            <div className="ws-list">
              {decisions.map((d) => (
                <DecisionRow
                  key={d.id}
                  d={d}
                  pending={Boolean(d.myParticipant && !d.myParticipant.hasVoted)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon="inbox"
              title="当前没有相关决策"
              desc="发起新决策并把链接分享给群体，投票事项会集中展示在这里。"
            />
          )}
        </Panel>
      </div>
    ),
    tools: (
      <div className="stack-4">
        <div className="ws-kpis">
          {toolCards.map((k) => (
            <Card key={k.label} padSm className="ws-kpi">
              <span className="ws-kpi__label">{k.label}</span>
              <span className="ws-kpi__value">
                <span className="num">{k.value}</span>
              </span>
              <span className="ws-kpi__hint">{k.hint}</span>
            </Card>
          ))}
        </div>

        <Panel className="ws-side__panel">
          <div className="ws-side__head">
            <h2 className="ws-side__title">我的分账</h2>
            <span className="t-xs muted">{splits.length} 套</span>
          </div>
          {splits.length > 0 ? (
            <div className="ws-list">
              {splits.map((s) => (
                <Link key={s.id} href={`/split/${s.id}`} className="ws-drow">
                  <span className="ws-drow__main">
                    <span className="ws-drow__title clamp-2">{s.title}</span>
                    <span className="ws-drow__meta">
                      <Badge tone="outline">{s.kindLabel}</Badge>
                      <span className="ws-drow__dot" aria-hidden="true" />
                      <span>创建于 {fmtDate(s.createdAt)}</span>
                    </span>
                  </span>
                  <Icon name="chevron-right" size={16} className="ws-drow__chevron" />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="scale"
              title="还没有分账方案"
              desc="记录共同支出与分摊，自动算出每人应付、最少转账笔数。"
              action={
                <Link href="/split">
                  <Button size="sm" variant="primary" icon="scale">
                    去做分账
                  </Button>
                </Link>
              }
            />
          )}
        </Panel>

        <Panel className="ws-side__panel">
          <div className="ws-side__head">
            <h2 className="ws-side__title">我的排班</h2>
            <span className="t-xs muted">{schedules.length} 套</span>
          </div>
          {schedules.length > 0 ? (
            <div className="ws-list">
              {schedules.map((s) => (
                <Link key={s.id} href={`/schedule/${s.id}`} className="ws-drow">
                  <span className="ws-drow__main">
                    <span className="ws-drow__title clamp-2">{s.title}</span>
                    <span className="ws-drow__meta">
                      <span>创建于 {fmtDate(s.createdAt)}</span>
                    </span>
                  </span>
                  <Icon name="chevron-right" size={16} className="ws-drow__chevron" />
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon="calendar"
              title="还没有排班方案"
              desc="录入成员与班次偏好，生成负载均衡、顺序清晰的班表。"
              action={
                <Link href="/schedule">
                  <Button size="sm" variant="primary" icon="calendar">
                    去做排班
                  </Button>
                </Link>
              }
            />
          )}
        </Panel>
      </div>
    ),
    settings: (
      <div className="stack-4">
        <Panel className="ws-side__panel">
          <div className="ws-side__head">
            <h2 className="ws-side__title">个人信息</h2>
          </div>
          <div className="row row-3" style={{ gap: 20 }}>
            <Avatar name={user.name} avatar={user.avatar} size="lg" />
            <div className="grow stack-3">
              <Field label="姓名" required>
                <Input
                  value={draftName || user.name}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={30}
                  aria-label="姓名"
                />
              </Field>
              <Field label="邮箱" hint="邮箱用于登录与找回密码，暂不支持修改">
                <Input readOnly value={user.email || ''} aria-label="邮箱" />
              </Field>
              <div>
                <Button
                  variant="primary"
                  size="sm"
                  loading={nameAction.pending}
                  onClick={() => void nameAction.run()}
                >
                  保存姓名
                </Button>
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="ws-side__panel">
          <div className="ws-side__head">
            <h2 className="ws-side__title">安全</h2>
          </div>
          <div className="stack-3">
            <Field label="当前密码" required>
              <Input
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                autoComplete="current-password"
                aria-label="当前密码"
              />
            </Field>
            <Field label="新密码" required hint="至少 8 位">
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                aria-label="新密码"
              />
            </Field>
            <Field label="确认新密码" required>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                aria-label="确认新密码"
              />
            </Field>
            <div>
              <Button
                variant="secondary"
                size="sm"
                loading={passwordAction.pending}
                onClick={() => void passwordAction.run()}
              >
                更新密码
              </Button>
            </div>
          </div>
        </Panel>

        <Panel className="ws-danger">
          <div className="ws-side__head">
            <h2 className="ws-side__title">危险区</h2>
          </div>
          <div className="stack-3">
            <p className="t-sm muted">退出当前账号后，需要重新登录才能继续操作。</p>
            <div className="row row-2 wrap">
              <Button
                variant="secondary"
                icon="logout"
                loading={logoutAction.pending}
                onClick={() => void logoutAction.run()}
              >
                退出登录
              </Button>
              <Button variant="danger" icon="trash" onClick={() => setConfirmDelete(true)}>
                注销账号
              </Button>
            </div>
          </div>
        </Panel>
      </div>
    )
  };

  if (overview.loading) {
    return (
      <div className="page ws-page">
        <div className="stack-4">
          <Skeleton lines={2} />
          <Skeleton lines={3} />
        </div>
      </div>
    );
  }

  if (overview.error) {
    return (
      <div className="page ws-page">
        <ErrorPanel title="数据读取失败" desc={errorText(overview.error)} onRetry={() => overview.reload()} />
      </div>
    );
  }

  return (
    <div className="page ws-page">
      <section className="ws-hero">
        <div className="stack-2">
          <div className="eyebrow">我的</div>
          <h1 className="ws-hero__title">账号与我的内容</h1>
          <p className="ws-hero__sub">管理空间、决策、分账排班与个人设置。</p>
        </div>
      </section>

      <Tabs
        value={tab}
        onChange={setTab}
        ariaLabel="我的页面分区"
        items={[
          { value: 'spaces', label: '我的空间与决策', count: decisions.length },
          { value: 'tools', label: '我的分账与排班', count: splits.length + schedules.length },
          { value: 'settings', label: '账号设置' }
        ]}
        panels={panels}
      />

      <Modal
        open={confirmDelete}
        title="注销账号"
        desc="注销后将删除你的全部空间、决策、分账与排班记录，此操作不可恢复。"
        onClose={() => !deleteAction.pending && setConfirmDelete(false)}
        footer={
          <>
            <Button variant="ghost" disabled={deleteAction.pending} onClick={() => setConfirmDelete(false)}>
              取消
            </Button>
            <Button variant="danger" loading={deleteAction.pending} onClick={() => void deleteAction.run()}>
              确认注销
            </Button>
          </>
        }
      />
    </div>
  );
}
