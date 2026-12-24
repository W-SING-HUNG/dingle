/**
 * 落地页 `/`：首屏、痛点对照、三大能力、算法可信度、场景、品牌自述、FAQ、底部 CTA。
 * 顶部导航与页脚由 App.tsx 统一渲染，本页不重复绘制。
 */
import { useState, type ReactNode } from 'react';
import { Link } from '../lib/router';
import { Button } from '../ui/core';
import { Icon, type IconName } from '../ui/Icon';
import { BrandMark } from '../ui';
import './landing.css';
import { HeroDemo, TrustStrip } from './marketing/HeroDemo';
import { WeChatChat } from './marketing/WeChatChat';
import { AlgoExplainer } from './marketing/AlgoExplainer';
import { DecisionViz, SplitViz, ScheduleViz } from './marketing/ModuleViz';
import { Reveal } from './marketing/Reveal';

/* ---------------- 三大能力模块 ---------------- */

type Module = {
  index: string;
  icon: IconName;
  title: string;
  value: string;
  points: string[];
  href: string;
  viz: ReactNode;
};

const MODULES: Module[] = [
  {
    index: '01',
    icon: 'list',
    title: '群体决策',
    value: '收集分散偏好，按既定规则生成可核对的结果。',
    points: [
      '排序投票用 Schulze 方法抗分票，附两两对比矩阵',
      '六种方法：单选、批准、排序、评分、预算、表决',
      '结果给出参与率、一致度指标与完整性哈希'
    ],
    href: '/new',
    viz: <DecisionViz />
  },
  {
    index: '02',
    icon: 'scale',
    title: '公平分配',
    value: '按算法结清分摊与分配，不依赖口头协商。',
    points: [
      'AA 分账输出最少转账笔数的结清方案',
      '权重分摊用最大余数法，合计精确到分',
      '物品与座位按序列独裁分配，并给出零眼红检验结论'
    ],
    href: '/split',
    viz: <SplitViz />
  },
  {
    index: '03',
    icon: 'calendar',
    title: '排班',
    value: '把每个人的可用时间和约束交给求解器，排出均衡的班表。',
    points: [
      '明确不可用绝不排上，优先 / 避开档位单独处理',
      '约束每人班次上下限与连续上班天数',
      '输出公平度评分、班次分布与冲突清单'
    ],
    href: '/schedule',
    viz: <ScheduleViz />
  }
];

/* ---------------- 场景卡（Bento） ---------------- */

type Scene = {
  icon: IconName;
  title: string;
  pain: string;
  tag: string;
  href: string;
  wide?: boolean;
};

const SCENES: Scene[] = [
  {
    icon: 'home',
    title: '宿舍与家庭',
    pain: '轮流值日、家务分摊反复协商，出勤与账目长期依赖口头约定。',
    tag: '排班 + 分配',
    href: '/schedule'
  },
  {
    icon: 'users',
    title: '社团与团队',
    pain: '活动方向、聚餐地点众口难调，少数派难以判断结果如何形成。',
    tag: '群体决策',
    href: '/new'
  },
  {
    icon: 'target',
    title: '业委会与社区',
    pain: '意见征集与协商需要留痕，结果依据可被每位参与方核对。',
    tag: '表决决策',
    href: '/new'
  },
  {
    icon: 'calendar',
    title: '活动与排班',
    pain: '轮值手动安排班次集中在部分人身上，公平性无法说明。',
    tag: '约束排班',
    href: '/schedule'
  },
  {
    icon: 'star',
    title: '品牌偏好测试',
    pain: '包装、命名或定价需要在真实群体中获取偏好，而非由内部决定。',
    tag: '排序投票',
    href: '/pricing'
  },
  {
    icon: 'wallet',
    title: '聚会与旅行',
    pain: '目的地与预算分摊意见分散，返程之后的账目迟迟算不清。',
    tag: '决策 + 分配',
    href: '/split'
  }
];

/* ---------------- FAQ ---------------- */

