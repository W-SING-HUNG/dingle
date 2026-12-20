/**
 * 公平分配：AA 分账 / 权重分摊 / 物品分配 / 房租分摊。
 * 编排逻辑（已存方案读取、防抖预览、保存、错误态）见 pages/usePlanEditor；域内纯函数见 pages/split/。
 */
import { useEffect, useState } from 'react';
import { navigate } from '../lib/router';
import { fmtDateTime } from '../lib/format';
import { Button, CopyButton, EmptyState, Icon, Skeleton } from '../ui';
import './tools.css';

import {
  buildPayload,
  draftFromPayload,
  emptyDraft,
  KIND_LABEL,
  sampleDraft,
  validateDraft
} from './split/draft';
import { AssignEditor, BillEditor, RentEditor, ShareEditor } from './split/editors';
import { EditorToolbar } from './split/EditorToolbar';
import { ResultPanel } from './split/ResultPanel';
import { ReadOnlyView } from './split/ReadOnlyView';
import { usePlanEditor } from './usePlanEditor';
import type { Draft, Kind, SplitDTO, SplitResult } from './split/types';

export default function Split({ id }: { id?: string }) {
  const [kind, setKind] = useState<Kind>('bill');
  const {
    title,
    setTitle,
    draft,
    setDraft,
    patchDraft,
    result,
    previewing,
    err,
    mode,
    setMode,
    meta,
    loadError,
    loading,
    reload,
    invalid,
    save: { run, pending }
  } = usePlanEditor<Draft, SplitDTO, SplitResult>(id, {
    emptyDraft,
    validate: (d) => validateDraft(kind, d),
    buildPayload: (d) => buildPayload(kind, d),
    previewPath: '/api/splits/preview',
    previewBody: (payload) => ({ kind, payload }),
    createPath: '/api/splits',
    createBody: (titleValue, payload) => ({ kind, title: titleValue, payload }),
    updatePath: (sid) => `/api/splits/${sid}`,
    updateBody: (titleValue, payload) => ({ title: titleValue, payload }),
    dtoOf: (body) => (body as { split: SplitDTO }).split,
    titleOf: (metaValue) => metaValue.title,
    draftFromMeta: (metaValue) => draftFromPayload(metaValue.kind, metaValue.payload),
    resultOfMeta: (metaValue) => metaValue.result,
    resultOfPreview: (res) => (res as { result: SplitResult }).result,
    titleFallback: KIND_LABEL[kind],
    previewDelay: 350,
    docTitleFallback: '分账与分配',
    savedMessage: '方案已保存',
    updatedMessage: '修改已保存',
    createRoute: (metaValue) => `/split/${metaValue.id}`
  });

  // 回读已保存方案时，本地 kind 必须跟随方案类型，否则共享/物品/房租方案会落到 AA 分账视图。
  useEffect(() => {
    if (meta?.kind) setKind(meta.kind);
  }, [meta]);

  const editor =
    kind === 'bill' ? (
      <BillEditor draft={draft} onPatch={patchDraft} />
    ) : kind === 'share' ? (
      <ShareEditor draft={draft} onPatch={patchDraft} />
    ) : kind === 'assign' ? (
      <AssignEditor draft={draft} onPatch={patchDraft} />
    ) : (
      <RentEditor draft={draft} onPatch={patchDraft} />
    );

  if (loadError) {
    return (
      <div className="page tl-page">
        <EmptyState
          icon="alert"
          title="方案读取失败"
          desc={loadError}
          action={
            <div className="row row-2">
              <Button variant="secondary" icon="arrow-left" onClick={() => navigate('/split')}>
                返回分账列表
              </Button>
              <Button variant="primary" icon="refresh" onClick={reload}>
                重试
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  if (loading && !meta) {
    return (
      <div className="page tl-page">
        <div className="tl-grid">
          <Skeleton lines={5} />
          <Skeleton lines={4} />
        </div>
      </div>
    );
  }

  return (
    <div className="page tl-page">
      <div className="tl-head">
        <div className="grow">
          <div className="eyebrow">公平分配</div>
          <h1>{mode === 'view' ? meta?.title || KIND_LABEL[kind] : KIND_LABEL[kind]}</h1>
          <p className="tl-sub">
            {mode === 'view' && meta?.createdAt
              ? `创建于 ${fmtDateTime(meta.createdAt)}`
              : '调整数字后，方案按算法实时重算。'}
          </p>
        </div>
        <div className="tl-head__actions">
          {mode === 'view' && id && (
            <>
              <CopyButton
                text={`${window.location.origin}/split/${id}`}
                label="复制分享链接"
                variant="quiet"
              />
              <Button variant="secondary" icon="edit" onClick={() => setMode('edit')}>
                编辑
              </Button>
            </>
          )}
        </div>
      </div>

      {mode === 'edit' && (
        <EditorToolbar
          title={title}
          onTitleChange={setTitle}
          kind={kind}
          onKindChange={setKind}
          onFillSample={() => setDraft(sampleDraft())}
        />
      )}

      <div className="tl-grid">
        <div>{mode === 'edit' ? editor : <ReadOnlyView kind={kind} draft={draft} />}</div>
        <ResultPanel previewing={previewing} err={err} result={result} kind={kind} />
      </div>

      {mode === 'edit' && (
        <div className="row row-2 tl-footer">
          {invalid && (
            <div className="tl-form-err" role="alert" aria-live="assertive">
              <Icon name="alert" size={13} />
              {invalid}
            </div>
          )}
          <Button variant="primary" icon="check" loading={pending} disabled={Boolean(invalid)} onClick={run}>
            保存方案
          </Button>
        </div>
      )}
    </div>
  );
}
