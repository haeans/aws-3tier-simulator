// @ts-check
// 판정: 그림만 보고 답이 하나인 것. "닿는가"는 사실 계산기(ctx.facts(), js/rules/facts.js)로 본다
// check(ctx) → [{ message, nodeIds }], praise(ctx) → [{ text, nodeIds }] (문제가 없고 좋은 구성이 실제로 있을 때만)

const VALIDATION_RULES = [
  {
    // 근거: LB-04, NET-01, NET-02, NET-12, LB-01
    id: 1, level: 'error', message: '진입 경로',
    pillars: ['security', 'reliability'],
    basis: '인터넷 요청은 IGW를 지나 인터넷용 Load Balancer로만 받고, 서버는 그 뒤에 숨겨요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_network_protection_create_layers.html',
    check(ctx) {
      const f = ctx.facts();
      const users = ctx.ofType(...USER_TYPES), lbs = ctx.internetLbs();
      if (!ctx.ofType('lb').length && hasServerlessEntry(ctx)) return [];   // 근거: SV-04
      const missing = [];
      if (!users.length) missing.push('사용자');
      if (!ctx.ofType('igw').length) missing.push('IGW');
      if (!ctx.ofType('lb').length) missing.push('Load Balancer');
      if (missing.length) return [{ message: `${missing.join(', ')}가 없어요. 사용자 → IGW → Load Balancer로 들어오는 길을 그려 주세요.` }];
      if (!lbs.length) return [{ nodeIds: ctx.ofType('lb').map(n => n.id),
        message: '인터넷용 Load Balancer가 없어요. 내부 Load Balancer는 인터넷 요청을 받지 못해요.' }];
      const issues = [];
      lbs.forEach(lb => {
        const targets = lbTargetsOf(ctx, lb);
        const noPublic = lbAzsOf(ctx, lb).filter(az => !ctx.subnetsIn(az, 'public').length);
        if (!ctx.linkedNodes(lb, ...LB_INTERNET_TYPES).length) issues.push({ nodeIds: [lb.id],
          message: 'Load Balancer가 IGW와 이어져 있지 않아 인터넷 요청을 받지 못해요. IGW와 이어 주세요.' });
        else if (noPublic.length) issues.push({
          nodeIds: [lb.id, ...targets.filter(e => noPublic.includes(ctx.azOf(e))).map(n => n.id)],
          message: `${noPublic.map(a => a.label).join(', ')}에 퍼블릭 서브넷이 없어요. 인터넷용 Load Balancer는 쓰는 AZ마다 퍼블릭 서브넷이 필요해요.` });
        else if (targets.length && !f.internetIn.has(lb.id)) issues.push({ nodeIds: [lb.id],
          message: 'Load Balancer가 인터넷에서 닿지 않아요. 퍼블릭 서브넷이 있는 AZ의 서버와 이어 주세요.' });
      });
      if (issues.length) return issues;
      if (!users.some(u => lbs.some(lb => f.reach(u.id, lb.id)))) return [{ nodeIds: lbs.map(n => n.id),
        message: '사용자가 Load Balancer까지 닿지 않아요. 사용자 → IGW(또는 CloudFront) → Load Balancer로 이어 주세요.' }];
      return [];
    },
    // 근거: LB-05 — 인터넷에서 닿지 않는 LB가 하나라도 있으면 칭찬하지 않는다
    praise(ctx) {
      const f = ctx.facts(), lbs = ctx.internetLbs();
      if (!lbs.length || lbs.some(lb => !f.internetIn.has(lb.id))) return [];
      if (ctx.ofType('lb').some(lb => ctx.isInternalLb(lb) && ctx.linkedNodes(lb, ...LB_INTERNET_TYPES).length)) return [];
      if (ctx.ofType(...APP_TYPES).some(e => f.internetIn.has(e.id) || ctx.neighborsOf(e, 'igw', ...USER_TYPES).length)) return [];
      return [{ nodeIds: ctx.ofType('igw', 'lb').map(n => n.id),
        text: '인터넷 요청이 IGW를 지나 Load Balancer 한 곳으로만 들어와요.' }];
    },
  },
  {
    // 근거: IGW-01, SRV-08, LB-01
    id: 2, level: 'error', message: '계층 배치',
    pillars: ['security'],
    basis: 'Load Balancer는 여러 AZ에 걸쳐 VPC 안에, 앱 서버는 서브넷 안에 둬요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_network_protection_create_layers.html',
    check(ctx) {
      const issues = [];
      ctx.ofType('igw').forEach(n => {
        if (SUBNET_TYPES.includes(ctx.zoneOf(n))) issues.push({ nodeIds: [n.id],
          message: 'IGW는 서브넷 안에 두지 않아요. VPC 경계에 놓아 주세요.' });
      });
      ctx.ofType('lb').forEach(n => {
        if (ctx.zoneOf(n) !== 'vpc') issues.push({ nodeIds: [n.id],
          message: 'Load Balancer는 여러 AZ에 걸치는 서비스라 서브넷 밖, VPC 안에 둬요.' });
      });
      // 인터넷용 LB의 AZ별 퍼블릭 서브넷은 판정 1이 본다
      ctx.ofType('lb').filter(lb => ctx.isInternalLb(lb)).forEach(lb => {
        lbAzsOf(ctx, lb).filter(az => !ctx.subnetsIn(az).length).forEach(az => issues.push({
          nodeIds: [lb.id, ...lbTargetsOf(ctx, lb).filter(e => ctx.azOf(e) === az).map(n => n.id)],
          message: `${az.label}에 서브넷이 없어서 Load Balancer가 그 AZ에 노드를 둘 수 없어요. ${az.label}에 프라이빗 서브넷을 만들어 주세요.`,
        }));
      });
      ctx.ofType(...APP_TYPES).forEach(n => {
        if (!['private', 'public'].includes(ctx.zoneOf(n))) issues.push({ nodeIds: [n.id],
          message: `${SVC_MAP[n.type].name} 앱 서버는 프라이빗 서브넷에 두세요.` });
      });
      return issues;
    },
    praise(ctx) {
      const lbs = ctx.ofType('lb'), apps = ctx.ofType(...APP_TYPES);
      if (!lbs.length || !apps.length) return [];
      if (apps.some(e => ctx.neighborsOf(e, 'igw', ...USER_TYPES).length || ctx.zoneOf(e) !== 'private')) return [];
      return [{ nodeIds: [...lbs, ...apps].map(n => n.id),
        text: '요청은 Load Balancer가 받고, 앱 서버는 프라이빗 서브넷에 숨겼어요.' }];
    },
  },
  {
    // 근거: SRV-05, CTR-05
    id: 3, level: 'error', message: '흐름 연결',
    pillars: ['reliability'],
    basis: 'Load Balancer가 받은 요청을 앱 서버(EC2·컨테이너)로 넘겨야 서비스가 돌아가요.',
    ref: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html',
    check(ctx) {
      const f = ctx.facts();
      const lbs = ctx.ofType('lb'), apps = ctx.ofType(...APP_TYPES);
      if (!lbs.length && hasServerlessEntry(ctx)) return [];   // 서버리스는 판정 24가 본다
      if (!lbs.length && !apps.length) return [{ message: 'Load Balancer와 앱 서버(EC2·컨테이너)가 없어요.' }];
      if (!lbs.length) return [{ message: 'Load Balancer가 없어요. 요청을 앱 서버로 나눠 줄 Load Balancer를 두세요.' }];
      if (!apps.length) return [{ message: '앱 서버가 없어요. 요청을 처리할 EC2나 컨테이너를 두세요.' }];
      if (!lbs.some(lb => apps.some(a => f.reach(lb.id, a.id)))) return [{ nodeIds: lbs.map(n => n.id),
        message: 'Load Balancer에서 앱 서버로 가는 길이 없어요. Load Balancer와 앱 서버를 이어 주세요.' }];
      return [];
    },
  },
  {
    // 근거: DB-05, NET-02
    id: 4, level: 'error', message: 'DB 보호',
    pillars: ['security'],
    basis: 'DB는 서브넷 안에 숨기고, 앱 서버나 VPN을 거친 연결만 받아요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_network_protection_layered.html',
    check(ctx) {
      const f = ctx.facts(), issues = [];
      ctx.ofType(...RDS_TYPES).forEach(db => {
        const name = ctx.nameOf(db);
        if (!['db', 'private', 'public'].includes(ctx.zoneOf(db))) issues.push({ nodeIds: [db.id],
          message: `${eunNeun(name)} 서브넷 안에 두세요. DB 서브넷(없으면 프라이빗 서브넷)이 안전해요.` });
        ctx.neighborsOf(db, ...USER_TYPES, 'igw').forEach(other => issues.push({ nodeIds: [db.id, other.id],
          message: f.internetIn.has(db.id)
            ? `인터넷에서 ${name}에 바로 닿아요. ${name} — ${ctx.nameOf(other)} 연결을 지우고 앱 서버를 거치게 해 주세요.`
            : `${name} — ${ctx.nameOf(other)} 연결은 쓸 수 없어요. 이 연결을 지우고 앱 서버를 거치게 해 주세요.` }));
        ctx.neighborsOf(db, 'dbadmin').forEach(admin => issues.push({ nodeIds: [db.id, admin.id],
          message: `DB 관리자가 ${name}에 바로 이어져 있어요. Client VPN을 거쳐 접속하게 해 주세요.` }));
      });
      return issues;
    },
    praise(ctx) {
      const dbs = ctx.ofType(...RDS_TYPES);
      if (!dbs.length) return [];
      // 근거: CF-01, R53-02, LB-07 — 앞단과 바로 이은 DB는 칭찬하지 않는다
      if (dbs.some(db => ctx.linkedNodes(db, 'cloudfront', 'route53', 'waf', 'lb').length)) return [];
      if (dbs.some(db => ctx.zoneOf(db) !== 'db')) return [];
      return [{ nodeIds: dbs.map(n => n.id), text: 'DB를 DB 서브넷에 두고 인터넷과 떼어 놓았어요.' }];
    },
  },
  {
    // 근거: HY-01, SV-07, SV-08
    id: 5, level: 'error', message: '앱-DB 연결',
    pillars: [],
    basis: '앱 서버(EC2·컨테이너·Lambda)가 DB에 이어져야 세 계층이 완성돼요.',
    ref: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.Scenarios.html',
    check(ctx) {
      const f = ctx.facts();
      const apps = [...ctx.ofType(...APP_TYPES), ...ctx.ofType('lambda')];
      const dbs = ctx.s.nodes.filter(n => ['rds', 'rdsproxy', 'rds-replica', 'dynamodb', 'onprem-db'].includes(n.type));
      if (!apps.length && !dbs.length) return [{ message: '앱 서버(EC2·컨테이너)와 RDS가 없어요.' }];
      if (!dbs.length) return [{ message: 'RDS가 없어요. 앱 서버가 데이터를 저장할 RDS를 두세요.' }];
      if (!apps.length) return [{ message: '앱 서버가 없어요. DB를 쓸 EC2·컨테이너나 Lambda를 두세요.' }];
      // 선은 있는데 닿지 않는 이유는 판정 8·20·24가 알린다
      const linked = (a, d) => f.reach(a.id, d.id) || ctx.linkedNodes(a, d.type).includes(d);
      if (!apps.some(a => dbs.some(d => linked(a, d)))) return [{ nodeIds: apps.map(n => n.id),
        message: '앱 서버와 DB가 이어져 있지 않아요. 앱 서버가 DB를 쓰도록 이어 주세요.' }];
      return [];
    },
  },
  {
    // 근거: NAT-01, NAT-04, NET-05, NET-06, EGR-01
    id: 6, level: 'warn', message: '외부 통신',
    pillars: ['security', 'operations'],
    basis: '프라이빗 서버는 퍼블릭 서브넷의 NAT를 거쳐 IGW로 나가요. 밖에서 먼저 들어오는 연결은 받지 않아요.',
    ref: 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html',
    check(ctx) {
      const f = ctx.facts(), issues = [];
      const nats = ctx.ofType('nat');
      const misplaced = nats.filter(n => ctx.zoneOf(n) !== 'public');
      if (misplaced.length) issues.push({ nodeIds: misplaced.map(n => n.id),
        message: 'NAT가 퍼블릭 서브넷에 있지 않아요. NAT는 퍼블릭 서브넷에 두어야 밖으로 나가는 길이 돼요.' });
      const stuck = ctx.ofType('ec2').filter(n => ctx.zoneOf(n) === 'private' && !f.internetOut.has(n.id));
      if (stuck.length && !misplaced.length) issues.push({
        nodeIds: [...stuck, ...nats].map(n => n.id),
        message: !nats.length
          ? 'NAT가 없어 프라이빗 서브넷의 EC2가 밖으로 나갈 수 없어요. 퍼블릭 서브넷에 NAT를 두고 IGW와 이어 주세요.'
          : 'NAT가 IGW와 이어져 있지 않아 프라이빗 서브넷의 EC2가 밖으로 나갈 수 없어요. NAT를 IGW와 이어 주세요.',
      });
      // 서버가 먼저 여는 연결 (CloudWatch 에이전트, 컨테이너의 ECS Exec). EC2—Session Manager는 판정 16, ECR은 판정 18
      ctx.s.nodes.filter(n => ['ec2', 'ecs', 'fargate'].includes(n.type) && ctx.zoneOf(n) === 'private' && !stuck.includes(n)).forEach(n => {
        const outs = ctx.s.edges.map(ed => {
          const m = edgeOtherEnd(ed, n.id, ctx.s);
          if (!m) return null;
          if (m.type === 'cloudwatch') return edgeInfo(n.type, m.type, ed.kind || null).kind === 'egress' ? m : null;
          return m.type === 'sessionmanager' && n.type !== 'ec2' ? m : null;
        }).filter(m => m && !f.link(n.id, m.id));
        if (!outs.length) return;
        const names = [...new Set(outs.map(m => SVC_MAP[m.type].name))].join('·');
        issues.push({ nodeIds: [n.id, ...outs.map(m => m.id)],
          message: `${SVC_MAP[n.type].name}가 ${names}로 여는 연결이 밖으로 나가지 못해요. NAT를 두거나 VPC Endpoints를 ${names}와 이어 주세요.` });
      });
      return issues;
    },
    praise(ctx) {
      const all = ctx.ofType('nat');
      if (!all.length || all.some(n => ctx.zoneOf(n) !== 'public' || !ctx.neighborsOf(n, 'igw').length)) return [];
      if (!ctx.ofType(...APP_TYPES).some(n => ctx.zoneOf(n) === 'private')) return [];
      return [{ nodeIds: all.map(n => n.id), text: 'NAT로 앱 서버를 숨긴 채 밖으로 나가는 연결만 열었어요.' }];
    },
  },
  {
    // 근거: SRV-02, LB-02, DB-04, SRV-05
    id: 7, level: 'warn', message: '고가용성',
    pillars: ['reliability'],
    basis: '앱 서버는 두 AZ 이상에, RDS는 다른 AZ에 Standby를 둬서 AZ 하나가 멈춰도 요청이 DB까지 가게 해요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_fault_isolation_multiaz_region_system.html',
    check(ctx) {
      const r = azFailures(ctx);
      return r ? r.fails.map(({ az, lost, noStandby }) => {
        const nameList = list => [...new Set(list.map(n => SVC_MAP[n.type].name))].join('·');
        const names = nameList(lost);
        const inOtherAz = type => ctx.s.nodes.some(m => m.type === type && azOf(m, ctx.s) && azOf(m, ctx.s) !== az);
        const missing = lost.filter(n => !inOtherAz(n.type === 'rds' ? 'rds-standby' : n.type));
        const unlinked = lost.filter(n => n.type !== 'rds' && inOtherAz(n.type));
        const fix = noStandby ? 'RDS마다 다른 AZ에 RDS Standby를 두세요.'
          : missing.length ? `다른 AZ에도 ${nameList(missing)}를 두고 이어 주세요.`
            : unlinked.length ? `다른 AZ의 ${nameList(unlinked)}도 같은 길로 이어 주세요.` : '다른 AZ에도 같은 역할을 두고 이어 주세요.';
        const what = lost.length ? `${names}가 함께 멈춰 ` : '';
        return { nodeIds: lost.map(n => n.id),
          message: `${az.label}가 멈추면 ${what}요청이 ${r.toDb ? 'DB' : '앱 서버'}까지 가지 못해요. ${fix}` };
      }) : [];
    },
    praise(ctx) {
      const r = azFailures(ctx);
      if (!r || r.fails.length || r.azCount < 2 || !r.toDb) return [];
      return [{ nodeIds: ctx.ofType(...APP_TYPES, 'rds', 'rds-standby').map(n => n.id),
        text: 'AZ 하나가 멈춰도 요청이 DB까지 가요.' }];
    },
  },
  {
    // 근거: IGW-02, SRV-07, NET-02
    id: 8, level: 'error', message: '서버 경로',
    pillars: ['security'],
    basis: '프라이빗 서브넷에는 인터넷에서 오는 길이 없어요. 인터넷 요청은 Load Balancer가 받아 서버로 넘겨요.',
    ref: 'https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html',
    check(ctx) {
      const f = ctx.facts(), issues = [];
      ctx.ofType(...APP_TYPES).forEach(e => {
        if (!SUBNET_TYPES.includes(ctx.zoneOf(e)) || f.internetIn.has(e.id)) return;   // 서브넷 밖은 판정 2
        const name = SVC_MAP[e.type].name;
        ctx.neighborsOf(e, 'igw', ...USER_TYPES).forEach(o => issues.push({ nodeIds: [e.id, o.id],
          message: `${name} — ${ctx.nameOf(o)} 연결은 쓸 수 없어요. 인터넷에서 닿지 않는 자리라서, ${ctx.nameOf(o)} → Load Balancer → ${name}로 이어 주세요.` }));
      });
      return issues;
    },
  },
  {
    // 근거: IGW-03, SRV-07
    id: 9, level: 'warn', message: '서버 노출',
    pillars: ['security'],
    basis: '서버는 공인 IP 없이 Load Balancer 뒤에 두는 것이 안전해요.',
    ref: 'https://docs.aws.amazon.com/securityhub/latest/userguide/ec2-controls.html',
    check(ctx) {
      const f = ctx.facts();
      return ctx.ofType(...APP_TYPES).filter(e => f.internetIn.has(e.id)).map(e => ({
        nodeIds: [e.id, ...ctx.linkedNodes(e, ...LB_INTERNET_TYPES).map(n => n.id)],
        message: `인터넷에서 ${SVC_MAP[e.type].name}에 바로 닿아요. 바로 이은 선을 지우고 Load Balancer 뒤에 두세요.` }));
    },
  },
  {
    // 근거: NAT-03, NET-05
    id: 10, level: 'error', message: 'NAT 방향',
    pillars: ['security'],
    basis: 'NAT는 안에서 밖으로 나가는 연결만 도와요. 밖에서 NAT로 들어올 수는 없어요.',
    ref: 'https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html',
    check(ctx) {
      const issues = [];
      ctx.ofType('nat').forEach(n => ctx.neighborsOf(n, ...USER_TYPES).forEach(u => issues.push({ nodeIds: [n.id, u.id],
        message: `${ctx.nameOf(u)}는 NAT로 들어올 수 없어요. 이 연결을 지우고 IGW → Load Balancer로 들어오게 해 주세요.` })));
      return issues;
    },
  },
  {
    // 근거: SRV-08, NET-02
    id: 11, level: 'warn', message: '서버 위치',
    pillars: ['security'],
    basis: '퍼블릭 서브넷의 서버는 공인 IP를 받아 인터넷에 드러날 수 있어요.',
    ref: 'https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html',
    check(ctx) {
      // 점프 서버는 퍼블릭이 제자리(ofType이 뺌), 웹 서버는 문서끼리 달라 제안 25가 다룬다 (RL-01)
      return ctx.ofType('ec2').filter(n => subnetReachOf(ctx, n) === 'public' && ctx.roleOf(n) !== 'web').map(n => ({ nodeIds: [n.id],
        message: 'EC2가 퍼블릭 서브넷에 있어요. 프라이빗 서브넷으로 옮기고, 관리 접속은 Session Manager를 쓰세요.' }));
    },
  },
  {
    // 근거: DB-05, NET-02
    id: 12, level: 'warn', message: 'DB 위치',
    pillars: ['security'],
    basis: '퍼블릭 서브넷의 DB는 공개 접속을 켜면 인터넷에서 닿아요.',
    ref: 'https://docs.aws.amazon.com/securityhub/latest/userguide/rds-controls.html',
    check(ctx) {
      return ctx.ofType(...RDS_TYPES).filter(db => subnetReachOf(ctx, db) === 'public').map(db => ({ nodeIds: [db.id],
        message: `${eunNeun(ctx.nameOf(db))} 퍼블릭 서브넷에 있어요. DB 서브넷(또는 프라이빗 서브넷)으로 옮겨 주세요.` }));
    },
  },
  {
    // 근거: DB-02
    id: 13, level: 'error', message: 'Standby 접속',
    pillars: ['reliability'],
    basis: 'RDS Standby는 장애 대비 예비본이라 읽기·쓰기를 받지 않아요.',
    ref: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html',
    check(ctx) {
      const issues = [];
      ctx.ofType('rds-standby').forEach(s => ctx.neighborsOf(s, ...APP_TYPES).forEach(e => issues.push({ nodeIds: [s.id, e.id],
        message: `RDS Standby는 요청을 받지 않아요. ${SVC_MAP[e.type].name}를 RDS(본체)와 이어 주세요.` })));
      return issues;
    },
  },
  {
    // 근거: DB-03
    id: 14, level: 'error', message: 'Replica 원본',
    pillars: ['reliability'],
    basis: 'Read Replica는 이미 있는 RDS를 복사해 만들어요.',
    ref: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html',
    check(ctx) {
      const replicas = ctx.ofType('rds-replica');
      if (!replicas.length || ctx.ofType('rds').length) return [];
      return [{ nodeIds: replicas.map(n => n.id), message: 'Read Replica의 원본 RDS가 없어요. RDS를 먼저 두세요.' }];
    },
  },
  {
    // 근거: DB-01
    id: 15, level: 'error', message: 'DB 서브넷 AZ',
    pillars: ['reliability'],
    basis: 'RDS를 만들려면 서로 다른 AZ의 서브넷이 2개 이상 있어야 해요.',
    ref: 'https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html',
    check(ctx) {
      const dbs = ctx.ofType(...RDS_TYPES);
      if (!dbs.length || subnetAzCount(ctx) !== 1) return [];
      return [{ nodeIds: dbs.map(n => n.id), message: 'RDS에는 서로 다른 AZ의 서브넷이 2개 이상 필요해요. 다른 AZ에도 서브넷을 만들어 주세요.' }];
    },
  },
  {
    // 근거: SSM-01, NET-11
    id: 16, level: 'error', message: 'Session Manager 경로',
    pillars: ['security', 'operations'],
    basis: 'Session Manager는 서버가 먼저 AWS로 연결해요. 프라이빗 서버는 NAT나 VPC Endpoints가 있어야 닿아요.',
    ref: 'https://docs.aws.amazon.com/systems-manager/latest/userguide/setup-create-vpc.html',
    check(ctx) {
      const f = ctx.facts(), issues = [];
      ctx.ofType('ec2').filter(e => SUBNET_TYPES.includes(ctx.zoneOf(e))).forEach(e => {
        const sms = ctx.linkedNodes(e, 'sessionmanager');
        if (!sms.length || sms.some(m => f.link(e.id, m.id))) return;
        issues.push({ nodeIds: [e.id, ...sms.map(n => n.id)],
          message: 'EC2가 Session Manager에 닿을 길이 없어요. NAT를 두거나 VPC Endpoints를 Session Manager와 이어 주세요.' });
      });
      return issues;
    },
  },
  {
    // 근거: CTR-01, NET-02
    id: 17, level: 'warn', message: '컨테이너 위치',
    pillars: ['security'],
    basis: '퍼블릭 서브넷의 컨테이너는 공인 IP를 받으면 인터넷에 드러나요.',
    ref: 'https://docs.aws.amazon.com/securityhub/latest/userguide/ecs-controls.html',
    check(ctx) {
      return ctx.containerNodes().filter(n => subnetReachOf(ctx, n) === 'public').map(n => ({ nodeIds: [n.id],
        message: `${eunNeun(SVC_MAP[n.type].name)} 퍼블릭 서브넷에 있어요. 프라이빗 서브넷으로 옮겨 주세요.` }));
    },
  },
  {
    // 근거: CTR-02, NET-11
    id: 18, level: 'error', message: '컨테이너 이미지 경로',
    pillars: ['security', 'operations'],
    basis: '컨테이너는 ECR에서 이미지를 받아야 시작해요. 프라이빗 서브넷에서는 NAT나 ECR용 VPC Endpoints가 필요해요.',
    ref: 'https://docs.aws.amazon.com/AmazonECR/latest/userguide/vpc-endpoints.html',
    check(ctx) {
      const f = ctx.facts(), issues = [];
      ctx.containerNodes().filter(n => SUBNET_TYPES.includes(ctx.zoneOf(n))).forEach(n => {
        const ecrs = ctx.linkedNodes(n, 'ecr');
        if (!ecrs.length || ecrs.some(r => f.link(n.id, r.id))) return;
        issues.push({ nodeIds: [n.id, ...ecrs.map(r => r.id)],
          message: `${SVC_MAP[n.type].name}가 ECR에 닿지 않아 이미지를 받지 못해요. NAT를 두거나 VPC Endpoints를 ECR과 이어 주세요.` });
      });
      return issues;
    },
  },
  {
    // 근거: CTR-03
    id: 19, level: 'error', message: 'EKS 서브넷 AZ',
    pillars: ['reliability'],
    basis: 'EKS 클러스터는 서로 다른 AZ의 서브넷이 2개 이상 있어야 만들 수 있어요.',
    ref: 'https://docs.aws.amazon.com/eks/latest/userguide/network-reqs.html',
    check(ctx) {
      const eks = ctx.s.nodes.filter(n => n.type === 'eks');
      if (!eks.length || subnetAzCount(ctx) !== 1) return [];
      return [{ nodeIds: eks.map(n => n.id), message: 'EKS에는 서로 다른 AZ의 서브넷이 2개 이상 필요해요. 다른 AZ에도 서브넷을 만들어 주세요.' }];
    },
  },
  {
    // 근거: HY-01 — 사실 계산기와 같은 뜻(IDC ↔ VPC는 VPN·DX로만)을 선 단위로 본다
    id: 20, level: 'error', message: 'IDC 연결 경로',
    pillars: ['security', 'reliability'],
    basis: 'IDC와 VPC는 고객 게이트웨이 ↔ VPN·Direct Connect ↔ VGW로만 이어져요.',
    ref: 'https://docs.aws.amazon.com/vpn/latest/s2svpn/how_it_works.html',
    check(ctx) {
      const issues = [];
      const linked = n => ctx.s.edges.map(e => edgeOtherEnd(e, n.id, ctx.s)).filter(Boolean);
      const names = list => [...new Set(list.map(m => SVC_MAP[m.type].name))].join('·');
      ctx.ofType(...ONPREM_TYPES).forEach(n => {
        const ok = n.type === 'onprem-server' ? 'mgn' : 'dms';   // 근거: MG-04, DM-02 — 복제는 인터넷으로도 간다
        const bad = linked(n).filter(m => !ONPREM_TYPES.includes(m.type) && m.type !== 'cgw' && m.type !== ok && !USER_TYPES.includes(m.type));
        if (bad.length) issues.push({ nodeIds: [n.id, ...bad.map(m => m.id)],
          message: `${SVC_MAP[n.type].name}는 ${names(bad)}와 바로 이을 수 없어요. 고객 게이트웨이 → VPN·Direct Connect → VGW를 거쳐 주세요.` });
      });
      ctx.ofType('cgw').forEach(g => {
        const bad = linked(g).filter(m => !ONPREM_TYPES.includes(m.type) && m.type !== 'vgw' && m.type !== 'cgw');
        if (bad.length) issues.push({ nodeIds: [g.id, ...bad.map(m => m.id)],
          message: `고객 게이트웨이는 ${names(bad)}와 바로 이을 수 없어요. AWS 쪽은 VGW와만 이어 주세요.` });
      });
      return issues;
    },
  },
  {
    // 근거: HY-01, HY-02
    id: 21, level: 'error', message: 'VPN·Direct Connect 연결',
    pillars: ['reliability'],
    basis: 'VPN·Direct Connect는 IDC의 고객 게이트웨이와 VPC 경계의 VGW를 이어요.',
    ref: 'https://docs.aws.amazon.com/vpn/latest/s2svpn/SetUpVPNConnections.html',
    check(ctx) {
      const issues = [];
      const hasVpc = ctx.s.containers.some(c => c.type === 'vpc');
      ctx.ofType('vgw').forEach(v => {
        if (ctx.zoneOf(v) === 'outside') issues.push({ nodeIds: [v.id], message: 'VGW가 VPC에 붙어 있지 않아요. VPC 경계선에 놓아 주세요.' });
        if (!ctx.neighborsOf(v, 'cgw').length) issues.push({ nodeIds: [v.id], message: 'VGW가 고객 게이트웨이와 이어져 있지 않아요. VPN이나 Direct Connect로 이어 주세요.' });
      });
      ctx.ofType('cgw').forEach(g => {
        if (hasVpc && !ctx.neighborsOf(g, 'vgw').length) issues.push({ nodeIds: [g.id],
          message: '고객 게이트웨이가 VGW와 이어져 있지 않아요. VPC 경계에 VGW를 두고 이어 주세요.' });
      });
      if (!ctx.ofType('cgw').length && ctx.ofType('vgw').some(v => ctx.s.edges.some(e => e.from === v.id || e.to === v.id))) issues.push({
        nodeIds: ctx.ofType('vgw').map(n => n.id), message: '고객 게이트웨이가 없어요. IDC 안에 두고 VGW와 이어 주세요.' });
      return issues;
    },
  },
  {
    // 근거: MG-01, MG-05, DM-02
    id: 22, level: 'error', message: '마이그레이션 원본·대상',
    pillars: ['reliability'],
    basis: 'MGN은 원본 서버를 복제해 EC2로 띄우고, DMS는 원본 DB를 읽어 대상 DB에 넣어요.',
    ref: 'https://docs.aws.amazon.com/mgn/latest/ug/what-is-application-migration-service.html',
    check(ctx) {
      const issues = [];
      ctx.ofType('mgn').forEach(m => {
        if (!ctx.neighborsOf(m, 'onprem-server').length) issues.push({ nodeIds: [m.id], message: 'MGN에 옮길 원본 서버가 없어요. 온프레미스 서버와 이어 주세요.' });
        if (!ctx.neighborsOf(m, 'ec2').length) issues.push({ nodeIds: [m.id], message: 'MGN에 전환할 EC2가 없어요. 대상 서브넷의 EC2와 이어 주세요.' });
      });
      ctx.ofType('dms').forEach(d => {
        if (!ctx.neighborsOf(d, 'onprem-db').length) issues.push({ nodeIds: [d.id], message: 'DMS에 원본 DB가 없어요. 온프레미스 DB와 이어 주세요.' });
        if (!ctx.neighborsOf(d, 'rds').length) issues.push({ nodeIds: [d.id], message: 'DMS에 대상 DB가 없어요. RDS와 이어 주세요.' });
      });
      return issues;
    },
  },
  {
    // 근거: DM-01
    id: 23, level: 'error', message: 'DMS 서브넷 AZ',
    pillars: ['reliability'],
    basis: 'DMS 복제 인스턴스는 서로 다른 AZ의 서브넷이 2개 이상 있어야 만들 수 있어요.',
    ref: 'https://docs.aws.amazon.com/dms/latest/userguide/CHAP_ReplicationInstance.VPC.html',
    check(ctx) {
      const dms = ctx.ofType('dms');
      if (!dms.length || subnetAzCount(ctx) !== 1) return [];
      return [{ nodeIds: dms.map(n => n.id), message: 'DMS에는 서로 다른 AZ의 서브넷이 2개 이상 필요해요. 다른 AZ에도 서브넷을 만들어 주세요.' }];
    },
  },
  {
    // 근거: SV-01, SV-02, SV-04, NET-11
    id: 24, level: 'error', message: 'Lambda 연결',
    pillars: ['reliability', 'security'],
    basis: 'VPC 밖의 Lambda는 VPC 안에 닿지 않고, VPC 안의 Lambda는 밖으로 나가려면 VPC Endpoints나 NAT가 필요해요.',
    ref: 'https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc.html',
    check(ctx) {
      const f = ctx.facts(), issues = [];
      const lambdas = ctx.ofType('lambda');
      ctx.ofType('apigw').forEach(gw => {
        if (!lambdas.some(l => f.reach(gw.id, l.id))) issues.push({ nodeIds: [gw.id],
          message: 'API Gateway가 요청을 보낼 Lambda가 없어요. API Gateway와 Lambda를 이어 주세요.' });
      });
      lambdas.forEach(l => {
        const lost = ctx.linkedNodes(l, 'rds', 'rdsproxy', 'rds-replica', 'dynamodb', 's3').filter(m => !f.link(l.id, m.id));
        if (!lost.length) return;
        const names = [...new Set(lost.map(n => SVC_MAP[n.type].name))].join('·');
        issues.push({ nodeIds: [l.id, ...lost.map(n => n.id)], message: ctx.zoneOf(l) === 'outside'
          ? `VPC 밖의 Lambda는 VPC 안의 ${names}에 닿지 않아요. Lambda를 프라이빗 서브넷에 두세요.`
          : `VPC 안의 Lambda가 ${names}에 닿지 않아요. VPC Endpoints를 ${names}와 잇거나 NAT를 두세요.` });
      });
      return issues;
    },
  },
  {
    // 근거: RL-04, NET-02
    id: 25, level: 'error', message: '점프 서버 위치',
    pillars: ['security', 'operations'],
    basis: '점프 서버(Bastion)는 관리자가 밖에서 들어오는 디딤돌이라 인터넷에서 닿는 퍼블릭 서브넷에 둬요.',
    ref: 'https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/vpc-bastion-host.html',
    check(ctx) {
      return ctx.bastions().filter(b => SUBNET_TYPES.includes(ctx.zoneOf(b)) && subnetReachOf(ctx, b) !== 'public').map(b => ({ nodeIds: [b.id],
        message: '점프 서버가 밖에서 닿지 않는 서브넷에 있어요. IGW가 있는 퍼블릭 서브넷으로 옮기거나 Session Manager를 쓰세요.' }));
    },
  },
  {
    // 근거: RL-03, NET-12
    id: 27, level: 'error', message: '내부 Load Balancer',
    pillars: ['security', 'reliability'],
    basis: '내부 Load Balancer는 사설 IP만 있어 VPC 안에서만 닿아요.',
    ref: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html',
    check(ctx) {
      return ctx.ofType('lb').filter(lb => ctx.isInternalLb(lb)).flatMap(lb => {
        const outs = ctx.linkedNodes(lb, ...LB_INTERNET_TYPES);
        if (!outs.length) return [];
        return [{ nodeIds: [lb.id, ...outs.map(o => o.id)],
          message: `내부 Load Balancer는 ${[...new Set(outs.map(o => SVC_MAP[o.type].name))].join('·')}에서 닿지 않아요. 종류를 인터넷용으로 바꾸거나 연결을 옮기세요.` }];
      });
    },
  },
];

