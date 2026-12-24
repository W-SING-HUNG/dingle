/**
 * 定价页 `/pricing`：开源自建版 / 托管版 / 企业定制三档方案、能力对比表、FAQ。
 * 顶部导航与页脚由 App.tsx 统一渲染。
 *
 * 口径：自建版对应仓库内真实落地的功能；托管版与企业定制仅承诺项目组可提供的
 * 运维、升级、备份、支持与定制服务，不列代码中不存在的软件功能。
 */
import { Link } from '../lib/router';
import { useDocTitle } from '../lib/hooks';
import { Icon } from '../ui/Icon';
import './landing.css';

const ISSUES_URL = 'https://github.com/W-SING-HUNG/dingle/issues/new';

type Cell = { kind: 'yes' | 'no' | 'text'; value?: string };

const YES: Cell = { kind: 'yes' };
const NO: Cell = { kind: 'no' };
const txt = (value: string): Cell => ({ kind: 'text', value });

type Plan = {
  name: string;
  price: string;
  unit: string;
  desc: string;
  features: string[];
  cta: { label: string; href: string; variant: 'primary' | 'secondary' | 'ghost' };
  lead?: boolean;
};

const PLANS: Plan[] = [
  {
    name: '开源自建版',
    price: '¥0',
    unit: 'MIT 开源',
    desc: '以 MIT 协议发布，功能完整、不限空间与决策数量，自行部署在自己的服务器上。',
    features: [
      '六种决策方法：单选、批准、排序、评分、预算、表决',
      '四种公平分配：AA 分账、权重分摊、物品与座位、房租分摊',
      '约束排班与 .ics 日历导出',
      '决定卡 PNG、凭据 JSON 导出与结果复核',
      '数据洞察、空间与成员角色管理',
      '个人数据导出 JSON'
    ],
    cta: { label: '开始使用', href: '/register', variant: 'secondary' }
  },
  {
    name: '托管版',
    price: '按年订阅',
    unit: '联系获取报价',
    desc: '由 Dingle 项目组托管运维，无需自备服务器，持续获得版本升级与备份恢复保障。',
    features: [
      '项目组托管运维与版本升级',
      '自动备份与备份恢复',
      '运行容量与稳定性保障',
      'Issue 反馈与工单支持',
      '个人数据导出与注销'
    ],
    cta: { label: '获取报价', href: ISSUES_URL, variant: 'primary' },
    lead: true
  },
  {
    name: '企业定制',
    price: '项目制',
    unit: '一事一议',
    desc: '面向组织与品牌的私有化部署协助、培训、定制算法评估与群体偏好测试项目交付。',
    features: ['私有化部署协助', '内部培训与使用辅导', '定制算法评估与偏好测试交付', '专属对接窗口'],
    cta: { label: '联系项目组对接', href: ISSUES_URL, variant: 'ghost' }
  }
];

const COMPARE: { label: string; cells: Cell[] }[] = [
  { label: '六种决策方法', cells: [YES, YES, YES] },
  { label: '四种公平分配与约束排班', cells: [YES, YES, YES] },
  { label: '决定卡 PNG / 凭据 JSON 导出', cells: [YES, YES, YES] },
  { label: '数据洞察与空间成员管理', cells: [YES, YES, YES] },
  { label: '个人数据导出 JSON', cells: [YES, YES, YES] },
  { label: '托管运维', cells: [NO, YES, YES] },
  { label: '版本持续升级', cells: [NO, YES, YES] },
  { label: '备份与恢复', cells: [NO, YES, YES] },
  { label: '容量与运行支持', cells: [txt('自行负责'), YES, YES] },
  { label: '私有化部署协助', cells: [NO, NO, YES] },
  { label: '培训与定制算法评估', cells: [NO, NO, YES] }
];

const FAQS: { q: string; a: string }[] = [
  {
    q: '开源自建版有什么限制？',
    a: '自建版以 MIT 协议发布，功能完整，不限空间与决策数量；自行部署在自有服务器上，代码与数据均可自行留存。'
  },
  {
    q: '托管版包含哪些服务？',
    a: '托管版由项目组提供托管运维、版本升级、备份与恢复、运行容量保障与 Issue 支持；按年订阅，通过 GitHub Issue 联系项目组获取报价。'
  },
  {
    q: '数据可以导出吗？',
    a: '个人结果可导出决定卡 PNG 与凭据 JSON；账号页可导出本人全部数据 JSON，也可二次确认后注销账号。'
  },
  {
    q: '企业定制能提供什么？',
    a: '企业定制提供私有化部署协助、内部培训、定制算法评估与群体偏好测试项目交付，一事一议，通过 GitHub Issue 联系项目组。'
  },
  {
    q: '如何开通托管版或企业定制？',
    a: '通过 GitHub Issue 提交使用场景与规模，项目组将给出方案与报价。'
  }
];

