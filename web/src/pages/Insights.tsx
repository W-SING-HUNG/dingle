import { useMemo } from 'react';
import { api, errorText } from '../lib/api';
import { useAsync, useDocTitle } from '../lib/hooks';
import { Link } from '../lib/router';
import { fmtDate, fmtDateTime, pct } from '../lib/format';
import { Badge, Button, Icon, SectionHead, Stat } from '../ui';
import { BarList, ColumnChart, Turnout } from '../ui';
import { Card, EmptyState, ErrorPanel, Panel, Skeleton } from '../ui';
import './insights.css';

type Overview = {
  decisionsTotal: number;
  closedTotal: number;
  participantsTotal: number;
  ballotsTotal: number;
  optionsTotal: number;
  splitsTotal: number;
  schedulesTotal: number;
  medianResolveHours: number;
  methodMix: { method: string; label: string; count: number }[];
  dailySeries: { date: string; count: number; ballots: number }[];
  generatedAt: string;
};

type Showcase = {
  items: {
    id: string;
    title: string;
    method: string;
    methodLabel: string;
    voted: number;
    winnerLabel: string | null;
    participantCount: number;
    closedAt: string | null;
    explanation: string[];
  }[];
};

export default function Insights() {
  useDocTitle('公开洞察');
  const overview = useAsync<Overview>(() => api.get('/api/insights/overview'), []);
  const showcase = useAsync<Showcase>(() => api.get('/api/insights/showcase'), []);

  const o = overview.data;
  const methodItems = useMemo(
    () =>
      (o?.methodMix || []).map((m, i) => ({
        label: m.label,
        value: m.count,
        lead: i === 0
      })),
    [o]
  );

  const columns = useMemo(
    () =>
      (o?.dailySeries || []).slice(-14).map((p) => ({
        label: p.date.slice(5).replace('-', '/'),
        value: p.ballots
      })),
    [o]
  );

  const closeRate = o?.decisionsTotal ? o.closedTotal / o.decisionsTotal : 0;

  return (
    <div className="ins-page">
      <section className="ins-hero">
        <div className="page ins-hero__in">
          <div className="eyebrow">公开洞察</div>
          <h1 className="ins-title">群体决策的公开运行记录</h1>
          <p className="ins-lede">
            仅展示<strong>聚合数字</strong>与<strong>已结束且由创建者设为公开</strong>
            的决策摘要，不包含个人身份与单张选票内容。
          </p>
          <div className="ins-hero__meta t-xs muted">
            {o ? (
              <>
                <span className="dg-live">数据更新于 {fmtDateTime(o.generatedAt)}</span>
                <span>·</span>
                <span>平台运行记录</span>
              </>
            ) : (
              <span>正在读取…</span>
            )}
          </div>
        </div>
      </section>

      <div className="page">
        <section className="ins-stats">
          {overview.loading ? (
            <Panel className="ins-stat-skel">
              <Skeleton lines={2} />
            </Panel>
          ) : overview.error ? (
            <ErrorPanel
              title="统计数据读取失败"
              desc={errorText(overview.error)}
              onRetry={() => overview.reload()}
            />
          ) : o ? (
            <>
              <Panel className="ins-stat">
                <Stat
                  label="累计决策"
                  value={o.decisionsTotal}
                  unit="个"
                  hint={`其中 ${o.closedTotal} 个已结束`}
                />
              </Panel>
              <Panel className="ins-stat">
                <Stat
                  label="参与人次"
                  value={o.participantsTotal}
                  unit="人"
                  hint="同一人参与多个决策分开计"
                />
              </Panel>
              <Panel className="ins-stat">
                <Stat
                  label="有效选票"
                  value={o.ballotsTotal}
                  unit="张"
                  hint={`覆盖 ${o.optionsTotal} 个选项`}
                />
              </Panel>
              <Panel className="ins-stat">
                <Stat
                  label="中位收敛时长"
                  value={o.medianResolveHours || '—'}
                  unit={o.medianResolveHours ? '小时' : ''}
                  hint="从发起到结束的中位数，不做平滑"
                  tone="jade"
                />
              </Panel>
            </>
          ) : null}
        </section>

        <section className="ins-grid-2">
          <Card className="ins-card">
            <div className="ins-card__head">
              <div>
                <div className="eyebrow">近 14 天</div>
                <h2 className="ins-h3">每天投出的选票</h2>
              </div>
              {columns.length ? (
                <Badge tone="outline">合计 {columns.reduce((a, b) => a + b.value, 0)} 票</Badge>
              ) : null}
            </div>
            {overview.loading ? (
              <Skeleton lines={4} />
            ) : columns.every((c) => c.value === 0) ? (
              <EmptyState
                icon="bar-chart"
                title="近 14 天没有新选票"
                desc="发起决策并收集选票后，会按天展示选票数量。"
              />
            ) : (
              <ColumnChart data={columns} height={300} tone="var(--brand)" />
            )}
          </Card>

          <Card className="ins-card">
            <div className="ins-card__head">
              <div>
                <div className="eyebrow">方法分布</div>
                <h2 className="ins-h3">投票方法分布</h2>
              </div>
            </div>
            {overview.loading ? (
              <Skeleton lines={4} />
            ) : methodItems.length ? (
              <BarList items={methodItems} tone="jade" formatValue={(v) => `${v} 个`} />
            ) : (
              <EmptyState
                icon="list"
                title="暂无方法分布数据"
                desc="发起一个决策，投完票后按方法展示分布。"
                action={
                  <Link href="/new">
                    <Button size="sm" variant="primary" icon="plus">
                      发起决策
                    </Button>
                  </Link>
                }
              />
            )}
            <div className="ins-note">
              <Icon name="info" size={14} />
              <span>单选聚焦第一选择；排序投票可识别在多数对比中获得认可的次选方案。</span>
            </div>
          </Card>
        </section>

        <section className="ins-split">
          <div className="ins-split__grid">
            <Panel className="ins-rate">
              <div className="stack-3">
                <div className="eyebrow">走完比例</div>
                <div className="num ins-rate__num">{(closeRate * 100).toFixed(0)}%</div>
                <div className="t-sm muted">发起后办结的比例</div>
                <Turnout voted={o?.closedTotal || 0} total={o?.decisionsTotal || 1} label="已结束 / 全部" />
              </div>
            </Panel>
            <div className="stack-4">
              <SectionHead
                eyebrow="统计口径"
                title="三类决策场景的统计说明"
                desc="下列项目对应已上线的功能，数字可通过 API 获取并独立核算。"
              />
              <ul className="ins-uses">
                <li>
                  <span className="ins-uses__i">
                    <Icon name="target" size={16} />
                  </span>
                  <div>
                    <strong>群体偏好测试</strong>
                    <p className="t-sm muted">
                      6 种方法各自有独立的计分逻辑，同一批人与选项，更换投票方法即可对比结论是否稳定。
                      排序投票会给出两两对比矩阵与 Condorcet 一致性判断。
                    </p>
                  </div>
                </li>
                <li>
                  <span className="ins-uses__i">
                    <Icon name="users" size={16} />
                  </span>
                  <div>
                    <strong>组织与社区治理</strong>
                    <p className="t-sm muted">
                      表决型决策支持法定人数与 2/3
                      门槛，未达门槛会明确判为「未通过」，不会按简单多数默认通过。
                    </p>
                  </div>
                </li>
                <li>
                  <span className="ins-uses__i">
                    <Icon name="shield" size={16} />
                  </span>
                  <div>
                    <strong>可复核的结论</strong>
                    <p className="t-sm muted">每份结果附带算法版本与选票哈希；持凭据者可独立重算复核。</p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="ins-showcase">
          <SectionHead
            eyebrow="公开决策"
            title="已结束的公开决策"
            desc="仅列创建者设为公开的已结束决策，展示完整结果与计算解释。"
            action={
              <Link href="/pricing" className="dg-btn dg-btn--secondary dg-btn--sm">
                看商业方案
                <Icon name="arrow-right" size={15} />
              </Link>
            }
          />

          {showcase.loading ? (
            <div className="ins-cards">
              {[0, 1, 2].map((i) => (
                <Panel key={i}>
                  <Skeleton lines={3} />
                </Panel>
              ))}
            </div>
          ) : showcase.error ? (
            <Panel>
              <div className="t-sm muted">公开决策读取失败：{errorText(showcase.error)}</div>
            </Panel>
          ) : !showcase.data?.items.length ? (
            <EmptyState
              icon="inbox"
              title="暂无公开的已结束决策"
              desc="创建决策时把可见性设为「拿到链接的人」，结束后会出现在本页公开列表。"
            />
          ) : (
            <div className="ins-cards">
              {showcase.data.items.map((it) => (
                <Link key={it.id} href={`/d/${it.id}/result`} className="ins-sc">
                  <div className="ins-sc__top">
                    <Badge tone="outline">{it.methodLabel}</Badge>
                    <span className="t-xs muted">{it.closedAt ? fmtDate(it.closedAt) : ''}</span>
                  </div>
                  <h3 className="ins-sc__title">{it.title}</h3>
                  <div className="ins-sc__win">
                    <span className="t-xs muted">结果</span>
                    <strong>{it.winnerLabel || '暂无胜者'}</strong>
                  </div>
                  {it.explanation?.length ? (
                    <p className="ins-sc__why t-sm muted">{it.explanation[1] ?? it.explanation[0]}</p>
                  ) : null}
                  <div className="ins-sc__foot t-xs muted">
                    <span>
                      <Icon name="users" size={13} /> {it.participantCount} 人参与
                    </span>
                    <span>{pct(it.participantCount ? (it.voted / it.participantCount) * 100 : 0)} 已投</span>
                  </div>
                  <span className="ins-sc__more">
                    查看结果
                    <Icon name="arrow-right" size={14} />
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="ins-cta">
          <div className="ins-cta__in">
            <div className="stack-3">
              <h2 className="ins-h3">原始数据与定制调研</h2>
              <p className="t-sm muted" style={{ maxWidth: 56 + 'ch' }}>
                洞察数据来自公开决策的匿名聚合；私有部署时数据保留在自有存储中。
              </p>
            </div>
            <div className="row row-2 wrap">
              <Link href="/pricing" className="dg-btn dg-btn--primary">
                看方案与定价
              </Link>
              <Link href="/new" className="dg-btn dg-btn--secondary">
                发起决策
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
