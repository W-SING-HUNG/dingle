/**
 * 排班：成员 / 时间段 / 可用性矩阵 → 求解预览，输出班表、负载、违规与建议。
 * 编排逻辑（已存方案读取、防抖预览、保存、错误态）见 pages/usePlanEditor；域内纯函数见 pages/schedule/。
 */
import { navigate } from '../lib/router';
import { errorText, fetchBlob } from '../lib/api';
import { downloadBlob } from '../lib/download';
import { fmtDateTime } from '../lib/format';
import { toast } from '../lib/toast';
import { useAction } from '../lib/hooks';
import { Button, EmptyState, Icon, Skeleton } from '../ui';
import './tools.css';

import { buildPayload, draftFromPayload, emptyDraft, sampleDraft, validateDraft } from './schedule/draft';
import { ScheduleEditor } from './schedule/ScheduleEditor';
import { EditorToolbar } from './schedule/EditorToolbar';
import { ResultPanel } from './schedule/ResultPanel';
import { ReadOnlyView } from './schedule/ReadOnlyView';
import { usePlanEditor } from './usePlanEditor';
import type { ScheduleDTO, SchedDraft, SchedResult } from './schedule/types';

export default function Schedule({ id }: { id?: string }) {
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
  } = usePlanEditor<SchedDraft, ScheduleDTO, SchedResult>(id, {
    emptyDraft,
    validate: validateDraft,
    buildPayload,
    previewPath: '/api/schedules/preview',
    previewBody: (payload) => ({ payload }),
    createPath: '/api/schedules',
    createBody: (titleValue, payload) => ({ title: titleValue, payload }),
    updatePath: (sid) => `/api/schedules/${sid}`,
    updateBody: (titleValue, payload) => ({ title: titleValue, payload }),
    dtoOf: (body) => (body as { schedule: ScheduleDTO }).schedule,
    titleOf: (metaValue) => metaValue.title,
    draftFromMeta: (metaValue) => draftFromPayload(metaValue.payload),
    resultOfMeta: (metaValue) => metaValue.result,
    resultOfPreview: (res) => (res as { result: SchedResult }).result,
    titleFallback: '未命名排班',
    previewDelay: 500,
    docTitleFallback: '排班',
    savedMessage: '排班已保存',
    updatedMessage: '排班已更新',
    createRoute: (metaValue) => `/schedule/${metaValue.id}`
  });

  const { run: exportIcs, pending: icsPending } = useAction(
    async () => {
      if (!id) return;
      const { blob, filename } = await fetchBlob(`/api/schedules/${id}/ics`);
      downloadBlob(blob, filename || `${title.trim() || '排班'}.ics`);
    },
    { onError: (e) => toast.error(errorText(e)) }
  );

  if (loadError) {
    return (
      <div className="page tl-page">
        <EmptyState
          icon="alert"
          title="排班读取失败"
          desc={loadError}
          action={
            <div className="row row-2">
              <Button variant="secondary" icon="arrow-left" onClick={() => navigate('/schedule')}>
                返回排班列表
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
          <div className="eyebrow">排班</div>
          <h1>{mode === 'view' ? meta?.title || '排班' : '排班'}</h1>
          <p className="tl-sub">
            {mode === 'view' && meta?.createdAt
              ? `创建于 ${fmtDateTime(meta.createdAt)}`
              : '调整成员、时间段与可用性后，班表自动重新求解。'}
          </p>
        </div>
        <div className="tl-head__actions">
          {mode === 'view' && id && (
            <Button
              variant="secondary"
              icon="download"
              loading={icsPending}
              onClick={exportIcs}
              aria-label="下载 .ics 日历文件"
            >
              下载 .ics
            </Button>
          )}
          {mode === 'view' && (
            <Button variant="secondary" icon="edit" onClick={() => setMode('edit')}>
              编辑
            </Button>
          )}
        </div>
      </div>

      {mode === 'edit' && (
        <EditorToolbar title={title} onTitleChange={setTitle} onFillSample={() => setDraft(sampleDraft())} />
      )}

      <div className="tl-grid">
        <div className="stack-5">
          {mode === 'edit' ? (
            <ScheduleEditor draft={draft} onPatch={patchDraft} />
          ) : (
            <ReadOnlyView draft={draft} />
          )}
        </div>
        <ResultPanel
          previewing={previewing}
          err={err}
          result={result}
          draft={draft}
          title={mode === 'view' ? meta?.title || title : title}
          showExportHint={mode === 'edit' && !id}
        />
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
            {id ? '保存修改' : '保存排班'}
          </Button>
        </div>
      )}
    </div>
  );
}