function CompareCell({ cell }: { cell: Cell }) {
  if (cell.kind === 'yes') {
    return (
      <td className="md-yes">
        <span className="row row-2" style={{ gap: 6 }}>
          <Icon name="check" size={15} />
          <span className="sr-only">是</span>是
        </span>
      </td>
    );
  }
  if (cell.kind === 'no') {
    return (
      <td className="md-no">
        <span aria-hidden="true">—</span>
        <span className="sr-only">不包含</span>
      </td>
    );
  }
  return <td>{cell.value}</td>;
}

export default function Pricing() {
  useDocTitle('定价');
  return (
    <>
      {/* 页头 */}
      <section className="page md-section" aria-labelledby="pricing-title">
        <div className="md-section-head md-pricing-head">
          <div className="eyebrow">定价与方案</div>
          <h1 id="pricing-title">
            开源自建免费，
            <br />
            <span className="nowrap">托管与定制</span>按需开通
          </h1>
          <p className="muted">
            开源自建版以 MIT
            协议发布，功能完整、不限空间与决策数量；托管版与企业定制提供项目组运维、升级、备份与支持服务。
          </p>
        </div>

        <div className="md-plans">
          {PLANS.map((p) => (
            <div className={`md-plan ${p.lead ? 'md-plan--lead' : ''}`} key={p.name}>
              {p.lead ? <span className="md-plan__badge">推荐</span> : null}
              <div className="md-plan__name">{p.name}</div>
              <div className="md-plan__price">
                <span className="num">{p.price}</span>
                <span className="md-plan__price-unit">{p.unit}</span>
              </div>
              <p className="md-plan__desc">{p.desc}</p>
              <ul className="md-plan__features">
                {p.features.map((f) => (
                  <li key={f}>
                    <Icon name="check" size={15} />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              {p.cta.href.startsWith('http') ? (
                <a
                  className={`dg-btn dg-btn--${p.cta.variant} dg-btn--block`}
                  href={p.cta.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {p.cta.label}
                </a>
              ) : (
                <Link className={`dg-btn dg-btn--${p.cta.variant} dg-btn--block`} href={p.cta.href}>
                  {p.cta.label}
                </Link>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 对比表 */}
      <section className="page md-section--tight" aria-labelledby="compare-title">
        <h2 id="compare-title" className="t-lg" style={{ marginBottom: 'var(--s-4)' }}>
          方案与能力对比
        </h2>
        <div className="md-compare-wrap">
          {/* 容器仅为窄屏横向滚动提供键盘可达焦点，本身不承担交互；表内元素才是交互控件。 */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
          <div className="md-compare" role="group" aria-label="方案能力对比表（窄屏可横向滚动）" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>能力 / 服务项</th>
                  <th>开源自建版</th>
                  <th>托管版</th>
                  <th>企业定制</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    {row.cells.map((c, i) => (
                      <CompareCell key={i} cell={c} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md-compare-hint" aria-hidden="true">
            <Icon name="swap" size={13} />
            <span>左右滑动查看全部方案</span>
          </div>
        </div>
      </section>

      {/* 方案定位 */}
      <section className="page md-section" aria-labelledby="why-title">
        <div className="md-why-free">
          <div className="stack-3">
            <h2 id="why-title">谁适合自建版</h2>
            <p className="t-sm muted" style={{ lineHeight: 'var(--lh-relaxed)' }}>
              开发者、自部署团队与有数据本地化要求的组织：在自己的服务器上运行完整功能，代码与数据均可自行留存与审计。
            </p>
          </div>
          <div className="stack-3">
            <h2 className="t-lg">谁需要托管与定制</h2>
            <p className="t-sm muted" style={{ lineHeight: 'var(--lh-relaxed)' }}>
              需要项目组托管运维、版本升级、备份恢复与运行支持的团队，以及需要私有化部署协助、培训或定制算法评估的组织与品牌。
            </p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="page md-section--tight" aria-labelledby="pricing-faq-title">
        <h2 id="pricing-faq-title" className="t-lg" style={{ marginBottom: 'var(--s-4)' }}>
          定价常见问题
        </h2>
        <div className="md-faq">
          {FAQS.map((f) => (
            <details key={f.q}>
              <summary className="md-faq__q">
                {f.q}
                <Icon name="chevron-down" size={16} className="md-faq-chevron" />
              </summary>
              <div className="md-faq__body">{f.a}</div>
            </details>
          ))}
        </div>
      </section>

      {/* 企业定制锚点 */}
      <section className="page md-section" id="enterprise" aria-labelledby="enterprise-title">
        <div className="md-enterprise">
          <div className="stack-3">
            <div className="eyebrow">企业定制</div>
            <h2 id="enterprise-title">私有化部署协助与偏好测试交付</h2>
            <p className="muted">
              面向组织与品牌：提供私有化部署协助、内部培训与使用辅导，以及定制算法评估和群体偏好测试项目交付。方案、规模与周期一事一议。
            </p>
          </div>
          <div className="stack-3">
            <ul className="md-biz__points">
              <li>私有化部署协助与环境搭建</li>
              <li>内部培训与使用辅导</li>
              <li>定制算法评估与偏好测试项目交付</li>
            </ul>
            <a className="dg-btn dg-btn--secondary" href={ISSUES_URL} target="_blank" rel="noreferrer">
              联系项目组对接
              <Icon name="external" size={15} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
