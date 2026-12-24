/**
 * 分账编辑表单：AA 分账 / 权重分摊 / 物品分配 / 房租分摊。
 * 各面板只读写草稿对应切片，通过 onPatch 提交不可变更新；成组输入以 fieldset + legend 分组。
 */
import { Button, Checkbox, Field, IconButton, Input, Panel, Select } from '../../ui';
import { tempId } from '../../lib/id';
import { fmtCents } from '../../lib/format';
import type { Draft } from './types';

export type PatchDraft = (fn: (d: Draft) => void) => void;

interface EditorProps {
  draft: Draft;
  onPatch: PatchDraft;
}

/* ------------------------------ AA 分账 ------------------------------ */

export function BillEditor({ draft, onPatch }: EditorProps) {
  const members = draft.bill.members;
  const expenses = draft.bill.expenses;
  const totalCents = expenses.reduce((s, e) => s + Math.round((Number(e.amountYuan) || 0) * 100), 0);

  return (
    <div className="stack-4">
      <Panel>
        <fieldset className="tl-fieldset">
          <legend className="tl-fieldset__legend">参与成员</legend>
          <div className="tl-mem">
            {members.map((m, i) => (
              <div className="tl-mem-row" key={m.id}>
                <span className="tl-mem-row__idx num" aria-hidden="true">
                  {i + 1}
                </span>
                <Input
                  className="grow"
                  value={m.name}
                  aria-label="成员名字"
                  placeholder="名字"
                  maxLength={24}
                  onChange={(e) =>
                    onPatch((d) => {
                      const target = d.bill.members.find((x) => x.id === m.id);
                      if (target) target.name = e.target.value;
                    })
                  }
                />
                <IconButton
                  name="trash"
                  label="删除成员"
                  disabled={members.length <= 2}
                  onClick={() =>
                    onPatch((d) => {
                      d.bill.members = d.bill.members.filter((x) => x.id !== m.id);
                      d.bill.expenses.forEach((e) => {
                        e.participants = e.participants.filter((p) => p !== m.id);
                      });
                    })
                  }
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            className="tl-addbtn"
            onClick={() =>
              onPatch((d) => {
                d.bill.members.push({ id: tempId('m'), name: '' });
              })
            }
          >
            <span aria-hidden="true">＋</span> 添加成员
          </button>
        </fieldset>
      </Panel>

      <Panel>
        <fieldset className="tl-fieldset">
          <legend className="tl-fieldset__legend">支出记录</legend>
          {expenses.length > 0 && (
            <div className="tl-panel__head tl-panel__head--hint">
              <span className="tl-panel__hint">
                共 {expenses.length} 笔 · 合计 <span className="num">{fmtCents(totalCents)}</span>
              </span>
            </div>
          )}
          <div className="tl-exp-list">
            {expenses.map((e, idx) => {
              const allIn = members.length > 0 && members.every((m) => e.participants.includes(m.id));
              return (
                <div className="tl-exp" key={e.id}>
                  <div className="tl-exp-row">
                    <span className="tl-exp-idx num" aria-hidden="true">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <Input
                      className="grow"
                      value={e.label}
                      aria-label="支出说明"
                      placeholder="支出说明，比如：火锅晚饭"
                      onChange={(ev) =>
                        onPatch((d) => {
                          const t = d.bill.expenses.find((x) => x.id === e.id);
                          if (t) t.label = ev.target.value;
                        })
                      }
                    />
                    <div className="dg-input-group tl-exp-amt">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        aria-label="金额（元）"
                        placeholder="0.00"
                        value={e.amountYuan}
                        className="tl-amount-input"
                        onChange={(ev) =>
                          onPatch((d) => {
                            const t = d.bill.expenses.find((x) => x.id === e.id);
                            if (t) t.amountYuan = ev.target.value;
                          })
                        }
                      />
                      <span className="dg-input-suffix">元</span>
                    </div>
                    <IconButton
                      name="trash"
                      label="删除支出"
                      onClick={() =>
                        onPatch((d) => {
                          d.bill.expenses = d.bill.expenses.filter((x) => x.id !== e.id);
                        })
                      }
                    />
                  </div>
                  <div className="tl-exp-row tl-exp-row--meta">
                    <label className="tl-exp-field">
                      <span className="tl-field-label">付款人</span>
                      <Select
                        aria-label="付款人"
                        value={e.payer}
                        onChange={(ev) =>
                          onPatch((d) => {
                            const t = d.bill.expenses.find((x) => x.id === e.id);
                            if (t) t.payer = ev.target.value;
                          })
                        }
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name || '未命名'}
                          </option>
                        ))}
                      </Select>
                    </label>
                    <div className="tl-exp-field tl-exp-field--grow">
                      <div className="tl-exp-field__head">
                        <span className="tl-field-label">参与分摊</span>
                        <button
                          type="button"
                          className="tl-mini"
                          onClick={() =>
                            onPatch((d) => {
                              const t = d.bill.expenses.find((x) => x.id === e.id);
                              if (!t) return;
                              t.participants = allIn ? [] : d.bill.members.map((m) => m.id);
                            })
                          }
                        >
                          {allIn ? '清空' : '全选'}
                        </button>
                      </div>
                      <div className="tl-chips" role="group" aria-label="参与分摊成员">
                        {members.map((m) => (
                          <span
                            className={`tl-chip ${e.participants.includes(m.id) ? 'is-on' : ''}`}
                            key={m.id}
                          >
                            <Checkbox
                              checked={e.participants.includes(m.id)}
                              label={m.name || '未命名'}
                              onChange={(v) =>
                                onPatch((d) => {
                                  const t = d.bill.expenses.find((x) => x.id === e.id);
                                  if (!t) return;
                                  t.participants = v
                                    ? [...t.participants, m.id]
                                    : t.participants.filter((p) => p !== m.id);
                                })
                              }
                            />
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            className="tl-addbtn"
            onClick={() =>
              onPatch((d) => {
                const first = d.bill.members[0]?.id ?? '';
                d.bill.expenses.push({
                  id: tempId('e'),
                  label: '',
                  payer: first,
                  amountYuan: '',
                  participants: d.bill.members.map((m) => m.id)
                });
              })
            }
          >
            <span aria-hidden="true">＋</span> 添加支出
          </button>
        </fieldset>
      </Panel>
    </div>
  );
}

/* ------------------------------ 权重分摊 ------------------------------ */

export function ShareEditor({ draft, onPatch }: EditorProps) {
  const members = draft.share.members;
  return (
    <Panel>
      <fieldset className="tl-fieldset">
        <legend className="tl-fieldset__legend">分摊设置</legend>
        <div className="stack-4">
          <div className="tl-row">
            <Field label="总额" className="grow">
              <div className="dg-input-group">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  aria-label="总额（元）"
                  value={draft.share.totalYuan}
                  onChange={(e) =>
                    onPatch((d) => {
                      d.share.totalYuan = e.target.value;
                    })
                  }
                />
                <span className="dg-input-suffix">元</span>
              </div>
            </Field>
            <Field label="单位说明" className="grow">
              <Input
                aria-label="单位说明"
                placeholder="月租 / 餐费 / 团建"
                value={draft.share.unit}
                onChange={(e) =>
                  onPatch((d) => {
                    d.share.unit = e.target.value;
                  })
                }
              />
            </Field>
          </div>

          <div className="tl-list">
            {members.map((m) => (
              <div className="tl-row" key={m.id}>
                <Input
                  className="grow"
                  value={m.name}
                  aria-label="成员名字"
                  placeholder="名字"
                  maxLength={24}
                  onChange={(e) =>
                    onPatch((d) => {
                      const t = d.share.members.find((x) => x.id === m.id);
                      if (t) t.name = e.target.value;
                    })
                  }
                />
                <Field label="权重">
                  <Input
                    type="number"
                    min="0"
                    step="0.1"
                    aria-label="权重"
                    value={m.weight}
                    className="tl-weight-input"
                    onChange={(e) =>
                      onPatch((d) => {
                        const t = d.share.members.find((x) => x.id === m.id);
                        if (t) t.weight = e.target.value;
                      })
                    }
                  />
                </Field>
                <IconButton
                  name="trash"
                  label="删除成员"
                  disabled={members.length <= 1}
                  onClick={() =>
                    onPatch((d) => {
                      d.share.members = d.share.members.filter((x) => x.id !== m.id);
                    })
                  }
                />
              </div>
            ))}
          </div>
          <Button
            variant="quiet"
            size="sm"
            icon="plus"
            className="tl-add"
            onClick={() =>
              onPatch((d) => {
                d.share.members.push({ id: tempId('m'), name: '', weight: '1.0' });
              })
            }
          >
            添加成员
          </Button>
        </div>
      </fieldset>
    </Panel>
  );
}

/* ------------------------------ 物品分配 ------------------------------ */

export function AssignEditor({ draft, onPatch }: EditorProps) {
  const items = draft.assign.items;
  const members = draft.assign.members;

  const togglePref = (memberId: string, itemId: string) => {
    onPatch((d) => {
      const list = d.assign.preferences[memberId] || [];
      d.assign.preferences[memberId] = list.includes(itemId)
        ? list.filter((x) => x !== itemId)
        : [...list, itemId];
    });
  };

  const movePref = (memberId: string, index: number, dir: -1 | 1) => {
    onPatch((d) => {
      const list = [...(d.assign.preferences[memberId] || [])];
      const target = index + dir;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      d.assign.preferences[memberId] = list;
    });
  };

  return (
    <div className="stack-5">
      <Panel>
        <fieldset className="tl-fieldset">
          <legend className="tl-fieldset__legend">待分配物品</legend>
          <div className="tl-list">
            {items.map((it) => (
              <div className="tl-row" key={it.id}>
                <Input
                  className="grow"
                  value={it.label}
                  aria-label="物品名称"
                  placeholder="物品 / 座位"
                  onChange={(e) =>
                    onPatch((d) => {
                      const t = d.assign.items.find((x) => x.id === it.id);
                      if (t) t.label = e.target.value;
                    })
                  }
                />
                <IconButton
                  name="trash"
                  label="删除物品"
                  onClick={() =>
                    onPatch((d) => {
                      d.assign.items = d.assign.items.filter((x) => x.id !== it.id);
                      Object.values(d.assign.preferences).forEach((list) => {
                        const idx = list.indexOf(it.id);
                        if (idx >= 0) list.splice(idx, 1);
                      });
                    })
                  }
                />
              </div>
            ))}
          </div>
          <Button
            variant="quiet"
            size="sm"
            icon="plus"
            className="tl-add"
            onClick={() =>
              onPatch((d) => {
                d.assign.items.push({ id: tempId('i'), label: '' });
              })
            }
          >
            添加物品
          </Button>
        </fieldset>
      </Panel>

      <Panel>
        <fieldset className="tl-fieldset">
          <legend className="tl-fieldset__legend">成员与偏好顺序</legend>
          <div className="tl-panel__head tl-panel__head--hint">
            <span className="tl-panel__hint">勾选物品加入偏好，可上下调整顺位</span>
          </div>
          <div className="tl-list">
            {members.map((m) => {
              const pref = draft.assign.preferences[m.id] || [];
              return (
                <div className="tl-pref" key={m.id}>
                  <div className="tl-pref__row">
                    <Input
                      className="grow"
                      value={m.name}
                      aria-label="成员名字"
                      placeholder="名字"
                      maxLength={24}
                      onChange={(e) =>
                        onPatch((d) => {
                          const t = d.assign.members.find((x) => x.id === m.id);
                          if (t) t.name = e.target.value;
                        })
                      }
                    />
                    <IconButton
                      name="trash"
                      label="删除成员"
                      disabled={members.length <= 1}
                      onClick={() =>
                        onPatch((d) => {
                          d.assign.members = d.assign.members.filter((x) => x.id !== m.id);
                          delete d.assign.preferences[m.id];
                        })
                      }
                    />
                  </div>
                  <div className="tl-pref__chips">
                    {items.map((it) => (
                      <Checkbox
                        key={it.id}
                        checked={pref.includes(it.id)}
                        label={it.label || '未命名'}
                        onChange={() => togglePref(m.id, it.id)}
                      />
                    ))}
                  </div>
                  {pref.length > 0 && (
                    <div className="tl-pref-order">
                      {pref.map((itemId, idx) => {
                        const it = items.find((x) => x.id === itemId);
                        return (
                          <span className="tl-pref-order__chip" key={itemId}>
                            <span className="tl-pref-order__idx">{idx + 1}.</span>
                            {it?.label || itemId}
                            <span className="tl-pref-order__actions">
                              <IconButton
                                name="chevron-up"
                                label="上移"
                                size={13}
                                disabled={idx === 0}
                                onClick={() => movePref(m.id, idx, -1)}
                              />
                              <IconButton
                                name="chevron-down"
                                label="下移"
                                size={13}
                                disabled={idx === pref.length - 1}
                                onClick={() => movePref(m.id, idx, 1)}
                              />
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <Button
            variant="quiet"
            size="sm"
            icon="plus"
            className="tl-add"
            onClick={() =>
              onPatch((d) => {
                const id = tempId('m');
                d.assign.members.push({ id, name: '' });
                d.assign.preferences[id] = [];
              })
            }
          >
            添加成员
          </Button>
        </fieldset>
      </Panel>
    </div>
  );
}

/* ------------------------------ 房租分摊 ------------------------------ */

export function RentEditor({ draft, onPatch }: EditorProps) {
  const rooms = draft.rent.rooms;
  const members = draft.rent.members;
  return (
    <div className="stack-5">
      <Panel>
        <fieldset className="tl-fieldset">
          <legend className="tl-fieldset__legend">房间与居住人</legend>
          <div className="tl-list">
            {rooms.map((r) => (
              <div className="tl-row" key={r.id}>
                <Input
                  className="grow"
                  value={r.label}
                  aria-label="房间名称"
                  placeholder="主卧 / 次卧"
                  onChange={(e) =>
                    onPatch((d) => {
                      const t = d.rent.rooms.find((x) => x.id === r.id);
                      if (t) t.label = e.target.value;
                    })
                  }
                />
                <div className="dg-input-group">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    aria-label="房间价值（元）"
                    value={r.valueYuan}
                    className="tl-amount-input"
                    onChange={(e) =>
                      onPatch((d) => {
                        const t = d.rent.rooms.find((x) => x.id === r.id);
                        if (t) t.valueYuan = e.target.value;
                      })
                    }
                  />
                  <span className="dg-input-suffix">元</span>
                </div>
                <Select
                  aria-label="居住人"
                  value={r.occupantId}
                  onChange={(e) =>
                    onPatch((d) => {
                      const t = d.rent.rooms.find((x) => x.id === r.id);
                      if (t) t.occupantId = e.target.value;
                    })
                  }
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name || '未命名'}
                    </option>
                  ))}
                </Select>
                <IconButton
                  name="trash"
                  label="删除房间"
                  onClick={() =>
                    onPatch((d) => {
                      d.rent.rooms = d.rent.rooms.filter((x) => x.id !== r.id);
                    })
                  }
                />
              </div>
            ))}
          </div>
          <Button
            variant="quiet"
            size="sm"
            icon="plus"
            className="tl-add"
            onClick={() =>
              onPatch((d) => {
                const first = d.rent.members[0]?.id ?? '';
                d.rent.rooms.push({ id: tempId('r'), label: '', valueYuan: '', occupantId: first });
              })
            }
          >
            添加房间
          </Button>
        </fieldset>
      </Panel>

      <Panel>
        <fieldset className="tl-fieldset">
          <legend className="tl-fieldset__legend">成员</legend>
          <div className="tl-list">
            {members.map((m) => (
              <div className="tl-row" key={m.id}>
                <Input
                  className="grow"
                  value={m.name}
                  aria-label="成员名字"
                  placeholder="名字"
                  maxLength={24}
                  onChange={(e) =>
                    onPatch((d) => {
                      const t = d.rent.members.find((x) => x.id === m.id);
                      if (t) t.name = e.target.value;
                    })
                  }
                />
                <IconButton
                  name="trash"
                  label="删除成员"
                  disabled={members.length <= 1}
                  onClick={() =>
                    onPatch((d) => {
                      d.rent.members = d.rent.members.filter((x) => x.id !== m.id);
                    })
                  }
                />
              </div>
            ))}
          </div>
          <Button
            variant="quiet"
            size="sm"
            icon="plus"
            className="tl-add"
            onClick={() =>
              onPatch((d) => {
                d.rent.members.push({ id: tempId('m'), name: '' });
              })
            }
          >
            添加成员
          </Button>
        </fieldset>
      </Panel>
    </div>
  );
}
