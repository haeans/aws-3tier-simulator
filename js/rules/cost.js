// @ts-check
// js/rules/cost.js — 비용이 드는 곳 (금액은 계산하지 않음). 화면에 기대지 않고 구성 s를 받는다

/** 돌려주는 값: { rows: [{ name, count, how, doc }], usage, free, onprem: [서비스 이름] } (rows는 팔레트 순서, 연결은 맨 뒤) */
function costOf(s = state) {
  const rows = [];
  SERVICES.forEach(sv => {
    const c = COST_HOW[sv.type];
    const count = s.nodes.filter(n => n.type === sv.type).length;
    if (c && count) rows.push({ name: sv.name, count, how: c.how, doc: c.doc });
  });
  Object.entries(COST_LINK).forEach(([kind, c]) => {
    const count = s.edges.filter(ed => {
      const a = findNode(ed.from, s), b = findNode(ed.to, s);
      return a && b && [a.type, b.type].sort().join() === 'cgw,vgw' && edgeInfo(a.type, b.type, ed.kind || null).kind === kind;
    }).length;
    if (count) rows.push({ name: c.name, count, how: c.how, doc: c.doc });
  });
  const names = types => [...new Set(s.nodes.filter(n => types.includes(n.type)).map(n => SVC_MAP[n.type].name))];
  return { rows, usage: names(COST_USAGE), free: names(COST_FREE), onprem: names(COST_ONPREM) };
}
