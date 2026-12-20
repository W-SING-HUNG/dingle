/**
 * /space/:id 空间详情
 * 数据：GET /api/spaces/:id → { space, decisions }
 * 资料编辑：PATCH /api/spaces/:id（仅可管理者）；成员角色调整：PATCH /api/spaces/:id/members/:userId。
 */
import { useState, type ReactNode } from 'react';
import { useAction, useAsync, useDocTitle } from '../lib/hooks';
import { api, errorText } from '../lib/api';
import { copyText } from '../lib/download';
import { Link } from '../lib/router';
import { useSession } from '../lib/session';
import { fmtDate, fmtDateTime, pct } from '../lib/format';
import { toast } from '../lib/toast';
import {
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
  Select,
  Skeleton,
  Stat
} from '../ui';
import type { DecisionDTO } from './decision/types';
import './workspace.css';

type Member = {
  id: string;
  name: string;
  avatar: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
  decisionsJoined: number;
};

type SpaceDetail = {
  id: string;
  name: string;
  purpose: string;
  purposeLabel: string;
  role: string | null;
  memberCount: number;
  decisionCount: number;
  openDecisionCount: number;
  members: Member[];
  stats: {
    decisions: number;
    open: number;
    closed: number;
    medianResolveHours: number;
    participationPct: number;
  };
  canManage: boolean;
  ownerId: string;
};

type SpaceResponse = { space: SpaceDetail; decisions: DecisionDTO[] };

type Invite = { code: string; url: string; expiresAt: string | null };

const PURPOSE_OPTIONS: { id: string; label: string }[] = [
  { id: 'dorm', label: '宿舍' },
  { id: 'family', label: '家庭' },
  { id: 'club', label: '社团' },
  { id: 'team', label: '团队' },
  { id: 'class', label: '班级' },
  { id: 'other', label: '其他' }
];

/** 按用途 id 匹配场景说明；与后端 purpose 枚举一一对应 */
const PURPOSE_BLURB: Record<string, string> = {
  dorm: '共同决定合租安排、值日与公共开支。',
  family: '家庭事项投票、预算与日程安排。',
  club: '活动策划、干事分工与成员意见收集。',
  team: '项目排期、方案选择与团队决议。',
  class: '班级事务、活动安排与意见收集。',
  other: '小群体的共同事项，凭邀请码加入。'
};

