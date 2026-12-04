// @ts-check
// 네트워크 사실 계산기: 그림에서 "닿는가"만 계산한다. 근거 criteria/network.md

/** @typedef {'public'|'private'|'isolated'} SubnetReach */
/** @typedef {{ subnetReach: Map<string, SubnetReach>, internetIn: Set<string>, internetOut: Set<string>,
 *   reach: (fromId: string, toId: string) => boolean, link: (fromId: string, toId: string) => boolean, takeover: Map<string, string>, path: (fromId: string, toId: string) => string[] | null,
 *   down: Set<string> }} Facts */

const FACT_EDGE_SKIP = ['relation', 'replication'];
const FACT_OFF_PATH = ['route53', 'waf'];   // 요청이 지나가는 길이 아니라 들르는 곳·입구에 붙는 규칙
const FACT_INTERNET_SIDE = ['igw', 'cloudfront', 'dbadmin', ...USER_TYPES];

// 'out' = 인터넷·VPC 밖 AWS 서비스, 'vpc', 'idc'
function factNet(n, s = state) {
  if (n.type === 'igw') return 'out';
  if (n.type === 'vgw') return 'vpc';
  const z = zoneOf(n, s);
  return z === 'outside' ? 'out' : z === 'idc' ? 'idc' : 'vpc';
}

