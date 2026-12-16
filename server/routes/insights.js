/**
 * 公开聚合洞察 + 模板库 + 示例数据。
 * 只暴露聚合值，绝不泄露单条决策内容或任何个人信息。
 */
import { all, get } from '../db.js';
import { safeJsonParse } from '../http.js';
import { templatesDto } from '../templates.js';

const METHOD_LABEL = {
  single_choice: '单选',
  approval: '批准投票',
  ranking: '排序投票',
  score: '评分',
  budget: '预算投票',
  yes_no: '表决'
};

export function register(router) {
  router.get('/api/insights/overview', (ctx) => {
    const decisions = get('SELECT COUNT(*) AS c FROM decisions').c;
    const closed = get("SELECT COUNT(*) AS c FROM decisions WHERE status = 'closed'").c;
    const participants = get('SELECT COUNT(*) AS c FROM participants').c;
    const ballots = get('SELECT COUNT(*) AS c FROM ballots').c;
    const options = get(
      'SELECT COALESCE(SUM(CASE WHEN json_valid(options_json) THEN json_array_length(options_json) ELSE 0 END), 0) AS c FROM decisions'
    ).c;
    const splits = get('SELECT COUNT(*) AS c FROM splits').c;
    const schedules = get('SELECT COUNT(*) AS c FROM schedules').c;

    const closedRows = all(
      "SELECT created_at, closed_at FROM decisions WHERE status = 'closed' AND closed_at IS NOT NULL"
    );
    const hours = closedRows
      .map((r) => (Date.parse(r.closed_at) - Date.parse(r.created_at)) / 3_600_000)
      .filter((h) => Number.isFinite(h) && h >= 0)
      .sort((a, b) => a - b);
    const median = hours.length
      ? hours.length % 2
        ? hours[Math.floor(hours.length / 2)]
        : (hours[hours.length / 2 - 1] + hours[hours.length / 2]) / 2
      : 0;

    const methodRows = all('SELECT method, COUNT(*) AS c FROM decisions GROUP BY method ORDER BY c DESC');
    const methodMix = methodRows.map((r) => ({
      method: r.method,
      label: METHOD_LABEL[r.method] || r.method,
      count: r.c
    }));

    // 按服务器本地日历日聚合：用户看到的“每天”应当是他所在时区的自然日
    const pad = (v) => String(v).padStart(2, '0');
    const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const series = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      series.push({ date: localDay(d), count: 0, ballots: 0 });
    }
    const byDay = new Map(
      all(
        "SELECT substr(datetime(created_at, 'localtime'), 1, 10) AS d, COUNT(*) AS c FROM decisions GROUP BY d"
      ).map((r) => [r.d, r.c])
    );
    const ballotsByDay = new Map(
      all(
        "SELECT substr(datetime(created_at, 'localtime'), 1, 10) AS d, COUNT(*) AS c FROM ballots GROUP BY d"
      ).map((r) => [r.d, r.c])
    );
    for (const point of series) {
      point.count = byDay.get(point.date) || 0;
      point.ballots = ballotsByDay.get(point.date) || 0;
    }

    ctx.json(200, {
      decisionsTotal: decisions,
      closedTotal: closed,
      participantsTotal: participants,
      ballotsTotal: ballots,
      optionsTotal: options,
      splitsTotal: splits,
      schedulesTotal: schedules,
      medianResolveHours: Math.round(median * 10) / 10,
      methodMix,
      dailySeries: series,
      generatedAt: new Date().toISOString()
    });
  });

  router.get('/api/templates', (ctx) => {
    ctx.json(200, { items: templatesDto() });
  });

  /** 落地页用的公开样例（已结束、允许链接访问、只给结果摘要） */
  router.get('/api/insights/showcase', (ctx) => {
    const rows = all(
      `SELECT d.* FROM decisions d
        WHERE d.status = 'closed' AND d.result_json IS NOT NULL
          AND CASE WHEN json_valid(d.settings_json)
            THEN COALESCE(json_extract(d.settings_json, '$.visibility'), 'link')
            ELSE 'link' END = 'link'
        ORDER BY d.closed_at DESC LIMIT 6`
    );
    const items = rows.map((row) => {
      const result = safeJsonParse(row.result_json, null);
      const voted = get('SELECT COUNT(*) AS c FROM ballots WHERE decision_id = ?', row.id).c;
      return {
        id: row.id,
        title: row.title,
        method: row.method,
        methodLabel: METHOD_LABEL[row.method] || row.method,
        voted,
        winnerLabel:
          result?.ranking?.find((r) => r.optionId === result.winner)?.label ||
          result?.ranking?.[0]?.label ||
          null,
        participantCount: result?.counts?.participants || voted,
        closedAt: row.closed_at,
        explanation: (result?.explanation || []).slice(0, 2)
      };
    });
    ctx.json(200, { items });
  });
}