// 옮기기 전 구성(VPC 없이 IDC만): 판정 기준이 AWS 구성에 대한 것이라 IDC 안 흐름만 본다
const ONPREM_RULES = [
  {
    id: 'P1', level: 'error', message: '온프레미스 흐름',
    pillars: ['reliability'],
    basis: '옮기기 전 구성도 사용자 → 서버 → DB가 이어져야 옮긴 뒤와 비교할 수 있어요.',
    ref: 'https://docs.aws.amazon.com/whitepapers/latest/aws-vpc-connectivity-options/aws-site-to-site-vpn.html',
    check(ctx) {
      const f = ctx.facts();
      const users = ctx.ofType(...USER_TYPES), servers = ctx.ofType('onprem-server'), dbs = ctx.ofType('onprem-db');
      const missing = [];
      if (!users.length) missing.push('사용자');
      if (!servers.length) missing.push('온프레미스 서버');
      if (!dbs.length) missing.push('온프레미스 DB');
      if (missing.length) return [{ message: `${missing.join(', ')}가 없어요. 사용자 → 온프레미스 서버 → 온프레미스 DB로 그려 주세요.` }];
      const issues = [];
      if (!servers.some(sv => users.some(u => f.reach(u.id, sv.id)))) issues.push({ nodeIds: servers.map(n => n.id),
        message: '사용자가 온프레미스 서버와 이어져 있지 않아요. 둘을 이어 주세요.' });
      if (!servers.some(sv => dbs.some(d => f.reach(sv.id, d.id)))) issues.push({ nodeIds: servers.map(n => n.id),
        message: '온프레미스 서버가 온프레미스 DB와 이어져 있지 않아요. 둘을 이어 주세요.' });
      return issues;
    },
  },
];

