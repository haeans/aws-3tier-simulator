// @ts-check
// 장애 넣기: 끈 박스·AZ로 사실을 다시 계산해 사용자 요청이 어디까지 가는지 본다

// 끌 수 있는 박스: 한 AZ(또는 IDC) 안에서 도는 것. IGW·Load Balancer·Lambda 등은 AWS가 여러 AZ에 걸쳐 운영
const FAULT_TYPES = [...APP_TYPES, ...RDS_TYPES, 'elasticache', 'nat', ...ONPREM_TYPES, 'cgw'];

// 끈 박스·AZ → 사실 계산기에 넘길 id 모음 (AZ를 끄면 그 안의 박스도, RDS Proxy는 여러 AZ에 걸친 관리형이라 빼고)
function faultDownSet(s, nodeIds = [], azIds = []) {
  const down = new Set([...nodeIds, ...azIds]);
  s.nodes.forEach(n => {
    const az = azOf(n, s);
    if (az && azIds.includes(az.id) && n.type !== 'rdsproxy') down.add(n.id);
  });
  return down;
}

// 지금 사용자 요청이 닿는 목표: DB(없으면 앱 서버)
function faultTargets(s, f = computeFacts(s)) {
  const users = s.nodes.filter(n => USER_TYPES.includes(n.type));
  const reached = types => s.nodes.filter(n => types.includes(n.type) && users.some(u => f.reach(u.id, n.id)));
  let toDb = true, targets = reached(['rds', 'onprem-db', 'dynamodb']);
  if (!targets.length) { toDb = false; targets = reached([...APP_TYPES, 'lambda']); }
  return { users, toDb, targets };
}

/** 장애 결과. down: faultDownSet으로 만든 id 모음
 *  results: 목표마다 { target, by } (by = 요청을 받는 박스 id, Standby가 이어받으면 Standby, 끊기면 null)
 *  ok: DB면 모든 DB가, 앱 서버면 하나라도 살아 있음 (판정 7과 같은 기준)
 *  egressCut: 끄기 전에는 밖으로 나가던 프라이빗 서버 중 이제 못 나가는 것 */
function faultResult(s, down) {
  const f0 = computeFacts(s);
  const { users, toDb, targets } = faultTargets(s, f0);
  const g = computeFacts(s, down);
  const served = id => users.some(u => g.reach(u.id, id));
  const results = targets.map(t => {
    const sb = g.takeover.get(t.id);
    return { target: t, by: served(t.id) ? t.id : sb && served(sb) ? sb : null };
  });
  const alive = results.filter(r => r.by).length;
  const egressCut = s.nodes.filter(n => APP_TYPES.includes(n.type) && zoneOf(n, s) === 'private' &&
    f0.internetOut.has(n.id) && !down.has(n.id) && !g.internetOut.has(n.id));
  return { toDb, results, ok: !targets.length || (toDb ? alive === targets.length : alive > 0), egressCut, facts: g };
}

// 예비가 없는 박스: 이것 하나만 멈춰도 요청이 목표까지 가지 못함
function faultSinglePoints(s) {
  if (!faultTargets(s).targets.length) return [];
  return s.nodes.filter(n => FAULT_TYPES.includes(n.type) && !faultResult(s, faultDownSet(s, [n.id])).ok);
}

// AZ마다 멈췄을 때 결과 (박스가 있는 AZ만)
function faultAzResults(s) {
  return s.containers.filter(c => c.type === 'az' && s.nodes.some(n => azOf(n, s)?.id === c.id))
    .map(az => ({ az, ...faultResult(s, faultDownSet(s, [], [az.id])) }));
}
