import { Navigate, useParams } from 'react-router-dom';
import { requestOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { useDB } from '../../data/store';
import { Completion } from './Completion';
import { LiveQueue } from './LiveQueue';
import { MatchingStatus } from './MatchingStatus';

/**
 * 고객의 요청 상세 — 상태에 따라 화면을 자동 전환한다.
 * 대행자 탭에서 상태가 바뀌면 storage 이벤트로 즉시 다음 화면으로 넘어감 (LR-01).
 *   REQUESTED · MATCHED · CANCELLED  → UI-05 매칭 현황
 *   WAITING · READY · FAILED         → UI-06 실시간 대기 현황
 *   COMPLETED · DISPUTED             → UI-07 완료 및 리뷰
 */
export function RequestTracker() {
  const { requestId } = useParams();
  const db = useDB();
  const me = useSessionUserId();
  const req = requestOf(db, requestId);
  if (!req || req.customer_id !== me) return <Navigate to="/c" replace />;

  switch (req.status) {
    case 'REQUESTED':
    case 'MATCHED':
    case 'CANCELLED':
      return <MatchingStatus req={req} />;
    case 'WAITING':
    case 'READY':
    case 'FAILED':
      return req.status === 'FAILED' && req.queue_start_no === undefined ? <MatchingStatus req={req} /> : <LiveQueue req={req} />;
    case 'COMPLETED':
    case 'DISPUTED':
      return <Completion req={req} />;
  }
}
