/**
 * 公平分配 / 排班工具页共享编排：已存方案读取、防抖预览、草稿补丁、保存动作与错误态。
 * 域差异（分配方式、求解规则、接口路径）由页面通过契约回调注入，hook 不感知具体业务字段。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText, isAbortError } from '../lib/api';
import { toast } from '../lib/toast';
import { useAction, useDocTitle } from '../lib/hooks';
import { navigate } from '../lib/router';

/**
 * 域契约：由各页面按自身草稿类型、元信息类型与接口路径注入。
 * @typeParam D 编辑态草稿类型
 * @typeParam M 已存方案元信息类型（DTO）
 * @typeParam R 计算结果类型
 */
export interface PlanEditorContract<D, M, R> {
  /** 空草稿工厂 */
  emptyDraft: () => D;
  /** 保存前校验；返回 null 表示通过，返回文案为就地展示的校验错误 */
  validate: (draft: D) => string | null;
  /** 组装提交 payload */
  buildPayload: (draft: D) => unknown;
  /** 预览接口路径 */
  previewPath: string;
  /** 预览请求体 */
  previewBody: (payload: unknown) => Record<string, unknown>;
  /** 新建接口路径 */
  createPath: string;
  /** 新建请求体 */
  createBody: (title: string, payload: unknown) => Record<string, unknown>;
  /** 已有方案更新接口路径 */
  updatePath: (id: string) => string;
  /** 更新请求体；标题缺省时由后端保留原值 */
  updateBody: (title: string, payload: unknown) => Record<string, unknown>;
  /** 从响应体提取元信息 */
  dtoOf: (body: unknown) => M;
  /** 元信息中的标题 */
  titleOf: (meta: M) => string;
  /** 由已存元信息回填草稿 */
  draftFromMeta: (meta: M) => D;
  /** 元信息中的已存结果 */
  resultOfMeta: (meta: M) => R | null;
  /** 预览响应中的结果 */
  resultOfPreview: (body: unknown) => R;
  /** 标题缺省文案 */
  titleFallback: string;
  /** 预览防抖间隔（毫秒） */
  previewDelay: number;
  /** 文档标题缺省文案 */
  docTitleFallback: string;
  /** 新建保存成功提示 */
  savedMessage: string;
  /** 更新保存成功提示 */
  updatedMessage: string;
  /** 新建成功后跳转的路由 */
  createRoute: (meta: M) => string;
}

/**
 * 工具页编排 hook。
 * @param id 路由参数中的方案标识；缺省表示新建态
 * @param contract 域契约回调
 */
export function usePlanEditor<D, M, R>(id: string | undefined, contract: PlanEditorContract<D, M, R>) {
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState<D>(() => contract.emptyDraft());
  const [result, setResult] = useState<R | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'edit' | 'view'>('edit');
  const [meta, setMeta] = useState<M | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [reloadSeq, setReloadSeq] = useState(0);
  const seqRef = useRef(0);

  const contractRef = useRef(contract);
  useEffect(() => {
    contractRef.current = contract;
  }, [contract]);

  useDocTitle(title.trim() || contract.docTitleFallback);

  /* 按 id 读取已保存方案，进入只读态 */
  useEffect(() => {
    if (!id) return;
    let alive = true;
    setLoading(true);
    setLoadError(null);
    api
      .get<unknown>(contractRef.current.updatePath(id))
      .then((body) => {
        if (!alive) return;
        const m = contractRef.current.dtoOf(body);
        setMeta(m);
        setTitle(contractRef.current.titleOf(m));
        setResult(contractRef.current.resultOfMeta(m));
        setDraft(contractRef.current.draftFromMeta(m));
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

  /* 实时预览：防抖 + 序号守卫；中止静默，失败清空上一次结果避免误用；草稿未填齐时静默不请求 */
  useEffect(() => {
    const c = contractRef.current;
    if (mode !== 'edit' || loadError) {
      setPreviewing(false);
      return;
    }
    if (c.validate(draft)) {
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
        const payload = c.buildPayload(draft);
        const res = await api.post<unknown>(c.previewPath, c.previewBody(payload), {
          signal: controller.signal
        });
        if (seqRef.current !== seq) return;
        setResult(c.resultOfPreview(res));
        setErr(null);
      } catch (e) {
        if (isAbortError(e)) return;
        if (seqRef.current !== seq) return;
        setResult(null);
        setErr(errorText(e));
      } finally {
        if (seqRef.current === seq) setPreviewing(false);
      }
    }, c.previewDelay);
    return () => {
      seqRef.current += 1;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft, mode, loadError]);

  const { run, pending } = useAction(
    async () => {
      const c = contractRef.current;
      if (loadError) return;
      const invalid = c.validate(draft);
      if (invalid) throw new Error(invalid);
      const payload = c.buildPayload(draft);
      const finalTitle = title.trim() || c.titleFallback;
      if (id) {
        const body = await api.patch<unknown>(c.updatePath(id), c.updateBody(finalTitle, payload));
        const m = c.dtoOf(body);
        setMeta(m);
        setResult(c.resultOfMeta(m));
      } else {
        const body = await api.post<unknown>(c.createPath, c.createBody(finalTitle, payload));
        const m = c.dtoOf(body);
        navigate(c.createRoute(m));
      }
    },
    {
      onSuccess: () =>
        toast.success(id ? contractRef.current.updatedMessage : contractRef.current.savedMessage),
      onError: (e) => toast.error(errorText(e))
    }
  );

  /** 结构化克隆草稿后提交不可变补丁 */
  const patchDraft = useCallback((fn: (d: D) => void) => {
    setDraft((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  }, []);

  const reload = useCallback(() => setReloadSeq((n) => n + 1), []);

  /** 编辑态下当前草稿的校验错误；null 表示可保存 */
  const invalid = mode === 'edit' && !loadError ? contract.validate(draft) : null;

  return {
    title,
    setTitle,
    draft,
    setDraft,
    result,
    setResult,
    previewing,
    err,
    mode,
    setMode,
    meta,
    loadError,
    loading,
    reload,
    patchDraft,
    invalid,
    save: { run, pending }
  };
}
