/**
 * 公平分配：AA 分账 / 权重分摊 / 物品分配 / 房租分摊。
 * 输入变化后防抖调用预览接口；保存后进入只读查看态。
 * 编辑器、结果视图、草稿纯函数见 pages/split/。
 */
import { useEffect, useRef, useState } from 'react';
import { navigate } from '../lib/router';
import { api, errorText, isAbortError } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { toast } from '../lib/toast';
import { useAction, useDocTitle } from '../lib/hooks';
import { Button, CopyButton, EmptyState, Skeleton } from '../ui';
import './tools.css';

import {
  buildPayload,
  draftFromPayload,
  emptyDraft,
  KIND_LABEL,
  sampleDraft,
  validateDraft
} from './split/draft';
import { AssignEditor, BillEditor, RentEditor, ShareEditor, type PatchDraft } from './split/editors';
import { EditorToolbar } from './split/EditorToolbar';
import { ResultPanel } from './split/ResultPanel';
import { ReadOnlyView } from './split/ReadOnlyView';
import type { Draft, Kind, SplitDTO, SplitResult } from './split/types';

const PREVIEW_DELAY = 350;

export default function Split({ id }: { id?: string }) {
  const [kind, setKind] = useState<Kind>('bill');
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<Draft>(() => emptyDraft());
  const [result, setResult] = useState<SplitResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'edit' | 'view'>('edit');
  const [meta, setMeta] = useState<SplitDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [reloadSeq, setReloadSeq] = useState(0);
  const seqRef = useRef(0);
  useDocTitle(title.trim() || '分账与分配');

  /* 按 id 读取已保存方案，进入只读态 */
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoading(true);
    setLoadError(null);
    api
      .get<{ split: SplitDTO }>(`/api/splits/${id}`)
      .then((r) => {
        if (!alive) return;
        const sp = r.split;
        setMeta(sp);
        setKind(sp.kind);
        setTitle(sp.title);
        setResult(sp.result);
        setDraft(draftFromPayload(sp.kind, sp.payload));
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

  /* 实时预览：防抖 + 序号守卫；中止静默，失败清空旧结果避免误用；草稿未填齐时静默不请求 */
  useEffect(() => {
    if (mode !== 'edit' || loadError) {
      setPreviewing(false);
      return;
    }
    if (validateDraft(kind, draft)) {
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
        const payload = buildPayload(kind, draft);
        const res = await api.post<{ result: SplitResult }>(
          '/api/splits/preview',
          { kind, payload },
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
  }, [kind, draft, mode, loadError]);

  const { run, pending } = useAction(
    async () => {
      if (loadError) return;
      const invalid = validateDraft(kind, draft);
      if (invalid) throw new Error(invalid);
      const payload = buildPayload(kind, draft);
      const finalTitle = title.trim() || KIND_LABEL[kind];
      if (id) {
        const r = await api.patch<{ split: SplitDTO }>(`/api/splits/${id}`, {
          title: finalTitle,
          payload
        });
        setMeta(r.split);
        setResult(r.split.result);
      } else {
        const r = await api.post<{ split: SplitDTO }>('/api/splits', {
          kind,
          title: finalTitle,
          payload
        });
        navigate(`/split/${r.split.id}`);
      }
    },
    {
      onSuccess: () => toast.success(id ? '修改已保存' : '方案已保存'),
      onError: (e) => toast.error(errorText(e))
    }
  );

  const patchDraft: PatchDraft = (fn) => {
    setDraft((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  };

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
          <div className="eyebrow">公平分配 · FAIR SPLIT</div>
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
          <Button variant="primary" icon="check" loading={pending} onClick={run}>
            保存方案
          </Button>
        </div>
      )}
    </div>
  );
}