function isOnpremOnly(s = state) {
  return s.containers.some(c => c.type === 'idc') && !s.containers.some(c => c.type === 'vpc');
}

// 사용자(또는 사용자 — CloudFront) → API Gateway → Lambda. 근거: SV-04
function hasServerlessEntry(ctx) {
  const front = gw => ctx.neighborsOf(gw, ...USER_TYPES).length || ctx.neighborsOf(gw, 'cloudfront').some(cf => ctx.neighborsOf(cf, ...USER_TYPES).length);
  return ctx.ofType('apigw').some(gw => front(gw) && ctx.neighborsOf(gw, 'lambda').length);
}

function subnetReachOf(ctx, n) {
  const c = ctx.findContainer(n.parentContainer);
  return c && SUBNET_TYPES.includes(c.type) ? ctx.facts().subnetReach.get(c.id) : null;
}

function subnetAzCount(ctx) {
  const subnets = ctx.s.containers.filter(c => SUBNET_TYPES.includes(c.type));
  return new Set(subnets.map(c => c.parentContainer).filter(id => ctx.findContainer(id)?.type === 'az')).size;
}

// 지금 닿는 사용자 → DB(없으면 앱) 경로가 AZ 하나를 끄면 끊기는지. 지금 경로가 없으면 null (다른 판정이 알림)
function azFailures(ctx) {
  const f = ctx.facts(), s = ctx.s;
  const users = ctx.ofType(...USER_TYPES);
  const of = types => s.nodes.filter(n => types.includes(n.type));
  const pairs = targets => users.flatMap(u => targets.filter(t => f.reach(u.id, t.id)).map(t => [u, t]));
  let toDb = true, live = pairs(of(['rds', 'onprem-db', 'dynamodb']));
  if (!live.length) { toDb = false; live = pairs([...ctx.ofType(...APP_TYPES), ...of(['lambda'])]); }
  if (!live.length) return null;
  const azs = s.containers.filter(c => c.type === 'az' && s.nodes.some(n => azOf(n, s)?.id === c.id));
  const nodesOnPath = list => new Set(list.flatMap(([u, t]) => f.path(u.id, t.id) || [])
    .flatMap(id => { const e = s.edges.find(x => x.id === id); return e ? [e.from, e.to] : []; }));
  const fails = azs.flatMap(az => {
    const g = factsWithoutAz(az.id, s);
    // DB는 지금 닿는 DB마다 (본체가 멈추면 Standby가 이어받음), 앱은 하나라도 닿으면
    const alive = t => users.some(u => g.reach(u.id, t.id) || (g.takeover.has(t.id) && g.reach(u.id, g.takeover.get(t.id))));
    const dead = live.filter(([, t]) => !alive(t));
    if (toDb ? !dead.length : dead.length < live.length) return [];
    const onPath = nodesOnPath(dead);
    const noStandby = dead.some(([, t]) => t.type === 'rds' && g.down.has(t.id) && !g.takeover.has(t.id));
    return [{ az, noStandby, lost: s.nodes.filter(n => onPath.has(n.id) && azOf(n, s)?.id === az.id) }];
  });
  return { toDb, fails, azCount: azs.length };
}

