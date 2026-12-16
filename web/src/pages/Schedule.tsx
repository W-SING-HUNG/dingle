/**
 * 排班：成员 / 时间段 / 可用性矩阵 → 求解预览，输出班表、负载、违规与建议。
 * 编辑器、结果视图、草稿纯函数见 pages/schedule/。
 */
import { useEffect, useRef, useState } from 'react';
import { navigate } from '../lib/router';
import { api, errorText, fetchBlob, isAbortError } from '../lib/api';
import { downloadBlob } from '../lib/download';
import { fmtDateTime } from '../lib/format';
import { toast } from '../lib/toast';
import { useAction, useDocTitle } from '../lib/hooks';
import { Button, EmptyState, Skeleton } from '../ui';
import './tools.css';

import { buildPayload, draftFromPayload, emptyDraft, sampleDraft, validateDraft } from './schedule/draft';
import { ScheduleEditor } from './schedule/ScheduleEditor';
import { EditorToolbar } from './schedule/EditorToolbar';
import { ResultPanel } from './schedule/ResultPanel';
import { ReadOnlyView } from './schedule/ReadOnlyView';
import type { ScheduleDTO, SchedDraft, SchedResult } from './schedule/types';

const PREVIEW_DELAY = 500;

export default function Schedule({ id }: { id?: string }) {
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<SchedDraft>(() => emptyDraft());
  const [result, setResult] = useState<SchedResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'edit' | 'view'>('edit');
  const [meta, setMeta] = useState<ScheduleDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [reloadSeq, setReloadSeq] = useState(0);
  const seqRef = useRef(0);
  useDocTitle(title.trim() || '排班');

  /* 按 id 读取已保存排班，进入只读态 */
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoading(true);
    setLoadError(null);
    api
      .get<{ schedule: ScheduleDTO }>(`/api/schedules/${id}`)
      .then((r) => {
        if (!alive) return;
        const sp = r.schedule;
        setMeta(sp);
        setTitle(sp.title);
        setResult(sp.result);
        setDraft(draftFromPayload(sp.payload));
        setMode('view');
        setPreviewing(false);
        setErr(null);
      })
      .catch((e) => {
        if (alive) setLoadError(errorText(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [id, reloadSeq]);

  /* 实时求解预览：防抖 + 序号守卫；中止静默，失败清空旧结果避免误用；草稿未填齐时静默不请求 */
  useEffect(() => {
    if (mode !== 'edit' || loadError) {
      setPreviewing(false);
      return;
    }
    if (validateDraft(draft)) {
      setResult(null);
      setErr(null);
      setPreviewing(false);
      return;
    }
    const controller = new AbortController();
    const seq = ++seqRef.current;
    setPreviewing(true);
    const timer = window.setTimeout(async () => {
      try {
        const payload = buildPayload(draft);
        const res = await api.post<{ result: SchedResult }>(
          '/api/schedules/preview',
          { payload },
          { signal: controller.signal }
        );
        if (seqRef.current !== seq) return;
        setResult(res.result);
        setErr(null);
      } catch (e) {
        if (isAbortError(e)) return;
        if (seqRef.current !== seq) return;
        setResult(null);
        setErr(errorText(e));
      } finally {
        if (seqRef.current === seq) setPreviewing(false);
      }
    }, PREVIEW_DELAY);
    return () => {
      seqRef.current += 1;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft, mode, loadError]);

  const { run, pending } = useAction(
    async () => {
      if (loadError) return;
      const invalid = validateDraft(draft);
      if (invalid) throw new Error(invalid);
      const payload = buildPayload(draft);
      const finalTitle = title.trim() || '未命名排班';
      if (id) {
        const r = await api.post<{ schedule: ScheduleDTO }>(`/api/schedules/${id}/solve`, {
          payload
        });
        setMeta(r.schedule);
        setResult(r.schedule.result);
      } else {
        const r = await api.post<{ schedule: ScheduleDTO }>('/api/schedules', {
          title: finalTitle,
          payload
        });
        navigate(`/schedule/${r.schedule.id}`);
      }
    },
    {
      onSuccess: () => toast.success(id ? '排班已更新' : '排班已保存'),
      onError: (e) => toast.error(errorText(e))
    }
  );

  const { run: exportIcs, pending: icsPending } = useAction(
    async () => {
      if (!id) return;
      const { blob, filename } = await fetchBlob(`/api/schedules/${id}/ics`);
      downloadBlob(blob, filename || `${title.trim() || '排班'}.ics`);
    },
    { onError: (e) => toast.error(errorText(e)) }
  );

  const patchDraft = (fn: (d: SchedDraft) => void) => {
    setDraft((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  };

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
              <Button variant="primary" icon="refresh" onClick={() => setReloadSeq((n) => n + 1)}>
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
          <div className="eyebrow">排班 · SCHEDULE</div>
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
          showExportHint={mode === 'edit' && !id}
        />
      </div>

      {mode === 'edit' && (
        <div className="row row-2 tl-footer">
          <Button variant="primary" icon="check" loading={pending} onClick={run}>
            {id ? '保存修改' : '保存排班'}
          </Button>
        </div>
      )}
    </div>
  );
}
