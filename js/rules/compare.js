// @ts-check
// js/rules/compare.js — 구성 두 개 비교 계산 (44번). 화면에 기대지 않고 구성 a·b를 받는다

// 구성 하나의 요약: { status, errors, warns, sugs: [{ id, title }], cost(월 달러),
//   az: { cut: [AZ 이름] } | null (AZ 하나가 멈추면 요청이 끊기는 AZ, 판정이 오류면 계산하지 않음) }
function compareSummary(s) {
  const v = validateArchitecture(s);
  const out = {
    status: v.status,
    errors: v.issues.filter(i => i.rule.level === 'error').length,
    warns: v.issues.filter(i => i.rule.level === 'warn').length,
    sugs: v.suggestions.map(x => ({ id: x.rule.id, title: x.rule.title })),
    az: null,
    cost: costOf(s).total,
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

// 두 구성의 설정 차이 (46번): ["EC2 크기: 보통 2 → 크게 2", "Auto Scaling: 최소 2·최대 6·목표 50% → …"] (다른 것만)
function compareSettings(a, b) {
  const out = [];
  const dist = (s, type) => SIZE_KEYS.map(k => [k, s.nodes.filter(n => n.type === type && nodeSize(n) === k).length]).filter(([, c]) => c);
  const text = d => d.map(([k, c]) => `${SIZE_NAMES[k]} ${c}`).join('·');
  SERVICES.filter(sv => sizeGroupOf(sv.type)).forEach(sv => {
    const da = dist(a, sv.type), db = dist(b, sv.type);
    if (!da.length || !db.length || text(da) === text(db)) return;   // 한쪽에만 있는 종류는 박스 차이 줄에서 보인다
    out.push(`${sv.name} 크기: ${text(da)} → ${text(db)}`);
  });
  const asg = s => s.containers.filter(c => c.type === 'asg').map(c => {
    const st = asgSettings(c, asgMembersOf(c, s.nodes).length);
    return `최소 ${st.min}·최대 ${st.max}·목표 ${Math.round(st.target * 100)}%`;
  }).join(' / ');
  const ga = asg(a), gb = asg(b);
  if (ga && gb && ga !== gb) out.push(`Auto Scaling: ${ga} → ${gb}`);
  return out;
}

// 구성 두 개 비교. a: 담아 둔 구성(기준), b: 지금 구성. sumA: 이미 계산한 a의 요약 (없으면 계산)
// 돌려주는 값: { a: 요약, b: 요약, boxes: 박스 차이, settings: 설정 차이(46번), sugGone: b에서 사라진 제안, sugNew: b에 새로 생긴 제안 }
function compareConfigs(a, b, sumA = null) {
  const sa = sumA || compareSummary(a), sb = compareSummary(b);
  const ids = list => new Set(list.map(x => x.id));
  const ia = ids(sa.sugs), ib = ids(sb.sugs);
  return {
    a: sa, b: sb, boxes: compareBoxes(a, b), settings: compareSettings(a, b),
    sugGone: sa.sugs.filter(x => !ib.has(x.id)),
    sugNew: sb.sugs.filter(x => !ia.has(x.id)),
  };
}
