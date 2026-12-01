import { CustomerNav } from '../../components/RoleNav';
import { Avatar, Mock, ScreenTag } from '../../components/ui';
import { HOURLY_RATE, calcPrice, recommendedHours, won } from '../../domain/pricing';
import { mockOnly } from '../../lib/toast';

// UI-12 공동 대리구매 — 확장 기능(FR-10) 콘셉트 정적 화면. 모든 데이터는 하드코딩 Mock.
// 분담 금액 규칙(예상 대기 기준 고정가 ÷ 정원)은 제안값이며 SSRD 미정의 → FEEDBACK.md F-05

// 한정판 굿즈·수량 한정 메뉴처럼 '1인 구매 수량 제한 + 긴 대기'인 경우를 가정 (가상 매장)
const base = calcPrice(1).total;
const totalFor = (waitMinutes: number) => calcPrice(recommendedHours(waitMinutes)).total;
const GROUPS = [
  { store: '성수 캐릭터 굿즈 팝업', item: '한정판 피규어 × 3개 (1인 1개 제한)', joined: 2, max: 3, wait: 180, grad: 'linear-gradient(135deg,#a18cd1,#fbc2eb)', members: ['박대기', '김민수'] },
  { store: '연남 수제 도넛 공방', item: '시즌 한정 도넛 6구 박스 × 2', joined: 1, max: 2, wait: 60, grad: 'linear-gradient(135deg,#ff9a9e,#fecfef)', members: ['이서연'] },
];
const HISTORY = [
  ['망원 소금빵 베이커리', '2026.10.28', 2, 55],
  ['성수 베이글 하우스', '2026.10.20', 3, 50],
] as const;

/** UI-12 공동 대리구매 · FR-10 (확장 · 정적 콘셉트) */
export function GroupBuy() {
  return (
    <>
      <CustomerNav left={<span className="badge" style={{ background: '#F3E8FF', color: '#7C3AED' }}>Beta</span>} />
      <div className="page page-pad">
        <div className="col grow scroll">
          <div>
            <h1 style={{ fontSize: 24 }}>공동 대리구매 <span className="badge" style={{ background: '#F3E8FF', color: '#7C3AED' }}>Beta · 확장 기능</span></h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>여러 고객이 같은 매장 구매를 묶어 한 명의 대행자 비용을 분담합니다</div>
          </div>
          <div className="between">
            <h2 style={{ fontSize: 18 }}>현재 모집 중인 공동구매</h2>
            <button className="btn btn-sm btn-primary" onClick={mockOnly('공동구매 만들기')}>+ 새 공동구매 만들기</button>
          </div>
          {GROUPS.map((g) => {
            const per = Math.round(totalFor(g.wait) / g.max);
            return (
              <div key={g.store} className="card row m-wrap" style={{ gap: 18 }}>
                <div style={{ width: 64, height: 64, borderRadius: 16, background: g.grad, flexShrink: 0 }} />
                <div className="grow col" style={{ gap: 6 }}>
                  <div className="row">
                    <b style={{ fontSize: 16 }}>{g.store}</b>
                    <span className="badge" style={{ background: '#E6F9EE', color: '#00A443' }}>모집 중</span>
                  </div>
                  <div className="small muted">{g.item}</div>
                  <div className="row" style={{ gap: 10 }}>
                    <div className="row" style={{ gap: 2 }}>{g.members.map((m) => <Avatar key={m} name={m} size={26} />)}</div>
                    <div style={{ width: 160, height: 6, background: 'var(--line-2)', borderRadius: 3 }}>
                      <div style={{ width: `${(g.joined / g.max) * 100}%`, height: '100%', background: 'var(--primary)', borderRadius: 3 }} />
                    </div>
                    <span className="small bold">{g.joined} / {g.max}명</span>
                  </div>
                </div>
                <div className="col req-side" style={{ alignItems: 'flex-end', gap: 4 }}>
                  <div className="xs muted">인당 분담 (정원 기준)</div>
                  <div className="bold blue" style={{ fontSize: 20 }}>{won(per)}</div>
                  <div className="xs muted">예상 대기 약 {g.wait}분 <Mock /></div>
                  <button className="btn btn-sm btn-primary" onClick={mockOnly('공동구매 참여')}>참여하기</button>
                </div>
              </div>
            );
          })}
          <div className="card" style={{ background: 'var(--primary-weak)', boxShadow: 'none' }}>
            <div className="bold" style={{ marginBottom: 6 }}>공동 대리구매 요금 안내 (제안)</div>
            <div className="small" style={{ lineHeight: 1.8, color: 'var(--text-2)' }}>
              예상 대기 기준 고정가(시간당 {won(base)} = 기본 대행비 {won(HOURLY_RATE)} + 수수료 10%)를 <b>참여 인원 수로 분담</b>합니다. 예: 대기 3시간 {won(totalFor(180))} ÷ 3명 → 인당 {won(Math.round(totalFor(180) / 3))}
              <br />모집이 완료되어 대행이 시작될 때 참여자별로 결제 승인(AUTHORIZED)되고, 완료 시 확정됩니다.
            </div>
          </div>
        </div>

        <aside className="side-360 col">
          <div className="card col" style={{ gap: 10 }}>
            <div className="bold">내 참여 현황</div>
            <div className="between"><b>성수 캐릭터 굿즈 팝업</b><span className="badge" style={{ background: '#E6F9EE', color: '#00A443' }}>모집 중</span></div>
            <div className="small muted">한정판 피규어 × 1 · 참여자 2/3명</div>
            <div className="kv"><span>결제 상태</span><span className="muted">모집 완료 후 승인 예정</span></div>
            <div className="kv"><span>예상 인당 분담액</span><span className="blue">{won(Math.round(totalFor(180) / 3))}</span></div>
            <div className="small" style={{ background: 'var(--bg)', borderRadius: 10, padding: 10 }}>모집 → 대기 → 완료 · 1명 더 참여 시 대행이 시작됩니다</div>
            <div className="row">
              <button className="btn btn-sm btn-outline grow" onClick={mockOnly('참여 취소')}>참여 취소</button>
              <button className="btn btn-sm btn-weak grow" onClick={mockOnly('상세 보기')}>상세 보기</button>
            </div>
          </div>
          <div className="card">
            <div className="bold" style={{ marginBottom: 8 }}>이전 참여 내역</div>
            {HISTORY.map(([s, d, n, w]) => (
              <div key={s} className="between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--line-2)' }}>
                <span><b>{s}</b> <span className="muted">· {d}</span></span>
                <span>{won(Math.round(totalFor(w) / n))} · 완료</span>
              </div>
            ))}
          </div>
          <div className="xs muted" style={{ lineHeight: 1.6 }}>Beta 기능 · 정식 출시 예정 — 이 화면의 데이터는 모두 Mock(시뮬레이션) 데이터이며 동작하지 않는 콘셉트 화면입니다.</div>
        </aside>
      </div>
      <ScreenTag ui="UI-12" fr="FR-10" />
    </>
  );
}
