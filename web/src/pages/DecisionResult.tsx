/**
 * /d/:id/result — 可对外分享的决策结果页：结论、排名、矩阵、凭据、决策卡导出。
 * 页面壳只做编排，结论与明细分别落在 decision/result/ 模块。
 */
import { Link, navigate } from '../lib/router';
import { ApiError } from '../lib/api';
import { useDocTitle } from '../lib/hooks';
import { Badge, Button, Card, EmptyState, Panel } from '../ui';
import { METHOD_META } from './decision/meta';
import { useDecision } from './decision/useDecision';
import { ResultSummary } from './decision/result/ResultSummary';
import { ResultDetails } from './decision/result/ResultDetails';
import { useEvidence } from './decision/result/useEvidence';
import { DecisionCardCanvas } from './decision/DecisionCardCanvas';
import './decision.css';

type Props = { id?: string };

export default function DecisionResult({ id }: Props) {
  const { decision, result, loading, error, reload } = useDecision(id);
  const evidence = useEvidence(id);
  useDocTitle(decision ? `${decision.title} · 结果` : '决策结果');

  if (loading) {
    return (
      <div className="page" style={{ paddingBlock: '40px' }}>
        <div className="dg-skel" style={{ height: 360, borderRadius: 'var(--r-lg)' }} />
      </div>
    );
  }

  const loadError = error instanceof ApiError ? { status: error.status, message: error.message } : null;

  if (loadError || !decision) {
    if (loadError?.status === 404) {
      return (
        <div className="page" style={{ paddingBlock: '80px' }}>
          <EmptyState
            icon="inbox"
            title="决策不存在"
            desc="链接无效，或该决策已被删除。请核对链接，或返回首页。"
          />
        </div>
      );
    }
    if (loadError?.status === 403) {
      return (
        <div className="page" style={{ paddingBlock: '80px' }}>
          <EmptyState icon="lock" title="结果暂不公开" desc="该决策结束后公布结果。" />
        </div>
      );
    }
    return (
      <div className="page" style={{ paddingBlock: '80px' }}>
        <EmptyState
          icon="alert"
          title="加载失败"
          desc={loadError?.message || '网络连接异常，请检查网络后重试。'}
          action={
            <Button variant="secondary" onClick={reload}>
              重新加载
            </Button>
          }
        />
      </div>
    );
  }

  if (decision.status === 'canceled') {
    return (
      <div className="page" style={{ paddingBlock: '80px' }}>
        <EmptyState icon="alert" title="决策已被取消" desc="该决策不再生效。" />
      </div>
    );
  }

  if (!result) {
    return (
      <div className="page" style={{ paddingBlock: '80px' }}>
        <EmptyState
          icon="inbox"
          title="结果尚未生成"
          desc={decision.status === 'open' ? '决策进行中，结束后在此公布结果。' : '暂无有效选票'}
          action={
            <Button variant="secondary" onClick={() => navigate(`/d/${id}`)}>
              返回决策页
            </Button>
          }
        />
      </div>
    );
  }

  const isYesNo = decision.method === 'yes_no';

  return (
    <div className="page" style={{ paddingBlock: '28px 80px' }}>
      <div className="stack-5" style={{ maxWidth: 1080, margin: '0 auto' }}>
        <h1 className="sr-only">{decision.title} · 决策结果</h1>
        <div className="row-between wrap">
          <Link className="t-sm muted" href={`/d/${id}`}>
            ← 返回决策页
          </Link>
          <Badge tone="outline">{METHOD_META[decision.method].label}</Badge>
        </div>

        <ResultSummary decision={decision} result={result} />

        <div className="dg-detail-grid">
          <ResultDetails decision={decision} result={result} />
          <Card className="stack-4" padSm>
            <h2 className="t-lg">决策卡</h2>
            <DecisionCardCanvas decision={decision} result={result} />
            <Panel className="stack-2">
              <div className="eyebrow">复核与导出</div>
              <p className="t-sm muted">凭据包含选项、选票与结果哈希，可独立重算复核。</p>
              <div className="row row-2 wrap">
                <Button
                  size="sm"
                  variant="secondary"
                  icon="download"
                  loading={evidence.pending}
                  onClick={() => evidence.run()}
                >
                  导出凭据 JSON
                </Button>
                <Link href={`/verify?decisionId=${id}`}>
                  <Button size="sm" variant="quiet" icon="shield">
                    前往复核页
                  </Button>
                </Link>
              </div>
            </Panel>
          </Card>
        </div>

        {isYesNo && (
          <Panel outline>
            <span className="t-sm muted">本结果仅为群体共识记录，不替代业主大会、股东会等法定决议程序。</span>
          </Panel>
        )}
      </div>
    </div>
  );
}
