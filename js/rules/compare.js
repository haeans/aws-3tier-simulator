// @ts-check
// js/rules/compare.js — 구성 두 개 비교 계산 (44번). 화면에 기대지 않고 구성 a·b를 받는다

// 구성 하나의 요약: { status, errors, warns, sugs: [{ id, title }],
//   az: { cut: [AZ 이름] } | null (AZ 하나가 멈추면 요청이 끊기는 AZ, 판정이 오류면 계산하지 않음) }
function compareSummary(s) {
  const v = validateArchitecture(s);
  const out = {
    status: v.status,
    errors: v.issues.filter(i => i.rule.level === 'error').length,
    warns: v.issues.filter(i => i.rule.level === 'warn').length,
    sugs: v.suggestions.map(x => ({ id: x.rule.id, title: x.rule.title })),
    az: null,
  };
  if (v.status === 'error' || !faultTargets(s).targets.length) return out;
  out.az = { cut: faultAzResults(s).filter(r => !r.ok).map(r => r.az.label) };
  return out;
}

// 두 구성의 박스 종류별 개수 차이: [{ type, name, a, b }] (개수가 다른 종류만, 팔레트 순서)
function compareBoxes(a, b) {
  const count = (s, type) => s.nodes.filter(n => n.type === type).length;
  return SERVICES.map(sv => ({ type: sv.type, name: sv.name, a: count(a, sv.type), b: count(b, sv.type) }))
    .filter(x => x.a !== x.b);
}

// 구성 두 개 비교. a: 담아 둔 구성(기준), b: 지금 구성. sumA: 이미 계산한 a의 요약 (없으면 계산)
// 돌려주는 값: { a: 요약, b: 요약, boxes: 박스 차이, sugGone: b에서 사라진 제안, sugNew: b에 새로 생긴 제안 }
function compareConfigs(a, b, sumA = null) {
  const sa = sumA || compareSummary(a), sb = compareSummary(b);
  const ids = list => new Set(list.map(x => x.id));
  const ia = ids(sa.sugs), ib = ids(sb.sugs);
  return {
    a: sa, b: sb, boxes: compareBoxes(a, b),
    sugGone: sa.sugs.filter(x => !ib.has(x.id)),
    sugNew: sb.sugs.filter(x => !ia.has(x.id)),
  };
}
