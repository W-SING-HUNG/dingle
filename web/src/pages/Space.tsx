/**
 * /space/:id 空间详情
 * 数据：GET /api/spaces/:id → { space, decisions }
 * 资料编辑：PATCH /api/spaces/:id（仅可管理者）；成员角色调整：PATCH /api/spaces/:id/members/:userId。
 */
import { useEffect, useState } from 'react';
import { useAction, useAsync } from '../lib/hooks';
import { api, errorText } from '../lib/api';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';
import { fmtDate, fmtDateTime, fmtDuration, fmtRelative, pct } from '../lib/format';
import { toast } from '../lib/toast';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CopyButton,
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

type Role = 'owner' | 'admin' | 'member';

type MemberDTO = {
  id: string;
  name: string;
  avatar: string | null;
  role: Role;
  joinedAt: string;
  decisionsJoined: number;
};

type SpaceDTO = {
  id: string;
  name: string;
  purpose: string;
  purposeLabel: string;
  role: Role | null;
  memberCount: number;
  decisionCount: number;
  openDecisionCount: number;
  createdAt: string;
  lastActiveAt: string | null;
  members?: MemberDTO[];
  stats?: {
    decisions: number;
    open: number;
    closed: number;
    medianResolveHours: number;
    participationPct: number;
  };
  canManage?: boolean;
  ownerId?: string;
};

type SpaceResponse = { space: SpaceDTO; decisions: DecisionDTO[] };

type InviteResp = { code: string; url: string; expiresAt: string | null };

const PURPOSE_OPTIONS = [
  { id: 'dorm', label: '宿舍' },
  { id: 'family', label: '家庭' },
  { id: 'club', label: '社团' },
  { id: 'team', label: '团队' },
  { id: 'class', label: '班级' },
  { id: 'other', label: '其他' }
];

const ROLE_LABEL: Record<Role, string> = {
  owner: '创建者',
  admin: '管理员',
  member: '成员'
};

/** 空间内决策紧凑行卡，与工作台列表同一版式 */
function SpaceDecisionRow({ d }: { d: DecisionDTO }) {
  const pending = d.myParticipant && !d.myParticipant.hasVoted;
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
        <Progress thin value={d.participationPct} label="参与进度" />
        <Icon name="chevron-right" size={16} className="ws-drow__chevron" />
      </div>
    </Link>
  );
}

