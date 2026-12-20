/**
 * 复核页状态控制器：文本 / 凭据 / 结果 / 错误 / 读取态，
 * 复核提交、示例载入、文件读取、清空与凭据下载。
 */
import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../../../lib/api';
import { toast } from '../../../lib/toast';
import { useAction, useAsync } from '../../../lib/hooks';
import { downloadJson } from '../../../lib/download';
import type { Evidence } from '../types';
import { MAX_EVIDENCE_BYTES, MAX_EVIDENCE_LABEL, parseEvidence } from './parse';
import type { VerifyResult } from './VerifyResultCard';

export function useVerifyController(decisionId?: string) {
  const [text, setText] = useState('');
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const showcase = useAsync<{ items: { id: string }[] }>(() => api.get('/api/insights/showcase'), []);
  const exampleAvailable = (showcase.data?.items?.length ?? 0) > 0;

  useEffect(() => {
    if (showcase.error) toast.error(errorText(showcase.error));
  }, [showcase.error]);

  const applyText = (value: string) => {
    setText(value);
    setResult(null);
    setError(null);
    if (new Blob([value]).size > MAX_EVIDENCE_BYTES) {
      setEvidence(null);
      setError(`凭据内容超出大小上限（${MAX_EVIDENCE_LABEL}），请核对后重试`);
      return;
    }
    try {
      setEvidence(parseEvidence(value));
    } catch (e) {
      setEvidence(null);
      setError(e instanceof Error ? e.message : '凭据格式无效');
    }
  };

  const verify = useAction(
    async (target?: Evidence) => {
      let ev: Evidence | null = target || evidence;
      if (!ev) {
        try {
          const parsed = parseEvidence(text);
          setEvidence(parsed);
          ev = parsed;
        } catch (e) {
          setError(e instanceof Error ? e.message : '凭据格式无效');
          return;
        }
      }
      const res = await api.post<VerifyResult>(`/api/decisions/${ev.decisionId}/verify`, {
        evidence: ev
      });
      setResult(res);
      return res;
    },
    {
      onSuccess: (res) => {
        if (!res) return;
        if (res.valid) toast.success('复核通过，哈希一致');
        else toast.error('哈希不一致：选票或结果已被改动，或凭据来自不同版本。');
      },
      onError: (e) => {
        const msg = errorText(e);
        setError(msg);
        toast.error(msg);
      }
    }
  );

  /* 从结果页带 ?decisionId= 进来：拉取凭据并自动复核一次 */
  useEffect(() => {
    if (!decisionId) return;
    const ctrl = new AbortController();
    (async () => {
      try {
        const ev = await api.get<{ evidence: Evidence }>(`/api/decisions/${decisionId}/evidence`, {
          signal: ctrl.signal
        });
        if (ctrl.signal.aborted) return;
        setEvidence(ev.evidence);
        setText(JSON.stringify(ev.evidence, null, 2));
        setFileName('');
        await verify.run(ev.evidence);
      } catch (e) {
        if (!ctrl.signal.aborted) setError(errorText(e));
      }
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decisionId]);

  const loadExample = useAction(
    async () => {
      const list = await api.get<{ items: { id: string }[] }>('/api/insights/showcase');
      const first = list.items?.[0];
      if (!first) {
        setError('暂无已结束的公开决策');
        return;
      }
      const ev = await api.get<{ evidence: Evidence }>(`/api/decisions/${first.id}/evidence`);
      setEvidence(ev.evidence);
      setText(JSON.stringify(ev.evidence, null, 2));
      setFileName('');
      await verify.run(ev.evidence);
    },
    { onError: (e) => setError(errorText(e)) }
  );

  const onFile = (file: File | undefined) => {
    if (!file || reading) return;
    if (file.size > MAX_EVIDENCE_BYTES) {
      setError(`凭据文件超出大小上限（${MAX_EVIDENCE_LABEL}），请核对后重试`);
      return;
    }
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setReading(false);
      applyText(String(reader.result || ''));
      setFileName(file.name);
    };
    reader.onerror = () => {
      setReading(false);
      setError('文件读取失败，请重新选择');
    };
    reader.readAsText(file);
  };

  const clearAll = () => {
    setText('');
    setEvidence(null);
    setResult(null);
    setError(null);
    setFileName('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const downloadEvidence = () => {
    if (!evidence) return;
    downloadJson(evidence, `dingle-${evidence.decisionId}-evidence.json`);
    toast.success('凭据 JSON 已下载');
  };

  return {
    text,
    evidence,
    result,
    error,
    fileName,
    reading,
    fileRef,
    exampleAvailable,
    verify,
    loadExample,
    applyText,
    onFile,
    clearAll,
    downloadEvidence
  };
}