function validateArchitecture(s = state) {
  const ctx = buildContext(false, s);
  const issues = [];
  const onprem = isOnpremOnly(s);
  (onprem ? ONPREM_RULES : VALIDATION_RULES).forEach(rule => {
    rule.check(ctx).forEach(it => issues.push({ rule, message: it.message, nodeIds: it.nodeIds || [] }));
  });
  const praises = [];
  const addPraises = (rules, found, c) => rules.forEach(rule => {
    if (!rule.praise || found.some(f => f.rule === rule)) return;
    rule.praise(c).forEach(p => praises.push({ rule, text: p.text, nodeIds: p.nodeIds || [] }));
  });
  if (!onprem) addPraises(VALIDATION_RULES, issues, ctx);
  // 박스별 강조 단계 (오류가 경고보다 우선)
  const nodeLevels = new Map();
  issues.forEach(i => i.nodeIds.forEach(id => {
    if (i.rule.level === 'error' || !nodeLevels.has(id)) nodeLevels.set(id, i.rule.level);
  }));
  const status = issues.some(i => i.rule.level === 'error') ? 'error' : issues.length ? 'warn' : 'ok';

  const allCtx = buildContext(true, s);
  const suggestions = [];
  (onprem ? [] : SUGGESTION_RULES).forEach(rule => {
    rule.check(allCtx).forEach(it => suggestions.push({ rule, reason: it.reason, action: it.action, nodeIds: it.nodeIds || [] }));
  });
  const suggestNodes = new Set(suggestions.flatMap(s => s.nodeIds).filter(id => !nodeLevels.has(id)));
  if (!onprem) addPraises(SUGGESTION_RULES, suggestions, allCtx);
  return { status, issues, nodeLevels, suggestions, suggestNodes, praises, mode: onprem ? 'onprem' : 'aws' };
}
