/**
 * /verify — 结果复核：粘贴或上传凭据 JSON，重算哈希，核对结果是否被篡改。
 * 页面壳负责编排，状态与动作来自 decision/verify/useVerify。
 */
import { Button, Card, EmptyState, Field, Panel, Steps, Textarea } from '../ui';
import { useLocation } from '../lib/router';
import { useDocTitle } from '../lib/hooks';
import { MAX_EVIDENCE_LABEL } from './decision/verify/parse';
import { useVerifyController } from './decision/verify/useVerify';
import { VerifyResultCard } from './decision/verify/VerifyResultCard';
import './decision.css';

export default function Verify() {
  const { query } = useLocation();
  const {
    text,
    evidence,
    result,
    error,
    fileName,
    reading,
    fileRef,
    applyText,
    onFile,
    verify,
    clearAll,
    downloadEvidence,
    loadExample,
    exampleAvailable
  } = useVerifyController(query.decisionId);
  useDocTitle('结果复核');

  const step = result ? 2 : verify.pending ? 1 : 0;

  return (
    <div className="page" style={{ paddingBlock: '28px 80px' }}>
      <div className="vf-shell">
        <header className="vf-head">
          <div className="eyebrow">可验证</div>
          <h1 className="vf-head__title">决策结果复核</h1>
          <p className="t-sm muted">
            粘贴或上传导出的凭据 JSON，系统按相同选票数据独立重算，并核对哈希是否一致。
          </p>
          <Steps steps={['输入凭据', '独立重算', '核对一致']} current={step} />
        </header>

        <div className="vf-grid">
          <Card className="stack-4" padSm>
            <Field
              label="凭据 JSON"
              error={error ?? undefined}
              hint={`支持整份导出文件，或只粘贴其中的凭据内容；单个凭据不超过 ${MAX_EVIDENCE_LABEL}`}
            >
              <Textarea
                aria-label="凭据 JSON"
                rows={10}
                value={text}
                placeholder='{"decisionId":"…","method":"ranking","options":[],"ballots":[],"result":{…},"hash":"sha256:…"}'
                onChange={(e) => applyText(e.target.value)}
              />
            </Field>

            <div className="row row-2 wrap">
              <Button
                variant="secondary"
                size="sm"
                icon="upload"
                disabled={reading}
                onClick={() => fileRef.current?.click()}
              >
                选择本地 .json 文件
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                aria-label="选择凭据文件"
                onChange={(e) => onFile(e.target.files?.[0])}
              />
              {fileName && <span className="t-xs muted nowrap">已选：{fileName}</span>}
              <span className="grow" />
              {exampleAvailable ? (
                <Button
                  variant="quiet"
                  size="sm"
                  icon="sparkles"
                  loading={loadExample.pending}
                  onClick={() => loadExample.run()}
                >
                  载入公开决策凭据
                </Button>
              ) : (
                <span className="t-xs muted">暂无已结束的公开决策</span>
              )}
            </div>

            <div className="vf-actions">
              <Button
                variant="primary"
                loading={verify.pending}
                disabled={!evidence || reading}
                onClick={() => verify.run()}
              >
                开始复核
              </Button>
              {result && (
                <Button
                  variant="secondary"
                  size="sm"
                  icon="refresh"
                  disabled={verify.pending}
                  onClick={() => verify.run()}
                >
                  重新复核
                </Button>
              )}
              {evidence && (
                <Button variant="quiet" size="sm" icon="download" onClick={downloadEvidence}>
                  下载凭据
                </Button>
              )}
              <Button variant="quiet" size="sm" icon="trash" onClick={clearAll} disabled={!text && !evidence}>
                清空
              </Button>
            </div>
          </Card>

          <div className="stack-4">
            {result ? (
              <VerifyResultCard result={result} />
            ) : (
              <Panel className="vf-result-empty">
                <EmptyState
                  icon="shield"
                  title="等待凭据输入"
                  desc="粘贴或选择凭据文件后，点击「开始复核」"
                />
              </Panel>
            )}

            <Panel outline>
              <div className="eyebrow">复核原理</div>
              <ul className="vf-principle">
                <li>结果哈希由决策 id、方法、选项和每张选票规范化后计算得出。</li>
                <li>任一票被改动、删除或替换，哈希都会随之改变；独立重算即可核对结果是否被篡改。</li>
                <li>复核在本地按相同规则重算，不改动原始选票与已公布结果。</li>
              </ul>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