export default function Space({ id }: { id?: string }) {
  const { user } = useSession();
  const res = useAsync<SpaceResponse>(() => api.get(`/api/spaces/${id}`), [id]);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState<InviteResp | null>(null);
  const inviteAction = useAction(async () => {
    const r = await api.post<InviteResp>(`/api/spaces/${id}/invites`, {});
    setInvite(r);
    setInviteOpen(true);
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftPurpose, setDraftPurpose] = useState('other');
  const settingsAction = useAction(async () => {
    const name = draftName.trim();
    if (name.length < 2 || name.length > 30) {
      toast.error('空间名称需为 2–30 个字');
      return;
    }
    const r = await api.patch<{ space: SpaceDTO }>(`/api/spaces/${id}`, { name, purpose: draftPurpose });
    toast.success('空间资料已更新');
    setSettingsOpen(false);
    res.reload();
    return r.space;
  });

  const [removing, setRemoving] = useState<MemberDTO | null>(null);
  const removeAction = useAction(async () => {
    if (!removing) return;
    await api.del(`/api/spaces/${id}/members/${removing.id}`);
    toast.success(removing.id === user?.id ? '已退出空间' : `已移除 ${removing.name}`);
    setRemoving(null);
    res.reload();
  });

  const roleAction = useAction(async (member: MemberDTO, role: Role) => {
    await api.patch(`/api/spaces/${id}/members/${member.id}`, { role });
    toast.success(`${member.name} 已设为${ROLE_LABEL[role]}`);
    res.reload();
  });

  const s = res.data?.space;
  const decisions = res.data?.decisions || [];
  const members = s?.members || [];

  useEffect(() => {
    if (!s) return;
    setDraftName(s.name);
    setDraftPurpose(s.purpose);
  }, [settingsOpen, s]);

  if (res.loading) {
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

  if (res.error) {
    return (
      <div className="page ws-page">
        <ErrorPanel title="空间读取失败" desc={errorText(res.error)} onRetry={() => res.reload()} />
      </div>
    );
  }

  if (!s) return null;

  const isOwner = s.ownerId === user?.id;
  const adminCount = members.filter((m) => m.role !== 'member').length;
  const stats = s.stats;
  const kpis = [
    { label: '成员', value: s.memberCount, hint: `${adminCount} 名管理员` },
    { label: '空间决策', value: s.decisionCount, hint: `已办结 ${stats?.closed ?? 0} 项` },
    { label: '进行中', value: s.openDecisionCount, hint: '待投票的决策' },
    { label: '平均参与率', value: pct(stats?.participationPct), hint: '参与者平均投票比例' }
  ];

  return (
    <div className="page ws-page">
      {/* 页头 */}
      <section className="ws-hero">
        <div className="ws-hero__icon" aria-hidden="true">
          <Icon name="users" size={24} />
        </div>
        <div className="stack-2">
          <div className="eyebrow">空间</div>
          <h1 className="ws-hero__title">{s.name}</h1>
          <p className="ws-hero__sub">
            <Badge tone="outline">{s.purposeLabel}</Badge>
            {s.role ? <span className="ws-hero__role">你的身份：{ROLE_LABEL[s.role]}</span> : null}
            <span className="ws-hero__role">创建于 {fmtDate(s.createdAt)}</span>
          </p>
        </div>
        <div className="ws-hero__actions">
          <Button variant="primary" icon="plus" onClick={() => void inviteAction.run()}>
            邀请成员
          </Button>
          {s.canManage ? (
            <Button variant="secondary" icon="settings" onClick={() => setSettingsOpen(true)}>
              管理空间
            </Button>
          ) : null}
        </div>
      </section>

      {/* KPI 带 */}
      <section className="ws-kpis">
        {kpis.map((k) => (
          <Card key={k.label} padSm className="ws-kpi">
            <span className="ws-kpi__label">{k.label}</span>
            <span className="ws-kpi__value">
              <span className="num">{k.value}</span>
            </span>
            <span className="ws-kpi__hint">{k.hint}</span>
          </Card>
        ))}
      </section>

      <div className="ws-layout">
        {/* 左栏：空间决策 */}
        <section className="ws-main">
          <div className="ws-toolbar">
            <h2 className="ws-side__title">空间决策</h2>
            <Link href="/new">
              <Button size="sm" variant="secondary" icon="plus">
                新建决策
              </Button>
            </Link>
          </div>
          {decisions.length > 0 ? (
            <div className="ws-list">
              {decisions.map((d) => (
                <SpaceDecisionRow key={d.id} d={d} />
              ))}
            </div>
          ) : (
            <Card>
              <EmptyState
                icon="inbox"
                title="这个空间还没有决策"
                desc="发起一个决策并把链接分享给空间成员，投票结果会集中展示在这里。"
                action={
                  <Link href="/new">
                    <Button size="sm" variant="primary" icon="plus">
                      新建决策
                    </Button>
                  </Link>
                }
              />
            </Card>
          )}
        </section>

        {/* 右栏：成员 + 概览 */}
        <aside className="ws-side">
          <Panel className="ws-side__panel">
            <div className="ws-side__head">
              <h2 className="ws-side__title">成员</h2>
              <span className="t-xs muted">{s.memberCount} 人</span>
            </div>
            <div className="ws-member-list">
              {members.map((m) => {
                const isSelf = m.id === user?.id;
                const canSetRole = isOwner && !isSelf && m.role !== 'owner';
                const canRemove = !isOwner && (s.canManage || isSelf);
                return (
                  <div key={m.id} className="ws-member-row">
                    <Avatar name={m.name} avatar={m.avatar} size="sm" />
                    <span className="grow">
                      <span className="ws-member-row__name">
                        <span className="truncate">{m.name}</span>
                        {m.role === 'owner' ? (
                          <Badge tone="brand">创建者</Badge>
                        ) : m.role === 'admin' ? (
                          <Badge tone="gold">管理员</Badge>
                        ) : (
                          <Badge tone="outline">成员</Badge>
                        )}
                      </span>
                      <span className="ws-member-row__sub">
                        加入于 {fmtDate(m.joinedAt)}
                        {m.decisionsJoined > 0 ? ` · 参与 ${m.decisionsJoined} 次` : ''}
                      </span>
                    </span>
                    {canSetRole ? (
                      <Select
                        aria-label={`调整 ${m.name} 的角色`}
                        value={m.role}
                        onChange={(e) => void roleAction.run(m, e.target.value as Role)}
                        className="ws-member-row__select"
                      >
                        <option value="admin">管理员</option>
                        <option value="member">成员</option>
                      </Select>
                    ) : null}
                    {canRemove ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ws-member-row__danger"
                        onClick={() => setRemoving(m)}
                      >
                        {isSelf ? '退出空间' : '移除'}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel className="ws-side__panel">
            <div className="ws-side__head">
              <h2 className="ws-side__title">空间概览</h2>
            </div>
            <dl className="ws-overview">
              <div>
                <dt>用途</dt>
                <dd>{s.purposeLabel}</dd>
              </div>
              <div>
                <dt>创建时间</dt>
                <dd>{fmtDateTime(s.createdAt)}</dd>
              </div>
              <div>
                <dt>平均办结耗时</dt>
                <dd>{stats ? fmtDuration(stats.medianResolveHours) : '—'}</dd>
              </div>
              <div>
                <dt>最近活跃</dt>
                <dd>{fmtRelative(s.lastActiveAt)}</dd>
              </div>
            </dl>
          </Panel>
        </aside>
      </div>

      {/* 邀请成员弹窗 */}
      <Modal
        open={inviteOpen}
        title="邀请成员"
        desc="把邀请链接或邀请码发给同学，加入后即可参与本空间的决策。"
        onClose={() => !inviteAction.pending && setInviteOpen(false)}
        footer={
          <Button variant="ghost" onClick={() => setInviteOpen(false)}>
            关闭
          </Button>
        }
      >
        {invite ? (
          <div className="stack-3">
            <Field label="邀请链接">
              <div className="row row-2">
                <Input readOnly value={invite.url} className="grow" aria-label="邀请链接" />
                <CopyButton text={invite.url} label="复制链接" />
              </div>
            </Field>
            <Field label="邀请码">
              <div className="row row-2">
                <Input readOnly value={invite.code} className="grow" aria-label="邀请码" />
                <CopyButton text={invite.code} label="复制邀请码" />
              </div>
            </Field>
            {invite.expiresAt ? (
              <p className="t-xs muted">链接有效期至 {fmtDateTime(invite.expiresAt)}</p>
            ) : null}
          </div>
        ) : (
          <div className="stack-3">
            <p className="t-sm muted">点击「生成邀请」后，系统会生成一条可分享的邀请链接。</p>
            <Button variant="primary" loading={inviteAction.pending} onClick={() => void inviteAction.run()}>
              生成邀请
            </Button>
          </div>
        )}
      </Modal>

      {/* 管理空间弹窗 */}
      <Modal
        open={settingsOpen}
        title="管理空间"
        desc="空间资料"
        onClose={() => !settingsAction.pending && setSettingsOpen(false)}
        footer={
          <>
            <Button variant="ghost" disabled={settingsAction.pending} onClick={() => setSettingsOpen(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={settingsAction.pending}
              onClick={() => void settingsAction.run()}
            >
              保存
            </Button>
          </>
        }
      >
        <div className="stack-3">
          <Field label="空间名称" required>
            <Input
              id="space-setting-name"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={30}
              aria-label="空间名称"
            />
          </Field>
          <Field label="空间用途">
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

      {/* 移除 / 退出确认 */}
      <Modal
        open={Boolean(removing)}
        title={removing?.id === user?.id ? '退出空间' : '移除成员'}
        desc={
          removing?.id === user?.id
            ? '退出后将不再参与本空间的决策，需要重新凭邀请码加入。'
            : `移除后，${removing?.name} 将不再参与本空间的决策。`
        }
        onClose={() => !removeAction.pending && setRemoving(null)}
        footer={
          <>
            <Button variant="ghost" disabled={removeAction.pending} onClick={() => setRemoving(null)}>
              取消
            </Button>
            <Button variant="danger" loading={removeAction.pending} onClick={() => void removeAction.run()}>
              {removing?.id === user?.id ? '确认退出' : '确认移除'}
            </Button>
          </>
        }
      />
    </div>
  );
}