function Section({
  title,
  hint,
  action,
  children
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ws-section">
      <div className="ws-section__head">
        <div className="stack-1">
          <h2 className="ws-section__title">{title}</h2>
          {hint ? <span className="ws-section__hint">{hint}</span> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function Space({ id }: { id?: string }) {
  useDocTitle('空间详情');
  const { user } = useSession();

  const space = useAsync<SpaceResponse>(() => api.get(`/api/spaces/${id}`), [id]);

  const [invite, setInvite] = useState<Invite | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [roleTargetId, setRoleTargetId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftPurpose, setDraftPurpose] = useState('other');
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const inviteAction = useAction(async () => {
    const res = await api.post<Invite>(`/api/spaces/${id}/invites`, {});
    setInvite(res);
  });

  const removeAction = useAction(async () => {
    if (!removing) return;
    await api.del(`/api/spaces/${id}/members/${removing.id}`);
    toast.success(removing.id === user?.id ? '已退出该空间' : `已移除 ${removing.name}`);
    setRemoving(null);
    space.reload();
  });

  const roleAction = useAction(async (member: Member, role: 'admin' | 'member') => {
    const res = await api.patch<{ space: SpaceDetail }>(`/api/spaces/${id}/members/${member.id}`, {
      role
    });
    space.setData((prev) => (prev ? { ...prev, space: res.space } : prev));
    toast.success(role === 'admin' ? `已将 ${member.name} 设为管理员` : `已将 ${member.name} 降为成员`);
  });

  const settingsAction = useAction(
    async () => {
      const name = draftName.trim();
      if (name.length < 2 || name.length > 30) {
        setSettingsError('空间名称需为 2–30 个字');
        return;
      }
      const res = await api.patch<{ space: SpaceDetail }>(`/api/spaces/${id}`, {
        name,
        purpose: draftPurpose
      });
      space.setData((prev) => (prev ? { ...prev, space: res.space } : prev));
      toast.success('空间资料已更新');
      setSettingsOpen(false);
      space.reload();
    },
    { onError: (err) => setSettingsError(errorText(err)) }
  );

  const openSettings = () => {
    const current = space.data?.space;
    if (!current) return;
    setDraftName(current.name);
    setDraftPurpose(current.purpose);
    setSettingsError(null);
    setSettingsOpen(true);
  };

  const openInvite = () => {
    setInviteOpen(true);
    if (invite) return;
    void inviteAction.run();
  };

  const copy = async (text: string) => {
    const ok = await copyText(text);
    if (ok) toast.success('已复制到剪贴板');
    else toast.error('复制失败，请手动复制');
  };

  if (space.loading) {
    return (
      <div className="page ws-page">
        <div className="stack-4">
          <Skeleton lines={2} />
          <Skeleton lines={3} />
        </div>
      </div>
    );
  }

  if (space.error) {
    return (
      <div className="page ws-page">
        <ErrorPanel title="空间读取失败" desc={errorText(space.error)} onRetry={() => space.reload()} />
      </div>
    );
  }

  const s = space.data?.space;
  if (!s) return null;

  const decisions = space.data?.decisions || [];
  const isOwner = s.role === 'owner';
  const myMember = s.members.find((m) => m.id === user?.id);
  const inviteUrl = invite ? `${window.location.origin}${invite.url}` : '';

  const handleRole = async (member: Member, role: 'admin' | 'member') => {
    setRoleTargetId(member.id);
    try {
      await roleAction.run(member, role);
    } finally {
      setRoleTargetId(null);
    }
  };

  return (
    <div className="page ws-page">
      <section className="ws-hero">
        <div className="stack-2">
          <div className="eyebrow">空间</div>
          <h1 className="ws-hero__title">{s.name}</h1>
          <p className="ws-hero__sub">{PURPOSE_BLURB[s.purpose] || PURPOSE_BLURB.other}</p>
          <div className="ws-dcard__meta">
            <Badge tone="outline">{s.purposeLabel}</Badge>
            <span className="t-xs muted">加入于 {fmtDate(myMember?.joinedAt || '')}</span>
          </div>
        </div>
        <div className="ws-hero__actions">
          <Button variant="secondary" icon="share" onClick={openInvite}>
            邀请成员
          </Button>
          {s.canManage && (
            <Button variant="ghost" icon="settings" onClick={openSettings}>
              管理空间
            </Button>
          )}
        </div>
      </section>

      <section className="ws-stats">
        <Card padSm>
          <Stat label="成员" value={s.memberCount} unit="人" />
        </Card>
        <Card padSm>
          <Stat label="决策" value={s.decisionCount} unit="个" />
        </Card>
        <Card padSm>
          <Stat label="进行中" value={s.openDecisionCount} unit="个" />
        </Card>
        <Card padSm>
          <Stat label="平均参与率" value={pct(s.stats.participationPct)} />
        </Card>
      </section>

      <Section title="空间决策" hint="本空间内已发起与进行中的决策">
        {decisions.length === 0 ? (
          <Card>
            <EmptyState
              icon="list"
              title="空间内还没有决策"
              desc="发起决策并选择归属本空间后，会集中展示在空间内。"
              action={
                <Link href="/new">
                  <Button size="sm" variant="primary" icon="plus">
                    发起决策
                  </Button>
                </Link>
              }
            />
          </Card>
        ) : (
          <div className="ws-grid ws-grid--2">
            {decisions.map((d) => (
              <Card key={d.id} hover className="ws-dcard">
                <div className="grow">
                  <Link href={`/d/${d.id}`} className="ws-dcard__title clamp-2">
                    {d.title}
                  </Link>
                  <div className="ws-dcard__meta">
                    <span className="t-xs muted">截止 {d.deadline ? fmtDateTime(d.deadline) : '不限'}</span>
                  </div>
                </div>
                <div className="ws-dcard__foot">
                  <span className="t-xs muted">
                    <span className="num">{d.votedCount}</span>/{d.participantCount} 参与
                  </span>
                  <Link href={`/d/${d.id}`} className="ws-dcard__link">
                    查看 <Icon name="chevron-right" size={14} />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Section>

      <Section title="成员" hint="成员名单与角色；仅空间所有者可调整管理员角色">
        <Card padSm>
          <div className="ws-members">
            {s.members.map((m) => {
              const isSelf = m.id === user?.id;
              const owner = m.id === s.ownerId;
              const canRemove = !owner && (s.canManage || isSelf);
              const canSetRole = isOwner && !owner && !isSelf;
              return (
                <div key={m.id} className="ws-member">
                  <div className="ws-member__avatar">{m.name.slice(0, 1)}</div>
                  <div className="grow">
                    <div className="row row-2 wrap" style={{ gap: 8 }}>
                      <strong>{m.name}</strong>
                      {owner ? (
                        <Badge tone="jade">所有者</Badge>
                      ) : m.role === 'admin' ? (
                        <Badge tone="brand">管理员</Badge>
                      ) : null}
                    </div>
                    <span className="t-xs muted">
                      {m.decisionsJoined} 个决策参与 · 加入于 {fmtDate(m.joinedAt)}
                    </span>
                  </div>
                  <div className="ws-member__actions">
                    {canSetRole && (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={roleTargetId === m.id && roleAction.pending}
                        onClick={() => handleRole(m, m.role === 'admin' ? 'member' : 'admin')}
                      >
                        {m.role === 'admin' ? '降为成员' : '设为管理员'}
                      </Button>
                    )}
                    {canRemove && (
                      <Button variant="danger" size="sm" icon="trash" onClick={() => setRemoving(m)}>
                        {isSelf ? '退出空间' : '移除'}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </Section>

      <Section
        title="空间说明"
        hint="成员可据此理解共同事项的分工与边界"
        action={
          s.canManage ? (
            <Button size="sm" variant="ghost" icon="edit" onClick={openSettings}>
              编辑资料
            </Button>
          ) : undefined
        }
      >
        <Panel>
          <dl className="dg-kv dg-kv--grid">
            <dt>用途</dt>
            <dd>{s.purposeLabel}</dd>
            <dt>成员规模</dt>
            <dd>{s.memberCount} 人</dd>
            <dt>办结决策</dt>
            <dd>{s.stats.closed} 个</dd>
            <dt>平均办结耗时</dt>
            <dd>{s.stats.medianResolveHours ? `${s.stats.medianResolveHours} 小时` : '暂无'}</dd>
          </dl>
        </Panel>
      </Section>

      <Modal
        open={inviteOpen}
        title="邀请成员"
        onClose={() => setInviteOpen(false)}
        footer={
          <Button variant="primary" onClick={() => setInviteOpen(false)}>
            完成
          </Button>
        }
      >
        {inviteAction.pending ? (
          <div className="stack-2" style={{ padding: 16 }}>
            <div className="dg-spinner" aria-label="正在生成邀请链接" />
            <span className="t-sm muted">正在生成邀请链接…</span>
          </div>
        ) : invite ? (
          <div className="stack-3">
            <Field
              label="邀请码"
              hint={invite.expiresAt ? `有效期至 ${fmtDateTime(invite.expiresAt)}` : '长期有效'}
            >
              <div className="row row-2">
                <input readOnly value={invite.code} className="dg-input" aria-label="邀请码" />
                <Button variant="quiet" size="sm" icon="copy" onClick={() => copy(invite.code)}>
                  复制邀请码
                </Button>
              </div>
            </Field>
            <Field label="邀请链接">
              <div className="row row-2">
                <input readOnly value={inviteUrl} className="dg-input" aria-label="邀请链接" />
                <Button variant="quiet" size="sm" icon="copy" onClick={() => copy(inviteUrl)}>
                  复制链接
                </Button>
              </div>
            </Field>
            <p className="t-xs muted">链接可直接发送到群聊，凭码加入空间。</p>
          </div>
        ) : (
          <div className="stack-2">
            <span className="t-sm muted">邀请链接生成失败，请重试。</span>
            <Button variant="secondary" size="sm" onClick={() => void inviteAction.run()}>
              重新生成
            </Button>
          </div>
        )}
      </Modal>

      <Modal
        open={settingsOpen}
        title="空间资料"
        onClose={() => !settingsAction.pending && setSettingsOpen(false)}
        footer={
          <>
            <Button variant="ghost" disabled={settingsAction.pending} onClick={() => setSettingsOpen(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={settingsAction.pending}
              disabled={settingsAction.pending}
              onClick={() => void settingsAction.run()}
            >
              保存
            </Button>
          </>
        }
      >
        <div className="stack-3">
          <Field
            label="空间名称"
            required
            error={settingsError ?? undefined}
            htmlFor="space-setting-name"
            hint="2–30 个字"
          >
            <Input
              id="space-setting-name"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={30}
              aria-invalid={Boolean(settingsError)}
            />
          </Field>
          <Field label="空间用途" required htmlFor="space-setting-purpose">
            <Select
              id="space-setting-purpose"
              value={draftPurpose}
              onChange={(e) => setDraftPurpose(e.target.value)}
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

      <Modal
        open={Boolean(removing)}
        title={removing?.id === user?.id ? '退出空间' : '移除成员'}
        onClose={() => !removeAction.pending && setRemoving(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)} disabled={removeAction.pending}>
              取消
            </Button>
            <Button variant="danger" loading={removeAction.pending} onClick={() => void removeAction.run()}>
              {removing?.id === user?.id ? '确认退出' : '确认移除'}
            </Button>
          </>
        }
      >
        <p className="t-sm">
          {removing?.id === user?.id
            ? '退出后将不再收到本空间的决策通知，需要重新凭邀请码加入。'
            : `移除后，${removing?.name} 将无法再查看本空间的决策。`}
        </p>
      </Modal>
    </div>
  );
}
