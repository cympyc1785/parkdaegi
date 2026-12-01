import type { CSSProperties, ReactNode } from 'react';
import { NOMINAL_FLOW, PAYMENT_LABEL, STATUS_LABEL } from '../domain/stateMachine';
import type { PaymentStatus, RequestStatus, StatusLog } from '../domain/types';
import { fmtTime } from '../lib/format';

const STATUS_COLOR: Record<RequestStatus, [string, string]> = {
  REQUESTED: ['#F2F4F6', '#4E5968'],
  MATCHED: ['#FFF3CD', '#856404'],
  WAITING: ['#E8F4FE', '#3182F6'],
  READY: ['#FFF0E8', '#FF6B35'],
  COMPLETED: ['#E6F9EE', '#00A443'],
  CANCELLED: ['#F2F4F6', '#8B95A1'],
  FAILED: ['#FDECEC', '#E5484D'],
  DISPUTED: ['#FFF0E8', '#E65100'],
};
const PAY_COLOR: Record<PaymentStatus, [string, string]> = {
  AUTHORIZED: ['#EBF3FF', '#1660C8'],
  CONFIRMED: ['#E6F9EE', '#00A443'],
  REFUNDED: ['#F2F4F6', '#8B95A1'],
  ON_HOLD: ['#FFF3CD', '#856404'],
};

/** 요청 상태 배지 — 상태명 + 한글 라벨 (IR-03) */
export function StatusBadge({ status, large }: { status: RequestStatus; large?: boolean }) {
  const [bg, fg] = STATUS_COLOR[status];
  return (
    <span className={`badge${large ? ' badge-lg' : ''}`} style={{ background: bg, color: fg }}>
      ● {status} · {STATUS_LABEL[status]}
    </span>
  );
}

/** 결제 상태 배지 (Mock) */
export function PaymentBadge({ status, noMock }: { status: PaymentStatus; noMock?: boolean }) {
  const [bg, fg] = PAY_COLOR[status];
  return (
    <span className="row" style={{ gap: 4, display: 'inline-flex' }}>
      <span className="badge" style={{ background: bg, color: fg, border: `1px solid ${fg}33` }}>
        {status} · {PAYMENT_LABEL[status]}
      </span>
      {!noMock && <Mock />}
    </span>
  );
}

export const Mock = ({ label = 'Mock' }: { label?: string }) => <span className="mock">{label}</span>;

/** 화면 ID · FR 표기 (추적성) */
export const ScreenTag = ({ ui, fr }: { ui: string; fr: string }) => (
  <div className="screen-tag">
    {ui} · {fr}
  </div>
);

/** 정상 흐름 5단계 스텝퍼 */
export function FlowStepper({ status }: { status: RequestStatus }) {
  const idx = NOMINAL_FLOW.indexOf(status);
  return (
    <div className="flow">
      {NOMINAL_FLOW.map((s, i) => {
        const state = idx < 0 ? '' : i < idx || status === 'COMPLETED' ? 'done' : i === idx ? 'now' : '';
        return (
          <div key={s} style={{ display: 'contents' }}>
            {i > 0 && <div className={`flow-line${state === 'done' || state === 'now' ? ' done' : ''}`} />}
            <div className={`flow-step ${state}`}>
              <div className="flow-dot">{state === 'done' ? '✓' : i + 1}</div>
              <div className="flow-name">
                {s}
                <br />
                <span style={{ fontWeight: 400 }}>{STATUS_LABEL[s]}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** StatusLog 타임라인 (최신이 위) */
export function Timeline({ logs, max }: { logs: StatusLog[]; max?: number }) {
  const items = [...logs].reverse().slice(0, max);
  if (!items.length) return <div className="muted small">기록이 없습니다.</div>;
  return (
    <div className="tl">
      {items.map((l, i) => (
        <div className="tl-item" key={l.log_id}>
          <div className="tl-rail">
            <div className="tl-dot">✓</div>
            {i < items.length - 1 && <div className="tl-bar" />}
          </div>
          <div className="tl-body">
            <div className="tl-title">
              <span className="muted-2 xs" style={{ marginRight: 6 }}>{l.status}</span>
              {l.note}
            </div>
            <div className="tl-sub">
              {fmtTime(l.timestamp)} · {l.actor === 'SYSTEM' ? '시스템' : l.actor === 'CUSTOMER' ? '고객' : l.actor === 'AGENT' ? '대행자' : '관리자'}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

const GRADS = [
  'linear-gradient(135deg,#667eea,#764ba2)',
  'linear-gradient(135deg,#4facfe,#00f2fe)',
  'linear-gradient(135deg,#f093fb,#f5576c)',
  'linear-gradient(135deg,#43e97b,#38f9d7)',
];
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const g = GRADS[name.charCodeAt(0) % GRADS.length];
  return (
    <div className="avatar" style={{ width: size, height: size, background: g, fontSize: size * 0.38 }}>
      {name.slice(-1)}
    </div>
  );
}

export function MapMock({ label, height = 220, style, className = '' }: { label: string; height?: number; style?: CSSProperties; className?: string }) {
  return (
    <div className={`map ${className}`} style={{ height, ...style }}>
      <div className="map-pin" />
      <div className="map-label">
        <div className="small muted">
          📍 위치 <Mock />
        </div>
        <div className="bold" style={{ fontSize: 13 }}>{label}</div>
      </div>
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="between">
          <h3 style={{ fontSize: 18 }}>{title}</h3>
          <button className="nav-link" onClick={onClose} aria-label="닫기">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Stars({ value, onChange, size = 28 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="row" style={{ gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange?.(n)}
          style={{ border: 0, background: 'none', padding: 0, fontSize: size, color: n <= value ? '#FFB800' : '#E5E8EC', cursor: onChange ? 'pointer' : 'default' }}
          aria-label={`${n}점`}
        >
          ★
        </button>
      ))}
    </div>
  );
}
