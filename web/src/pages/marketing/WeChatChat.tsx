/**
 * 痛点区：用纯 CSS 气泡还原一段微信群对话。
 * 不接接口，内容为静态示例文案。
 */

type Msg = { who: 'them' | 'me'; text: string };

const MSGS: Msg[] = [
  { who: 'them', text: '晚上吃什么？' },
  { who: 'me', text: '听你的' },
  { who: 'them', text: '我都行' },
  { who: 'me', text: '那吃火锅？' },
  { who: 'them', text: '昨天刚吃' },
  { who: 'me', text: '……那最终吃什么' }
];

export function WeChatChat() {
  return (
    <div className="md-chat" role="list" aria-label="一段没有结论的群聊示意">
      {MSGS.map((m, i) => (
        <div key={i} role="listitem" className={`md-chat__row ${m.who === 'me' ? 'md-chat__row--me' : ''}`}>
          <span className="md-chat__bubble">{m.text}</span>
        </div>
      ))}
    </div>
  );
}