const FAQS: { q: string; a: string }[] = [
  {
    q: '参与者需要注册吗？',
    a: '仅参与投票无需注册，打开链接填写昵称即可；发起决策、创建空间与留存历史记录需要注册账号。'
  },
  {
    q: '别人能看到我投了什么吗？',
    a: '个人选票不对外公开，结果仅展示聚合统计。全匿名设置下，导出凭据中的身份以伪名替换，服务端不向他人回传投票人身份。'
  },
  {
    q: '结果能复核吗？',
    a: '排序投票采用 Schulze 方法聚合，输出两两对比矩阵；每份结果附带 sha256 完整性哈希，可在「结果复核」页粘贴凭据独立重算。哈希仅证明导出的选票与结果一致、未被事后篡改，不证明投票人身份真实。'
  },
  {
    q: '业委会表决能用吗？',
    a: '可用于意见征集与内部协商记录，不替代法定业主大会决议，不具有物权处分效力。平台不核验业主产权身份，也不代签。'
  },
  {
    q: '收费吗？',
    a: '开源自建版以 MIT 协议发布，功能完整、不限空间与决策数量；托管版与企业定制提供项目组运维、升级、备份与支持，详见定价页。'
  },
  {
    q: '数据存在哪？',
    a: '数据存储于运行服务的 SQLite 实例，不接入第三方样本库与广告 SDK；公开洞察看板仅展示匿名聚合值，不泄露单条决策内容。'
  },
  {
    q: '参与者要下载东西吗？',
    a: '无需下载客户端，通过浏览器打开链接即可参与；结果卡片可分享至群聊，不强制分享，不设置分享解锁。'
  }
];

