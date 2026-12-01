// 내레이션 단위 = 자막 1줄 (+ 타이틀·엔딩 멘트). tts.mjs 와 record.mjs 가 같은 목록을 사용한다.
//   id: S2-0 (장면 S2 의 첫 번째 자막), S0-say (타이틀 멘트) …
//   text: 읽을 문장 — 자막 [본문, 보조문구, 읽을문장(선택)] 중 3번째가 있으면 그것, 없으면 본문
export function speechUnits(nar) {
  const out = [];
  for (const [sid, sc] of Object.entries(nar.scenes)) {
    if (sc.say) out.push({ id: `${sid}-say`, scene: sid, text: sc.say });
    (sc.captions ?? []).forEach((c, i) => out.push({ id: `${sid}-${i}`, scene: sid, text: c[2] ?? `${c[0]}.` }));
  }
  return out;
}
