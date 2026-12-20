/**
 * /new 新建决策向导：选方法/模板 → 写选项 → 设置并发布。
 * 拆分见 pages/new/：draft.ts（草稿与持久化）、validation.ts（分步校验）、
 * templates.ts（模板回填）、OptionEditor.tsx、SettingsEditor.tsx。
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { api, errorText } from '../lib/api';
import { useSession } from '../lib/session';
import { navigate, useLocation } from '../lib/router';
import { useAction, useDocTitle } from '../lib/hooks';
import { tempId } from '../lib/id';
import { toast } from '../lib/toast';
import { Badge, Button, Card, Chip, EmptyState, Icon, Panel, Steps } from '../ui';
import { METHOD_META, METHOD_LIST } from './decision/meta';
import type { Method } from './decision/types';
import {
  clearDraft,
  deadlineISO,
  draftIsEmpty,
  emptyOptions,
  persistDraft,
  readDraft,
  sampleDraft,
  type Draft
} from './new/draft';
import { validateDraft, type DraftErrors } from './new/validation';
import { applyTemplate, fetchTemplates, type TemplateItem } from './new/templates';
import { OptionEditor } from './new/OptionEditor';
import { SettingsEditor } from './new/SettingsEditor';
import './decision.css';

const STEPS = ['方法与模板', '选项', '设置与发布'];

export default function NewDecision() {
  useDocTitle('发起决策');
  const { user, loading: sessionLoading } = useSession();
  const { query } = useLocation();

  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(readDraft);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [spaces, setSpaces] = useState<{ id: string; name: string }[]>([]);
  const [tplLoading, setTplLoading] = useState(true);
  const [spacesLoading, setSpacesLoading] = useState(false);
  const [errors, setErrors] = useState<DraftErrors>({});

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const methodRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const tplId = typeof query.tpl === 'string' ? query.tpl : '';
  const spaceIdQuery = typeof query.spaceId === 'string' ? query.spaceId : '';

  /* 拉取模板；按 tpl 参数预填，模板带出后与模板无关的设置项回到默认值 */
  useEffect(() => {
    let alive = true;
    setTplLoading(true);
    fetchTemplates()
      .then((list) => {
        if (!alive) return;
        setTemplates(list);
        if (tplId) {
          const tpl = list.find((t) => t.id === tplId);
          if (tpl) setDraft((s) => applyTemplate(s, tpl));
        }
      })
      .catch((err) => {
        if (alive) toast.error(errorText(err));
      })
      .finally(() => {
        if (alive) setTplLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tplId]);

  /* 拉取本人空间列表 */
  useEffect(() => {
    if (!user) return;
    setSpacesLoading(true);
    api
      .get<{ items: { id: string; name: string }[] }>('/api/spaces')
      .then((res) => {
        setSpaces(res.items || []);
        if (spaceIdQuery) setDraft((s) => ({ ...s, spaceId: spaceIdQuery }));
      })
      .catch(() => setSpaces([]))
      .finally(() => setSpacesLoading(false));
  }, [user, spaceIdQuery]);

  /* 草稿自动落盘：刷新或误退出后可继续编辑 */
  useEffect(() => {
    persistDraft(draft);
  }, [draft]);

  /* 离开页面前，若草稿未提交则提示，避免误丢内容 */
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!draftIsEmpty(draftRef.current)) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  /* 校验失败后修改对应字段即清除该字段错误，避免按钮持续锁定；再次提交仍会完整校验 */
  const clearErrors = (keys: string[]) => {
    setErrors((prev) => {
      if (!keys.some((k) => k in prev)) return prev;
      const next = { ...prev };
      for (const k of keys) delete next[k];
      return next;
    });
  };

  const patch = (p: Partial<Draft>) => {
    setDraft((s) => ({ ...s, ...p }));
    const keys: string[] = [];
    if ('title' in p) keys.push('title');
    if ('deadlineMode' in p || 'deadlineCustom' in p) keys.push('deadline');
    if ('quorumPct' in p) keys.push('quorum');
    if ('maxPoints' in p) keys.push('maxPoints');
    if (keys.length) clearErrors(keys);
  };

  const setMethod = (method: Method) => {
    setDraft((s) => {
      const next: Draft = { ...s, method };
      if (method === 'yes_no') {
        next.options = [
          { id: 'yes', label: '赞成', note: '' },
          { id: 'no', label: '反对', note: '' },
          { id: 'abstain', label: '弃权', note: '' }
        ];
      } else if (s.method === 'yes_no') {
        next.options = emptyOptions(method);
      }
      return next;
    });
    setErrors({});
  };

  const updateOption = (id: string, optionPatch: Partial<Draft['options'][number]>) => {
    setDraft((s) => ({
      ...s,
      options: s.options.map((o) => (o.id === id ? { ...o, ...optionPatch } : o))
    }));
    clearErrors(['options']);
  };

  const addOption = () => {
    setDraft((s) => ({
      ...s,
      options: [...s.options, { id: tempId('option'), label: '', note: '' }]
    }));
    clearErrors(['options']);
  };

  const removeOption = (id: string) => {
    setDraft((s) => ({ ...s, options: s.options.filter((o) => o.id !== id) }));
    clearErrors(['options']);
  };

  const fillSample = () => {
    setDraft(sampleDraft());
    setErrors({});
  };

  const applyTemplateClick = (tpl: TemplateItem) => {
    setDraft((s) => applyTemplate(s, tpl));
    setErrors({});
  };

  /* 校验失败后把焦点移到首个标记为无效的控件 */
  const focusFirstInvalid = () => {
    const root = document.querySelector('.page');
    const invalid = root?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!invalid) return;
    const target = invalid.matches('input, select, textarea, [tabindex]')
      ? invalid
      : invalid.querySelector<HTMLElement>('input, select, textarea, [tabindex]');
    (target || invalid).focus();
  };

  /* 分步校验：错误就地显示，提交按钮在有错时锁定 */
  const validate = (): boolean => {
    const errs = validateDraft(draft, step);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      window.setTimeout(focusFirstInvalid, 0);
      return false;
    }
    return true;
  };

  /* 投票方式单选组键盘导航：方向键循环移动并选中，Home / End 跳转首尾（APG Radio Group） */
  const onMethodKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = METHOD_LIST.length - 1;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    if (next < 0) return;
    e.preventDefault();
    setMethod(METHOD_LIST[next]);
    methodRefs.current[next]?.focus();
  };

  const next = () => {
    if (!validate()) return;
    setStep((s) => Math.min(2, s + 1));
  };
  const back = () => setStep((s) => Math.max(0, s - 1));

  const submitAction = useAction(async () => {
    const payload = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      method: draft.method,
      options: draft.options.map((o) => ({ label: o.label.trim(), note: o.note.trim() })),
      settings: {
        anonymity: draft.anonymity,
        deadline: deadlineISO(draft.deadlineMode, draft.deadlineCustom),
        allowChange: draft.allowChange,
        liveResult: draft.liveResult,
        quorumPct: Number(draft.quorumPct) || 0,
        threshold: draft.threshold,
        guestAllowed: draft.guestAllowed,
        visibility: 'link',
        maxPoints: draft.maxPoints
      },
      spaceId: draft.spaceId || null
    };
    const res = await api.post<{ decision: { id: string } }>('/api/decisions', payload);
    clearDraft();
    toast.success('决策已创建，可复制链接发送给参与者。');
    navigate(`/d/${res.decision.id}`);
  });

  const submit = () => {
    if (!validate()) return;
    void submitAction.run();
  };

  const loginHref = `/login?next=${encodeURIComponent('/new')}`;
  const anonymous = !user && !sessionLoading;

  return (
    <div className="page" style={{ paddingBlock: '32px 80px' }}>
      <div className="stack-4" style={{ maxWidth: 760, margin: '0 auto' }}>
        <div className="row-between wrap">
          <div>
            <div className="eyebrow">发起决策</div>
            <h1 style={{ fontSize: 'var(--t-2xl)', marginTop: 8 }}>发起新决策</h1>
          </div>
          <Steps steps={STEPS} current={step} />
        </div>

        {anonymous && (
          <Card brand padSm>
            <div className="row row-2 wrap" style={{ justifyContent: 'space-between' }}>
              <div className="stack-1">
                <strong>登录后才能创建决策</strong>
                <span className="t-sm muted">已填写内容保存为本地草稿，登录后可继续编辑。</span>
              </div>
              <Button variant="primary" size="sm" icon="login" onClick={() => navigate(loginHref)}>
                登录
              </Button>
            </div>
          </Card>
        )}

        {step === 0 && (
          <div className="stack-5 anim-fade-up">
            <section>
              <h2 className="t-lg" style={{ marginBottom: 4 }}>
                选一个现成模板
              </h2>
              <p className="t-sm muted" style={{ marginBottom: 16 }}>
                选择场景模板后，标题、选项与方法自动填入，可按需修改。
              </p>
              {tplLoading ? (
                <div className="dg-empty">
                  <div className="dg-skel" style={{ width: 120, height: 120, borderRadius: 'var(--r-lg)' }} />
                </div>
              ) : templates.length === 0 ? (
                <EmptyState icon="inbox" title="暂无可用模板" desc="可直接选择投票方式开始。" />
              ) : (
                <div className="grid g2">
                  {templates.map((tpl) => {
                    const active = draft.title === tpl.title;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        className="dg-card dg-card--hover dg-card--pad-sm dg-tpl-card dg-tpl-card__btn"
                        data-active={active}
                        aria-pressed={active}
                        onClick={() => applyTemplateClick(tpl)}
                      >
                        <div className="row-between wrap" style={{ gap: 8 }}>
                          <strong>{tpl.title}</strong>
                          <Badge tone="outline">{METHOD_META[tpl.method]?.label || tpl.method}</Badge>
                        </div>
                        {tpl.description ? (
                          <p className="t-sm muted clamp-2" style={{ marginTop: 6 }}>
                            {tpl.description}
                          </p>
                        ) : null}
                        {tpl.tags?.length ? (
                          <div className="row row-2 wrap" style={{ marginTop: 10 }}>
                            {tpl.tags.map((tag) => (
                              <Chip key={tag}>{tag}</Chip>
                            ))}
                          </div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <h2 className="t-lg" style={{ marginBottom: 4 }}>
                投票方式
              </h2>
              <p className="t-sm muted" style={{ marginBottom: 16 }}>
                各投票方式对应不同适用场景，发布前可调整。
              </p>
              <div className="grid g2" role="radiogroup" aria-label="投票方式">
                {METHOD_LIST.map((m, i) => (
                  <button
                    ref={(el) => {
                      methodRefs.current[i] = el;
                    }}
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={draft.method === m}
                    tabIndex={draft.method === m ? 0 : -1}
                    className="dg-radiocard"
                    data-active={draft.method === m ? 'true' : 'false'}
                    onClick={() => setMethod(m)}
                    onKeyDown={(e) => onMethodKeyDown(e, i)}
                  >
                    <span className="dg-radiocard__icon">
                      <Icon name={METHOD_META[m].icon} size={18} />
                    </span>
                    <span className="grow">
                      <span className="dg-radiocard__title">{METHOD_META[m].label}</span>
                      <span className="dg-radiocard__desc">{METHOD_META[m].when}</span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="row row-2 wrap" style={{ marginTop: 16 }}>
                <Button variant="quiet" size="sm" icon="upload" onClick={fillSample}>
                  填入示例草稿
                </Button>
              </div>
            </section>

            <div className="row-between">
              <Button variant="ghost" onClick={back} disabled>
                上一步
              </Button>
              <Button variant="primary" onClick={next}>
                下一步：写选项
              </Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="stack-5 anim-fade-up">
            <section className="stack-3">
              <OptionEditor
                draft={draft}
                errors={errors}
                onUpdateOption={updateOption}
                onAddOption={addOption}
                onRemoveOption={removeOption}
              />
            </section>

            <div className="row-between">
              <Button variant="secondary" onClick={back}>
                上一步
              </Button>
              <Button variant="primary" onClick={next}>
                下一步：设置
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="stack-5 anim-fade-up">
            <SettingsEditor
              draft={draft}
              errors={errors}
              spaces={spaces}
              spacesLoading={spacesLoading}
              patch={patch}
            />

            <Panel>
              <div className="stack-2">
                <div className="eyebrow">确认信息</div>
                <dl className="dg-kv">
                  <dt>标题</dt>
                  <dd>{draft.title.trim() || '—'}</dd>
                </dl>
                <dl className="dg-kv">
                  <dt>方式</dt>
                  <dd>{METHOD_META[draft.method].label}</dd>
                </dl>
                <dl className="dg-kv">
                  <dt>选项</dt>
                  <dd>{draft.options.map((o) => o.label.trim() || '（未填）').join('、')}</dd>
                </dl>
                <dl className="dg-kv">
                  <dt>截止</dt>
                  <dd>
                    {draft.deadlineMode === 'none'
                      ? '不设截止'
                      : deadlineISO(draft.deadlineMode, draft.deadlineCustom)
                          ?.slice(0, 16)
                          .replace('T', ' ') || '—'}
                  </dd>
                </dl>
              </div>
            </Panel>

            <div className="row-between">
              <Button variant="secondary" onClick={back}>
                上一步
              </Button>
              <div className="row row-2">
                <Button variant="ghost" onClick={() => navigate('/app')}>
                  取消
                </Button>
                <Button
                  variant="primary"
                  loading={submitAction.pending}
                  onClick={submit}
                  disabled={anonymous || Object.keys(errors).length > 0}
                >
                  发布决策
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
