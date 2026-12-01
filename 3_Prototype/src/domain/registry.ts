import {
  acceptRequest,
  arrive,
  cancelRequest,
  confirmComplete,
  createRequest,
  failRequest,
  markReady,
  reportRequest,
  resolveDispute,
  runSettlement,
  setUserStatus,
  submitReview,
  updateQueue,
  verifyAgent,
  attachArrivalProof,
  reportSiteIssue,
  resolveSiteIssue,
  createPost,
  toggleLike,
} from './actions';
import type { DB } from './types';

// 클라이언트·서버가 함께 쓰는 유스케이스 목록 (= Backend API 오퍼레이션, SSAD 3.3). v0.5: 피드백 대응 6개 추가
// 화면은 이름 + 인자로 호출하고, 서버는 같은 함수를 자기 DB에 실행한다.
// 모든 함수의 형태: (db, ...args, now)  — setUserStatus 처럼 now 가 없는 함수는 무시한다.
export const ACTIONS = {
  createRequest,
  acceptRequest,
  arrive,
  updateQueue,
  markReady,
  confirmComplete,
  cancelRequest,
  failRequest,
  submitReview,
  reportRequest,
  resolveDispute,
  setUserStatus,
  runSettlement,
  verifyAgent,
  attachArrivalProof,
  reportSiteIssue,
  resolveSiteIssue,
  createPost,
  toggleLike,
} as const;

export type ActionName = keyof typeof ACTIONS;
type Params<K extends ActionName> = (typeof ACTIONS)[K] extends (db: DB, ...a: infer A) => unknown ? A : never;
/** 마지막 now 인자를 뺀 인자 목록 */
export type ActionArgs<K extends ActionName> = Params<K> extends [...infer P, number] ? P : Params<K>;
export type ActionResult<K extends ActionName> = ReturnType<(typeof ACTIONS)[K]>;

export const isActionName = (name: string): name is ActionName => Object.prototype.hasOwnProperty.call(ACTIONS, name);

/** db 를 직접 변경하며 실행 (호출자가 복사본을 넘긴다) */
export function runAction<K extends ActionName>(db: DB, name: K, args: ActionArgs<K>, now: number): ActionResult<K> {
  const fn = ACTIONS[name] as unknown as (db: DB, ...a: unknown[]) => ActionResult<K>;
  return fn(db, ...(args as unknown[]), now);
}
