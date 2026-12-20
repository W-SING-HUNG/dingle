/**
 * 前端测试共享夹具：构造最小可用的 DecisionDTO 与选项。
 */
import type { DecisionDTO } from '../pages/decision/types';

/**
 * 构造决策选项夹具；默认返回甲 / 乙两个选项。
 * @param {[string, string][]} [ids] [id, label] 列表
 * @returns {{ id: string, label: string }[]} 选项数组
 */
export function makeOptions(
  ids: [string, string][] = [
    ['o1', '甲选项'],
    ['o2', '乙选项']
  ]
): { id: string; label: string; note?: string }[] {
  return ids.map(([id, label]) => ({ id, label }));
}

/**
 * 构造最小可用的 DecisionDTO 夹具；overrides 浅合并到默认字段。
 * @param {Partial<DecisionDTO>} [overrides] 覆盖字段
 * @returns {DecisionDTO} 决策夹具
 */
export function makeDecision(overrides: Partial<DecisionDTO> = {}): DecisionDTO {
  const base: DecisionDTO = {
    id: 'd1',
    spaceId: null,
    spaceName: null,
    title: '测试决策',
    description: '',
    method: 'single_choice',
    options: makeOptions(),
    settings: {
      anonymity: 'none',
      deadline: null,
      allowChange: true,
      visibility: 'link',
      liveResult: true,
      quorumPct: 0,
      threshold: 'majority',
      guestAllowed: true,
      maxPoints: 100
    },
    status: 'open',
    owner: null,
    createdAt: new Date().toISOString(),
    closedAt: null,
    deadline: null,
    participantCount: 0,
    invitedCount: 0,
    votedCount: 0,
    participationPct: 0,
    myParticipant: null,
    myBallot: null,
    canManage: false,
    result: null,
    shareUrl: '',
    participants: null,
    notVotedCount: null
  };
  return { ...base, ...overrides, settings: { ...base.settings, ...(overrides.settings || {}) } };
}
