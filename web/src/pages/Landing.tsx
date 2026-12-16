/**
 * 落地页 `/`：首屏、痛点、三大能力、算法可信度、场景、B 端入口、FAQ、底部 CTA。
 * 顶部导航与页脚由 App.tsx 统一渲染，本页不再绘制。
 */
import type { ReactNode } from 'react';
import { Link } from '../lib/router';
import { useDocTitle } from '../lib/hooks';
import { Button } from '../ui/core';
import { Icon, type IconName } from '../ui/Icon';
import './landing.css';
import { HeroDemo, TrustStrip } from './marketing/HeroDemo';
import { WeChatChat } from './marketing/WeChatChat';
import { AlgoExplainer } from './marketing/AlgoExplainer';
import { DecisionViz, SplitViz, ScheduleViz } from './marketing/ModuleViz';
import { Reveal } from './marketing/Reveal';

/* ---------------- 三大能力模块 ---------------- */

type Module = {
  icon: IconName;
  title: string;
  value: string;
  points: string[];
  href: string;
  viz: ReactNode;
};

const MODULES: Module[] = [
  {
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
    icon: 'scale',
    title: '公平分配',
    value: '按算法结清分摊与分配，不依赖口头协商。',
    points: [
      'AA 分账输出最少转账笔数的结清方案',
      '权重分摊用最大余数法，合计精确到分',
      '物品座位按序列独裁分配，并给出是否零眼红（envy-free）的检验结论'
    ],
    href: '/split',
    viz: <SplitViz />
  },
  {
    icon: 'calendar',
    title: '排班排值日',
    value: '把每个人的可用时间和约束交给求解器，排出均衡的班表。',
    points: [
      '明确不可用绝不排上，优先/避开档位单独处理',
      '约束每人班次上下限与连续上班天数',
      '输出公平度评分、班次分布与冲突清单'
    ],
    href: '/schedule',
    viz: <ScheduleViz />
  }
];

/* ---------------- 场景卡 ---------------- */