function FaqList() {
  const [open, setOpen] = useState<number>(0);
  return (
    <div className="md-faq">
      {FAQS.map((f, i) => {
        const expanded = open === i;
        const bodyId = `faq-body-${i}`;
        return (
          <div className="md-faq__item" key={f.q}>
            <button
              type="button"
              className="md-faq__q"
              aria-expanded={expanded}
              aria-controls={bodyId}
              onClick={() => setOpen(expanded ? -1 : i)}
            >
              {f.q}
              <Icon
                name="chevron-down"
                size={16}
                className={`md-faq-chevron ${expanded ? 'md-faq-chevron--on' : ''}`}
              />
            </button>
            {expanded ? (
              <div className="md-faq__body" id={bodyId} role="region">
                {f.a}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export default function Landing() {
  return (
    <>
      {/* 1. 首屏 */}
      <section className="page md-hero" aria-labelledby="hero-title">
        <div className="md-hero__copy">
          <div className="eyebrow">MIT 开源 · 群体决策与公平分配引擎</div>
          <h1 id="hero-title">
            群体决策，
            <br />
            <span className="md-hero__accent">公允落定。</span>
          </h1>
          <p className="md-hero__sub">
            一群人，三分钟，一个都服气的决策。通过链接发起投票，规则公开，结果可独立复核。
          </p>
          <div className="md-ctas">
            <Link href="/new">
              <Button variant="primary" size="lg" icon="plus">
                发起决策
              </Button>
            </Link>
            <Link href="/insights">
              <Button variant="secondary" size="lg" icon="bar-chart">
                查看公开案例
              </Button>
            </Link>
          </div>
          <TrustStrip />
        </div>
        <HeroDemo />
      </section>

      {/* 2. 痛点对照 */}
      <section className="page md-section" aria-labelledby="pain-title">
        <Reveal className="md-section-head">
          <div className="eyebrow">熟悉的场面</div>
          <h2 id="pain-title">20 条消息，0 个决策</h2>
          <p className="muted">
            「听你的」「我都行」「昨天刚吃过」反复出现，偏好无法收敛，结论由个别人主导。问题不在于个人态度，而在于缺少收集偏好、公开规则的工具。
          </p>
        </Reveal>
        <Reveal>
          <WeChatChat />
        </Reveal>
      </section>

      {/* 3. 三个能力模块 */}
      <section className="page md-section" aria-labelledby="modules-title">
        <Reveal className="md-section-head">
          <div className="eyebrow">三个模块</div>
          <h2 id="modules-title">从表态到分配与排班的完整链路</h2>
          <p className="muted">决策结论形成后，账单与班表在同一流程内生成，无需切换其他工具。</p>
        </Reveal>
        <div className="md-modules">
          {MODULES.map((m) => (
            <Reveal className="md-module dg-card dg-card--hover" key={m.title} delay={80}>
              <div className="md-module__head">
                <div className="row-between row-2">
                  <span className="md-module__icon">
                    <Icon name={m.icon} size={20} />
                  </span>
                  <span className="num md-module__index">{m.index}</span>
                </div>
                <h3 className="md-module__title">{m.title}</h3>
                <p className="md-module__value">{m.value}</p>
              </div>
              {m.viz}
              <ul className="md-points">
                {m.points.map((p) => (
                  <li key={p}>
                    <Icon name="check" size={15} />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
              <Link href={m.href} className="md-module__link">
                进入模块
                <Icon name="arrow-right" size={15} />
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 4. 算法可信度 */}
      <section className="page md-section" aria-labelledby="algo-title">
        <Reveal className="md-section-head">
          <div className="eyebrow">结果可信度</div>
          <h2 id="algo-title">多数制与排序投票的胜者差异</h2>
          <p className="muted">
            只统计第一选择时，立场相近的两拨人会互相分票，使少数偏爱的选项胜出。Condorcet
            胜者是在一对一对比中赢过其余所有选项的方案；Schulze 方法通过两两对比的最强路径将其选出。
          </p>
        </Reveal>
        <Reveal>
          <AlgoExplainer />
        </Reveal>
        <div className="md-verify-note">
          <Icon name="shield" size={20} className="jade-text" />
          <p className="t-sm muted" style={{ flex: 1, minWidth: 220 }}>
            每份结果都带 sha256 完整性哈希，附匿名化选票导出；持凭据者可到复核页重算，核对选票与结果是否一致。
          </p>
          <Link href="/verify">
            <Button variant="secondary" size="sm" icon="shield">
              前往复核页
            </Button>
          </Link>
        </div>
      </section>

      {/* 5. 场景（Bento） */}
      <section className="page md-section" aria-labelledby="scenes-title">
        <Reveal className="md-section-head">
          <div className="eyebrow">适用场景</div>
          <h2 id="scenes-title">小群体中的常见决策</h2>
        </Reveal>
        <div className="md-scenes">
          {SCENES.map((s) => (
            <Reveal className={`md-scene ${s.wide ? 'md-scene--wide' : ''}`} key={s.title}>
              <span className="md-scene__icon">
                <Icon name={s.icon} size={18} />
              </span>
              <h3 className="md-scene__title">{s.title}</h3>
              <p className="md-scene__pain">{s.pain}</p>
              <div className="md-scene__foot">
                <span className="md-scene__module">{s.tag}</span>
                <Link href={s.href} className="md-scene__link">
                  查看
                  <Icon name="arrow-right" size={14} />
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 6. 品牌与团队 */}
      <section className="page md-section" aria-labelledby="biz-title">
        <Reveal className="md-biz">
          <BrandMark variant="mono" size={96} className="md-biz__mark" />
          <div className="stack-3">
            <div className="eyebrow" style={{ color: 'color-mix(in srgb, var(--on-ink) 68%, transparent)' }}>
              给品牌与团队
            </div>
            <h2 id="biz-title">面向品牌与团队的群体偏好测试</h2>
            <p className="muted">
              将包装、命名或定价选项纳入公开排序测试，邀请真实群体异步参与；回收排序结果后聚合偏好结论，结果附带可复核凭据，可导出用于内部洞察。
            </p>
            <div>
              <Link href="/pricing#enterprise">
                <Button variant="primary" size="md" icon="arrow-up-right">
                  查看合作方式
                </Button>
              </Link>
            </div>
          </div>
          <div className="stack-3">
            <ul className="md-biz__points">
              <li>选项以排序方式呈现，不只看第一选择</li>
              <li>聚合结果带两两对比与一致性说明</li>
              <li>凭据可导出，结论可被第三方核对</li>
            </ul>
          </div>
        </Reveal>
      </section>

      {/* 7. FAQ */}
      <section className="page md-section" aria-labelledby="faq-title">
        <div className="md-faq-layout">
          <Reveal className="md-faq-side">
            <div className="eyebrow">常见问题</div>
            <h2 id="faq-title">使用前你可能想了解</h2>
            <p className="muted">关于注册、选票隐私、结果复核与数据留存的常见疑问。</p>
          </Reveal>
          <FaqList />
        </div>
      </section>

      {/* 8. 底部 CTA */}
      <section className="page md-section--tight" aria-labelledby="cta-title">
        <Reveal>
          <div className="md-cta">
            <h2 id="cta-title">通过链接发起决策，收敛群体偏好</h2>
            <p className="muted">发起一个链接，参与者异步表态，结果可由任何人核对。</p>
            <div className="md-ctas" style={{ justifyContent: 'center' }}>
              <Link href="/new">
                <Button variant="primary" size="lg" icon="plus">
                  立即发起决策
                </Button>
              </Link>
              <Link href="/pricing">
                <Button variant="secondary" size="md">
                  查看定价
                </Button>
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
