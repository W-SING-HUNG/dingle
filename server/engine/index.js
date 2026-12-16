// 引擎统一出口：决策投票、公平分配、排班、哈希。
export { stableStringify, contentHash } from './hash.js';
export { tally, validateBallot } from './rank.js';
export { computeBill, computeShare, computeAssign, computeRent, computeSplit } from './fairness.js';
export { solveSchedule } from './schedule.js';
