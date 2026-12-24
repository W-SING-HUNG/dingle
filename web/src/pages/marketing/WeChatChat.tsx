/**
 * 痛点对照区：左侧仿真群聊（散列、无结论），右侧定了决策结果面板（一次收敛）。
 * 不接接口，内容为静态示例文案。
 */
import { Avatar, Badge, Turnout } from '../../ui';

type Msg = { name: string; text: string };

const MSGS: Msg[] = [
  { name: '小雅', text: '周六晚上吃啥？' },
  { name: '阿航', text: '听你们的' },
  { name: '小满', text: '我都行啊' },
  { name: '大文', text: '昨天不是刚吃烧烤吗' },
  { name: '阿航', text: '要不吃火锅？' },
  { name: '小满', text: '…所以到底吃啥' }
];

const RESULT_ROWS = [
  { label: '潮汕牛肉火锅', value: 6, lead: true },
  { label: '烧烤', value: 3, lead: false },
  { label: '日料', value: 2, lead: false }
];

export function WeChatChat() {
  return (
    <div className="md-pair">
      <section className="md-pair__card" aria-label="没有结论的群聊示意">
        <div className="md-pair__head">
          <span className="md-pair__group-name">宿舍周末约饭群（6）</span>
          <Badge tone="outline">传统群聊 · 20 条消息，0 个结论</Badge>
        </div>
        <div className="md-chat">
          {MSGS.map((m, i) => (
            <div key={i} className="md-chat__row">
              <Avatar name={m.name} size="sm" />
              <div className="md-chat__body">
                <span className="md-chat__name">{m.name}</span>
                <span className="md-chat__bubble">{m.text}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="md-pair__arrow" aria-hidden="true">
        <svg viewBox="0 0 64 24" width="64" height="24">
          <line x1="2" y1="12" x2="50" y2="12" stroke="var(--line-strong)" strokeWidth="1.4" />
          <path d="M50 6 L60 12 L50 18" fill="none" stroke="var(--brand)" strokeWidth="1.6" />
        </svg>
      </div>

      <section className="md-pair__card md-pair__card--result" aria-label="定了决策结果面板示意">
        <div className="md-pair__head">
          <span className="md-pair__group-name">周六聚餐吃什么</span>
          <Badge tone="jade">定了 Dingle · 一次出结果</Badge>
        </div>
        <div className="row row-2">
          <Badge tone="outline">排序投票</Badge>
          <Turnout voted={6} total={6} label="参与率" />
        </div>
        <div className="md-pair__winner">
          <span className="t-xs muted">最终选定</span>
          <strong>潮汕牛肉火锅</strong>
        </div>
        <div className="dg-bars">
          {RESULT_ROWS.map((r) => (
            <div className="dg-bar" data-lead={r.lead ? 'true' : 'false'} key={r.label}>
              <div className="dg-bar__label">
                <span className="truncate">{r.label}</span>
              </div>
              <div className="dg-bar__value num">{r.value} 票</div>
              <div className="dg-bar__track">
                <div className="dg-bar__fill" style={{ width: `${(r.value / 6) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="md-pair__foot t-xs muted">规则公开 · 凭据可复核</div>
      </section>
    </div>
  );
}
