// @ts-check
// 크기·Auto Scaling 설정값 도우미 (비용·설명 패널이 씀)

const ASG_TARGET = 0.5, ASG_MAX_FACTOR = 3;   // Auto Scaling 기본 목표 사용률·최대(처음 대수 × 3) (가정)

function sizeGroupOf(type) {
  return Object.keys(SIZE_SETTINGS).find(k => SIZE_SETTINGS[k].types.includes(type)) || null;
}
// 박스 크기 ('small' | 'medium' | 'large'). 없거나 알 수 없는 값이면 보통
function nodeSize(n) {
  return SIZE_KEYS.includes(n.size) ? n.size : 'medium';
}
// 박스 1대가 1초에 처리하는 양 (크기 반영). 제한 없는 박스면 null
// 50번: 계정 전체 한도(PERF.shared)는 구성 s에서 멈추지 않은(down에 없는) 같은 종류 박스 수로 나눈다
function perfCapacity(n, s = state, down = null) {
  const p = PERF[n.type];
  if (!p || p.capacity === null) return null;
  if (p.shared) {
    const alive = s.nodes.filter(m => m.type === n.type && !(down && down.has(m.id))).length;
    return p.capacity / Math.max(alive, 1);
  }
  return p.capacity * (sizeGroupOf(n.type) ? SIZE_FACTOR[nodeSize(n)] : 1);
}
// 그룹이 처음 띄우는 박스별 대수: 박스마다 1대, 최소가 박스 수보다 크면 남는 대수를 박스에 돌아가며 (47번 비용도 이 대수를 쓴다)
function asgStartCounts(members, min) {
  const extra = Math.max(0, min - members.length);
  return new Map(members.map((m, i) => [m.id, 1 + Math.floor(extra / members.length) + (i < extra % members.length ? 1 : 0)]));
}
// Auto Scaling 그룹 설정 { min, max, target(0~1) }. count: 그룹 안 EC2 박스 수
// 최소는 박스 수 이상(박스 하나 = 서버 1대 이상), 최대는 최소 이상. 값이 없거나 범위를 벗어나면 기본값·경계로
function asgSettings(area, count) {
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? Math.round(v) : d);
  const lim = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const min = lim(num(area.asgMin, count), count, Math.max(count, ASG_LIMITS.min));
  const max = lim(num(area.asgMax, min * ASG_MAX_FACTOR), min, Math.max(min, ASG_LIMITS.max));
  const target = lim(num(area.asgTarget, ASG_TARGET * 100), ASG_LIMITS.targetLow, ASG_LIMITS.targetHigh) / 100;
  return { min, max, target };
}
