// 동작별 권한 (IR-02 역할별 접근, LR-05): 누가 호출할 수 있고, 인자 중 어느 값이 '본인'이어야 하는지.
// 화면이 보낸 사용자 ID를 믿지 않고 세션 사용자와 비교한다 → 다른 사람 행세 불가.
import type { ActionName } from '../src/domain/registry';
import type { Role, User } from '../src/domain/types';

export class PermissionError extends Error {}

type Rule = (me: User, args: unknown[], demoMode: boolean) => void;

const need = (cond: unknown, msg = '권한이 없습니다.') => {
  if (!cond) throw new PermissionError(msg);
};
const role = (me: User, ...roles: Role[]) => need(roles.includes(me.role), '이 역할로는 할 수 없는 동작입니다.');
const self = (me: User, id: unknown) => need(id === me.user_id, '본인 계정으로만 처리할 수 있습니다.');

export const RULES: Record<ActionName, Rule> = {
  createRequest: (me, [input]) => {
    role(me, 'CUSTOMER');
    self(me, (input as { customerId?: unknown } | null)?.customerId);
  },
  acceptRequest: (me, [, agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  arrive: (me, [, agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  updateQueue: (me, [, agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  markReady: (me, [, agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  confirmComplete: (me, [, as, actorId]) => (role(me, 'CUSTOMER', 'AGENT'), need(as === me.role), self(me, actorId)),
  cancelRequest: (me, [, as, actorId]) => (role(me, 'CUSTOMER', 'AGENT'), need(as === me.role), self(me, actorId)),
  submitReview: (me, [, customerId]) => (role(me, 'CUSTOMER'), self(me, customerId)),
  reportRequest: (me, [, customerId]) => (role(me, 'CUSTOMER'), self(me, customerId)),
  runSettlement: (me, [agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  resolveDispute: (me) => role(me, 'ADMIN'),
  setUserStatus: (me) => role(me, 'ADMIN'),
  // 시간 초과(FAILED)는 원래 서버 스케줄러 몫 (SSAD API-11). 시연 모드에서만 시연 패널 버튼 허용
  failRequest: (me, _args, demoMode) => need(demoMode || me.role === 'ADMIN', '시연 모드에서만 사용할 수 있습니다.'),
  // 피드백 대응 (SSRD v0.5)
  verifyAgent: (me, [agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  attachArrivalProof: (me, [, agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  reportSiteIssue: (me, [, agentId]) => (role(me, 'AGENT'), self(me, agentId)),
  resolveSiteIssue: (me) => role(me, 'ADMIN'),
  createPost: (me, [authorId]) => (role(me, 'CUSTOMER', 'AGENT'), self(me, authorId)),
  toggleLike: (me, [, userId]) => (role(me, 'CUSTOMER', 'AGENT'), self(me, userId)),
};