const SCENES: { quote: string; pain: string; module: string }[] = [
  {
    quote: '每周谁倒垃圾，协商了一学期',
    pain: '宿舍轮流值日，出勤不均，排班依赖口头协商。',
    module: '排班模块'
  },
  {
    quote: '选项不一致，最终沿用既往安排',
    pain: '参与者意见分散，举手表决后少数意见难以被采纳。',
    module: '决策模块'
  },
  {
    quote: '目的地与预算分摊，意见分散',
    pain: '目的地难以确定，返程后的账目分摊不清。',
    module: '决策 + 分账'
  },
  {
    quote: '活动方案取舍，表决后仍有异议',
    pain: '社团选择方向时，少数派无法判断结果的形成依据。',
    module: '决策模块'
  },
  {
    quote: '值班表分配不均，班次集中在部分人身上',
    pain: '团队轮值手动安排，班次不均，公平性无法说明。',
    module: '排班模块'
  },
  {
    quote: '包装方案比较，缺少偏好依据',
    pain: '品牌需要在真实群体中获取偏好，而非由内部决定。',
    module: '群体偏好测试'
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

export default function Landing() {
  useDocTitle('首页');
  return (
    <>
      {/* 1. 首屏 */}
      <section className="page md-hero" aria-labelledby="hero-title">
        <div className="md-hero__copy">
          <div className="eyebrow">MIT 开源 · 群体决策与公平分配</div>
          <h1 id="hero-title">
            <span className="nowrap">群体决策</span>
            <br />
            <span className="nowrap">公平分配引擎</span>
          </h1>
          <p className="md-hero__sub">
            一群人，三分钟，一个都服气的决定。通过链接发起投票，规则公开，结果可独立复核。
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

      {/* 2. 痛点 */}
      <section className="page md-section" aria-labelledby="pain-title">
        <Reveal className="md-pain">
          <WeChatChat />
          <div className="md-pain__statement">
            <div className="eyebrow">熟悉的场面</div>
            <h2 id="pain-title">20 条消息，0 个决定</h2>
            <p className="muted">
              「听你的」「我都行」「昨天刚吃过」等回应反复出现，偏好无法收敛，结论由个别人主导，其余成员存在异议。
              问题不在于个人态度，而在于缺少收集偏好、公开规则的工具。
            </p>
          </div>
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
                <span className="md-module__icon">
                  <Icon name={m.icon} size={20} />
                </span>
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
            每份结果都带 sha256 完整性哈希，附匿名化选票导出；持凭据者可到复核页重算，
            核对选票与结果是否一致。
          </p>
          <Link href="/verify">
            <Button variant="secondary" size="sm" icon="shield">
              前往复核页
            </Button>
          </Link>
        </div>
      </section>

      {/* 5. 场景 */}
      <section className="page md-section" aria-labelledby="scenes-title">
        <Reveal className="md-section-head">
          <div className="eyebrow">适用场景</div>
          <h2 id="scenes-title">小群体中的常见决策</h2>
        </Reveal>
        <div className="md-scenes">
          {SCENES.map((s, i) => (
            <Reveal className="md-scene" key={s.quote} delay={i * 60}>
              <div className="md-scene__quote">「{s.quote}」</div>
              <p className="md-scene__pain">{s.pain}</p>
              <div className="md-scene__module">{s.module}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 6. 商业可信区（B 端入口） */}
      <section className="page md-section" aria-labelledby="biz-title">
        <Reveal className="md-biz">
          <div className="stack-3">
            <div className="eyebrow" style={{ color: 'color-mix(in srgb, var(--on-ink) 68%, transparent)' }}>
              给品牌与团队
            </div>
            <h2 id="biz-title">面向品牌与团队的群体偏好测试</h2>
            <p className="muted">
              将包装、命名或定价选项纳入公开排序测试，邀请真实群体异步参与；
              回收排序结果后聚合偏好结论，结果附带可复核凭据，可导出用于内部洞察。
            </p>
          </div>
          <div className="stack-3">
            <ul className="md-biz__points">
              <li>选项以排序方式呈现，不只看第一选择</li>
              <li>聚合结果带两两对比与一致性说明</li>
              <li>凭据可导出，结论可被第三方核对</li>
            </ul>
            <Link href="/pricing#enterprise">
              <Button variant="ghost" size="md" icon="arrow-up-right" style={{ color: 'var(--on-ink)' }}>
                查看合作方式
              </Button>
            </Link>
          </div>
        </Reveal>
      </section>

      {/* 7. FAQ */}
      <section className="page md-section" aria-labelledby="faq-title">
        <Reveal className="md-section-head">
          <div className="eyebrow">常见问题</div>
          <h2 id="faq-title">常见问题</h2>
        </Reveal>
        <div className="md-faq">
          {FAQS.map((f) => (
            <details key={f.q}>
              <summary>
                {f.q}
                <Icon name="chevron-down" size={16} className="md-faq-chevron" />
              </summary>
              <div className="md-faq__body">{f.a}</div>
            </details>
          ))}
        </div>
      </section>

      {/* 8. 底部 CTA */}
      <section className="page md-section--tight" aria-labelledby="cta-title">
        <Reveal>
          <div className="md-cta dg-card dg-card--ink">
            <h2 id="cta-title">通过链接发起决策，收敛群体偏好</h2>
            <p className="muted">发起一个链接，参与者异步表态，结果可由任何人核对。</p>
            <div className="md-ctas" style={{ justifyContent: 'center' }}>
              <Link href="/new">
                <Button variant="primary" size="lg" icon="plus">
                  发起决策
                </Button>
              </Link>
              <Link href="/pricing">
                <Button variant="ghost" size="md" style={{ color: 'var(--on-ink)' }}>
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