/** @returns {Facts} */
function computeFacts(s = state, down = new Set()) {
  const up = s.nodes.filter(n => !down.has(n.id));
  const upIds = new Set(up.map(n => n.id));
  const ctx = buildContext(true, s);
  const igwUp = up.some(n => n.type === 'igw');   // 근거: NET-01
  const subnetOf = n => {
    const c = findContainer(n.parentContainer, s);
    return c && SUBNET_TYPES.includes(c.type) ? c : null;
  };
  // 근거: NET-06 — 퍼블릭 서브넷에서 IGW로 나가는 NAT
  const natOk = up.some(n => n.type === 'nat' && igwUp && zoneOf(n, s) === 'public' &&
    linkedNodesOf(s, n, 'igw').some(g => upIds.has(g.id)));

  /** @type {Map<string, SubnetReach>} */
  const subnetReach = new Map();
  s.containers.filter(c => SUBNET_TYPES.includes(c.type)).forEach(c => {
    const az = findContainer(c.parentContainer, s);
    /** @type {SubnetReach} */
    let r = 'isolated';
    if (!(az && down.has(az.id))) {
      if (c.type === 'public' && igwUp) r = 'public';            // 근거: NET-02
      else if (c.type === 'private' && natOk) r = 'private';     // 근거: NET-06 (다른 AZ의 NAT로도 경로를 둘 수 있음)
    }
    subnetReach.set(c.id, r);
  });
  const reachOf = n => {
    const c = subnetOf(n);
    return c ? subnetReach.get(c.id) : null;
  };

  const internetOut = new Set(up.filter(n => {
    const net = factNet(n, s);
    if (net === 'out') return n.type !== 'igw';
    return net === 'vpc' && ['public', 'private'].includes(reachOf(n));
  }).map(n => n.id));

  const lbPublic = lb => {
    if (isInternalLb(lb, s)) return false;   // 근거: NET-12
    if (reachOf(lb) === 'public') return true;
    return lbTargetsOf(ctx, lb).map(ctx.azOf).filter(Boolean)
      .some(az => subnetsInOf(s, az, 'public').some(c => subnetReach.get(c.id) === 'public'));
  };
  const publicAddr = n => (n.type === 'lb' ? lbPublic(n) : n.type !== 'nat' && reachOf(n) === 'public');   // 근거: NET-02, NET-05
  const fromInternet = n => s.edges.some(e => {
    const other = e.from === n.id ? e.to : e.to === n.id ? e.from : null;
    const m = other && upIds.has(other) ? findNode(other, s) : null;
    if (!m || !FACT_INTERNET_SIDE.includes(m.type)) return false;
    const { kind } = edgeInfoIn(e, s);
    return !FACT_EDGE_SKIP.includes(kind) && kind !== 'egress';
  });
  const internetIn = new Set(igwUp
    ? up.filter(n => factNet(n, s) === 'vpc' && publicAddr(n) && fromInternet(n)).map(n => n.id)
    : []);

  const adj = new Map(up.map(n => [n.id, []]));
  const addArc = (a, b, edge, kind) => adj.get(a).push({ to: b, edge, kind });
  s.edges.forEach(e => {
    const a = findNode(e.from, s), b = findNode(e.to, s);
    if (!a || !b || FACT_OFF_PATH.includes(a.type) || FACT_OFF_PATH.includes(b.type)) return;
    const { kind, dir } = edgeInfoIn(e, s);
    if (FACT_EDGE_SKIP.includes(kind) || !upIds.has(a.id) || !upIds.has(b.id)) return;
    const oneWay = ['egress', 'admin'].includes(kind) && dir !== 0;
    if (!oneWay || dir === 1) addArc(a.id, b.id, e.id, kind);
    if (!oneWay || dir === -1) addArc(b.id, a.id, e.id, kind);
  });

  // 본체 RDS가 꺼지면 짝 Standby(이은 것, 없으면 다른 AZ의 남는 것)가 그 연결을 이어받는다. 근거: DB-04
  const takeover = new Map();
  const taken = new Set();
  s.nodes.filter(n => n.type === 'rds' && down.has(n.id)).forEach(db => {
    const azId = azOf(db, s)?.id;
    const sb = linkedNodesOf(s, db, 'rds-standby').find(m => upIds.has(m.id) && !taken.has(m.id)) ||
      up.find(m => m.type === 'rds-standby' && !taken.has(m.id) && azOf(m, s)?.id !== azId &&
        !linkedNodesOf(s, m, 'rds').some(r => r.id !== db.id));
    if (!sb) return;
    taken.add(sb.id);
    takeover.set(db.id, sb.id);
    s.edges.forEach(f => {
      const m = f.from === db.id ? f.to : f.to === db.id ? f.from : null;
      if (m && m !== sb.id && upIds.has(m) && !FACT_EDGE_SKIP.includes(edgeInfoIn(f, s).kind)) addArc(m, sb.id, `v:${m}:${sb.id}`, 'request');
    });
  });

  const hasEndpoint = n => linkedNodesOf(s, n, 'vpce').some(v => upIds.has(v.id));
  const canStep = (a, b, kind) => {
    if (kind === 'vpn' || kind === 'dx') return true;
    if (kind === 'request' && !requestCanGo(a, b, s)) return false;
    const na = factNet(a, s), nb = factNet(b, s);
    if (na === nb) return true;
    if (nb === 'vpc') return na === 'out' && (internetIn.has(b.id) || b.type === 'lambda');   // Lambda는 서비스가 불러 준다
    if (na === 'vpc') return nb === 'out' && (internetOut.has(a.id) || hasEndpoint(b));       // 근거: NET-09, NET-10, NET-11
    return true;
  };

  const trees = new Map();
  const tree = from => {
    if (!trees.has(from)) {
      const prev = new Map([[from, null]]);
      const q = upIds.has(from) ? [from] : [];
      for (let i = 0; i < q.length; i++) {
        const a = findNode(q[i], s);
        for (const { to, edge, kind } of adj.get(q[i])) {
          if (prev.has(to) || !canStep(a, findNode(to, s), kind)) continue;
          prev.set(to, { from: q[i], edge });
          q.push(to);
        }
      }
      trees.set(from, prev);
    }
    return trees.get(from);
  };
  const path = (from, to) => {
    const prev = tree(from);
    if (!upIds.has(from) || !prev.has(to)) return null;
    const out = [];
    for (let p = prev.get(to); p; p = prev.get(p.from)) out.unshift(p.edge);
    return out;
  };
  // link: 바로 이은 선 하나로 a → b가 가는지 (다른 길로 돌아가는 것은 보지 않음)
  const link = (a, b) => upIds.has(a) && adj.get(a).some(x => x.to === b && canStep(findNode(a, s), findNode(b, s), x.kind));
  return { subnetReach, internetIn, internetOut, reach: (f, t) => path(f, t) !== null, link, takeover, path, down };
}

function factsWithoutAz(azId, s = state) {
  const inAz = s.nodes.filter(n => {
    const a = azOf(n, s);
    return a && a.id === azId && n.type !== 'rdsproxy';   // RDS Proxy는 여러 AZ에 걸친 관리형 (LB처럼)
  });
  return computeFacts(s, new Set([azId, ...inAz.map(n => n.id)]));
}

