// @ts-check
// js/rules/suggestions.js — 생각해 볼 점·제거 제안 (판정에는 영향 없음)

/* kind: 'think'(생각해 볼 점: 트레이드오프라 정답이 하나가 아님) | 'remove'(제거: 통신하지 않는 연결)
   check(ctx) → [{ reason, action, nodeIds }]. think의 reason은 질문, basis는 장단점 한 줄.
   id는 화면 번호이자 criteria 문서가 가리키는 번호라 배열 순서에 맞춰 바꾸지 않는다. */
const SUGGESTION_RULES = [
  {
    // 근거: CACHE-02
    id: 1, kind: 'think', title: 'DB 캐싱',
    pillars: ['performance'],
    basis: '자주 읽는 데이터를 캐시에 두면 빠르고 DB 부담이 줄어요. 대신 캐시와 DB 값이 어긋나지 않게 관리해야 해요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/framework/perf_data_access_patterns_caching.html',
    praise(ctx) {
      const ec2s = ctx.ofType(...APP_TYPES).filter(e => ctx.neighborsOf(e, 'elasticache').length);
      if (!ec2s.length) return [];
      return [{ nodeIds: [...ec2s, ...ec2s.flatMap(e => ctx.neighborsOf(e, 'elasticache'))].map(n => n.id),
        text: '앱 서버가 ElastiCache에서 자주 쓰는 데이터를 먼저 찾아요. DB 부담이 줄고 응답이 빨라져요.' }];
    },
    check(ctx) {
      const pairs = ctx.ofType(...APP_TYPES).flatMap(e => ctx.neighborsOf(e, 'rds').map(r => [e, r]));
      if (!pairs.length || ctx.ofType(...APP_TYPES).some(e => ctx.neighborsOf(e, 'elasticache').length)) return [];
      return [{
        nodeIds: [...new Set(pairs.flat().map(n => n.id))],
        reason: '같은 데이터를 자주 읽는다면 캐시를 둘까요?',
        action: ctx.ofType('elasticache').length ? 'ElastiCache를 앱 서버와 이어요.' : 'ElastiCache를 DB 서브넷에 두고 앱 서버와 이어요.',
      }];
    },
  },
  {
    id: 2, kind: 'think', title: 'CDN 사용',
    pillars: ['performance', 'cost'],
    basis: '사용자 가까운 엣지에서 응답해 빠르고 서버 부담이 줄어요. 대신 캐시를 지우는 시점을 정해야 해요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/framework/perf_networking_choose_workload_location_network_requirements.html',
    praise(ctx) {
      const cfs = ctx.ofType('cloudfront').filter(cf => ctx.neighborsOf(cf, ...USER_TYPES).length);
      if (!cfs.length) return [];
      return [{ nodeIds: cfs.map(n => n.id),
        text: 'CloudFront가 사용자와 가까운 엣지에서 먼저 응답해요. 빠르고, 서버가 받는 요청도 줄어요.' }];
    },
    check(ctx) {
      const users = ctx.ofType(...USER_TYPES);
      if (!users.length) return [];
      const direct = users.filter(u => ctx.neighborsOf(u, 's3', ...APP_TYPES).length);
      if (direct.length) return [{
        nodeIds: direct.flatMap(u => [u.id, ...ctx.neighborsOf(u, 's3', ...APP_TYPES).map(n => n.id)]),
        reason: '파일을 S3·서버에서 바로 받는데, CloudFront를 거치게 할까요?',
        action: '사용자 — CloudFront — S3(또는 IGW)로 이어요.',
      }];
      if (users.some(u => ctx.neighborsOf(u, 'cloudfront').length)) return [];
      return [{
        nodeIds: users.map(u => u.id),
        reason: '정적 파일이 많거나 사용자가 멀리 있다면 CDN을 둘까요?',
        action: !ctx.ofType('igw').length && ctx.ofType('apigw').length
          ? '사용자 — CloudFront — API Gateway로 이어요.'
          : '사용자 — CloudFront — IGW로 이어요.',
      }];
    },
  },
  {
    // 근거: S3-01, VPCE-01, DDB-S-01
    id: 3, kind: 'think', title: 'S3·DynamoDB 전용 통로',
    pillars: ['security', 'cost'],
    basis: '게이트웨이 엔드포인트는 무료이고 NAT 데이터 요금이 줄어요. 대신 서비스마다 하나씩 둬야 해요.',
    ref: 'https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html',
    praise(ctx) {
      const eps = ctx.ofType('vpce').filter(v => ctx.neighborsOf(v, 's3', 'dynamodb').length);
      if (!eps.length) return [];
      return [{ nodeIds: eps.map(n => n.id),
        text: 'VPC Endpoints로 NAT 없이 S3·DynamoDB에 비공개로 접속해요. NAT 데이터 처리 요금도 줄어요.' }];
    },
    check(ctx) {
      // 근거: DDB-S-01 — 엔드포인트는 서비스마다 따로라, VPC Endpoints가 하나 있다고 통과시키지 않음
      return ctx.ofType(...APP_TYPES).filter(e => ctx.zoneOf(e) === 'private').flatMap(e => {
        const bare = ctx.neighborsOf(e, 's3', 'dynamodb').filter(sv => !ctx.neighborsOf(sv, 'vpce').length);
        if (!bare.length) return [];
        const names = [...new Set(bare.map(ctx.nameOf))].join('·');
        return [{
          nodeIds: [e.id, ...bare.map(n => n.id)],
          reason: `${ctx.nameOf(e)}가 ${names}에 NAT를 거쳐 가는데, 전용 통로를 둘까요?`,
          action: `VPC Endpoints를 VPC 안에 두고 ${names}와 이어요.`,
        }];
      });
    },
  },
  {
    // 근거: SRV-03, SRV-04
    id: 4, kind: 'think', title: '자동 확장',
    pillars: ['reliability', 'cost'],
    basis: '사용량에 맞춰 서버 수가 늘고 줄어 몰릴 때 버티고 한가할 때 아껴요. 대신 늘리고 줄이는 기준을 정해야 해요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_adapt_to_changes_autoscale_adapt.html',
    praise(ctx) {
      const used = ctx.asgGroups().filter(g => g.members.length);
      if (!used.length) return [];
      return [{ nodeIds: used.flatMap(g => g.members.map(e => e.id)),
        text: 'Auto Scaling 그룹이 두 AZ의 EC2를 묶었어요. 사용량에 맞춰 늘고 줄며, 한 AZ에 장애가 나도 버텨요.' }];
    },
    check(ctx) {
      const ec2s = ctx.ofType('ec2');
      const groups = ctx.asgGroups();
      const used = groups.filter(g => g.members.length);
      if (!used.length) {
        if (ec2s.length < 2) return [];
        return [{
          nodeIds: ec2s.map(e => e.id),
          reason: '사용량이 오르내린다면 EC2 수를 자동으로 조절할까요?',
          action: groups.length ? 'Auto Scaling 그룹 영역이 EC2를 감싸게 해요.' : 'Auto Scaling 그룹을 두 AZ의 프라이빗 서브넷에 걸쳐 놓고 EC2를 넣어요.',
        }];
      }
      return used.filter(g => new Set(g.members.map(ctx.azOf)).size < 2).map(g => ({
        nodeIds: g.members.map(e => e.id),
        reason: 'Auto Scaling 그룹이 한 AZ에만 있는데, 다른 AZ로 넓힐까요?',
        action: '그룹 영역을 다른 AZ의 프라이빗 서브넷까지 넓히고 EC2를 둬요.',
      }));
    },
  },
  {
    // 근거: CT-01, CT-02
    id: 5, kind: 'think', title: '모니터링·감사',
    pillars: ['operations', 'security'],
    basis: '상태 지표와 작업 기록이 있어야 문제를 빨리 알고 원인을 찾아요. 대신 로그 보관 비용이 들어요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_detect_investigate_events_app_service_logging.html',
    praise(ctx) {
      // 근거: CT-02 — CloudTrail 로그가 CloudWatch Logs로 가야 이상한 작업을 바로 알림받음
      const pairs = ctx.ofType('cloudtrail').flatMap(t => ctx.neighborsOf(t, 'cloudwatch').map(w => [t, w]));
      if (!ctx.ofType(...APP_TYPES).length || !pairs.length) return [];
      return [{ nodeIds: [...new Set(pairs.flat().map(n => n.id))],
        text: 'CloudTrail(작업 기록)을 CloudWatch(상태·경보)와 이었어요. 문제를 빨리 알아채고 원인을 찾을 수 있어요.' }];
    },
    check(ctx) {
      if (!ctx.ofType(...APP_TYPES).length) return [];
      const missing = [];
      if (!ctx.ofType('cloudwatch').length) missing.push('CloudWatch');
      if (!ctx.ofType('cloudtrail').length) missing.push('CloudTrail');
      if (!missing.length) {
        const traces = ctx.ofType('cloudtrail');
        if (traces.some(t => ctx.neighborsOf(t, 'cloudwatch').length)) return [];
        return [{
          nodeIds: [...traces, ...ctx.ofType('cloudwatch')].map(n => n.id),
          reason: '이상한 작업이 있을 때 바로 알림을 받을까요?',
          action: 'CloudTrail — CloudWatch를 이어요.',
        }];
      }
      return [{
        nodeIds: [],
        reason: '서버 상태와 누가 무엇을 바꿨는지 기록할까요?',
        action: `${missing.join('·')}을 VPC 밖에 둬요.`,
      }];
    },
  },
  {
    // 근거: RL-04
    id: 6, kind: 'think', title: 'Bastion 서버',
    pillars: ['security', 'cost'],
    basis: 'Session Manager를 쓰면 열린 접속 포트와 관리용 서버가 필요 없어요. 대신 서버에 SSM Agent와 권한이 있어야 해요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_protect_compute_reduce_manual_management.html',
    check(ctx) {
      const bastions = ctx.bastions();
      if (!bastions.length) return [];
      return [{
        nodeIds: bastions.map(e => e.id),
        reason: '점프 서버 대신 Session Manager로 접속할까요?',
        action: '점프 서버를 지우고 Session Manager를 EC2와 이어요.',
      }];
    },
  },
  {
    // 근거: CACHE-02, CF-01, R53-02, VPCE-02, LB-06
    id: 7, kind: 'remove', title: '불필요한 연결',
    pillars: [],
    basis: '실제로 오가는 요청이 없는 선은 구성을 잘못 읽게 해요.',
    ref: 'https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html',
    check(ctx) {
      const f = ctx.facts();
      const PAIRS = [
        ['elasticache', RDS_TYPES, '캐시는 DB 앞에서 요청을 넘기지 않아요. 앱이 캐시와 DB에 각각 접속해요.', '이 선을 지우고 앱 서버를 ElastiCache·RDS와 각각 이어요.'],
        ['cloudfront', RDS_TYPES, 'CloudFront의 원본은 S3나 Load Balancer예요.', '이 선을 지우고 앱 서버 — RDS로 이어요.'],
        ['vpce', ['igw', 'nat'], 'VPC Endpoints는 IGW·NAT 없이 서비스로 가는 길이에요.', '이 선을 지우고 VPC Endpoints를 S3·DynamoDB와 이어요.'],
        ['lb', ['nat'], 'NAT는 밖으로 나가는 연결만 도와서 Load Balancer와 오가는 요청이 없어요.', '이 선을 지우세요. NAT는 EC2 — NAT — IGW로 이어요.'],
      ];
      const issues = [];
      PAIRS.forEach(([type, others, reason, action]) => {
        ctx.ofType(type).forEach(n => ctx.neighborsOf(n, ...others).forEach(m => issues.push({
          nodeIds: [n.id, m.id], reason: `${ctx.nameOf(n)} — ${ctx.nameOf(m)}: ${reason}`, action,
        })));
      });
      // 근거: R53-02 — 도메인은 인터넷에서 닿는 입구에만 의미가 있음
      ctx.ofType('route53').forEach(r => ctx.neighborsOf(r, ...APP_TYPES, ...RDS_TYPES)
        .filter(m => !f.internetIn.has(m.id)).forEach(m => issues.push({
          nodeIds: [r.id, m.id],
          reason: `Route 53 — ${ctx.nameOf(m)}: 인터넷에서 닿지 않는 곳이라 도메인으로 찾아갈 수 없어요.`,
          action: '이 선을 지우고 Route 53을 CloudFront나 Load Balancer와 이어요.',
        })));
      return issues;
    },
  },
  {
    // 근거: R53-01
    id: 8, kind: 'think', title: '도메인 연결(DNS)',
    pillars: ['reliability'],
    basis: '도메인으로 들어오면 주소가 바뀌어도 사용자는 그대로 접속하고, 상태 확인으로 문제 있는 곳을 피해요. 대신 도메인 비용이 들어요.',
    ref: 'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover.html',
    praise(ctx) {
      const dns = ctx.ofType('route53').filter(r => ctx.neighborsOf(r, ...USER_TYPES).length);
      if (!dns.length) return [];
      return [{ nodeIds: dns.map(n => n.id),
        text: 'Route 53으로 도메인 이름을 연결했어요. 상태 확인을 켜면 문제가 생긴 곳을 피해 안내할 수 있어요.' }];
    },
    check(ctx) {
      const users = ctx.ofType(...USER_TYPES).filter(u => ctx.neighborsOf(u, 'igw', 'cloudfront').length);
      if (!users.length || users.some(u => ctx.neighborsOf(u, 'route53').length)) return [];
      const dns = ctx.ofType('route53');
      return [{
        nodeIds: [...users, ...dns].map(n => n.id),
        reason: '사용자가 도메인 이름(example.com)으로 들어오게 할까요?',
        action: dns.length ? 'Route 53을 사용자와 이어요.' : 'Route 53을 VPC 밖에 두고 사용자와 이어요.',
      }];
    },
  },
  {
    // 근거: SV-10
    id: 9, kind: 'think', title: '웹 방화벽',
    pillars: ['security'],
    basis: 'WAF가 위험한 요청을 입구에서 막아요. 대신 규칙을 관리하고 정상 요청이 막히지 않는지 봐야 해요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_network_protection_inspection.html',
    praise(ctx) {
      const wafs = ctx.ofType('waf').filter(w => ctx.neighborsOf(w, 'cloudfront', 'lb', 'apigw').length);
      if (!wafs.length) return [];
      return [{ nodeIds: wafs.map(n => n.id),
        text: 'WAF로 들어오는 요청을 검사해요. SQL 인젝션 같은 흔한 웹 공격을 앞단에서 막아요.' }];
    },
    check(ctx) {
      const fronts = ctx.ofType('cloudfront', 'lb', 'apigw').filter(f => !ctx.isInternalLb(f));
      if (!fronts.length || !ctx.ofType(...USER_TYPES).length) return [];
      // 근거: WAF-03 — 입구마다 WAF가 따로 있어야 함
      const bare = fronts.filter(f => !ctx.neighborsOf(f, 'waf').length);
      if (!bare.length) return [];
      const names = [...new Set(bare.map(ctx.nameOf))].join('·');
      return [{
        nodeIds: bare.map(f => f.id),
        reason: bare.length < fronts.length
          ? `${names}로 들어오는 요청도 검사할까요?`
          : '인터넷에서 들어오는 요청을 WAF로 검사할까요?',
        action: bare.length < fronts.length ? `${names}에도 WAF를 이어요.` : 'WAF를 VPC 밖에 두고 입구(CloudFront·Load Balancer·API Gateway)와 이어요.',
      }];
    },
  },
  {
    id: 10, kind: 'remove', title: 'WAF를 사이에 둔 연결',
    pillars: [],
    basis: 'WAF는 길이 아니라 입구에 붙이는 검사 규칙이라, WAF로 이어도 요청이 오가지 않아요.',
    ref: 'https://docs.aws.amazon.com/waf/latest/developerguide/waf-chapter.html',
    check(ctx) {
      const reached = userReached(ctx);
      const HOW = {
        cloudfront: '사용자 — CloudFront — IGW로 이어요.',
        lb: 'IGW — Load Balancer — EC2로 이어요.',
      };
      return ctx.ofType('waf').flatMap(w => {
        const fronts = ctx.neighborsOf(w, 'cloudfront', 'lb');
        const off = fronts.filter(f => !reached(f));
        if (fronts.length < 2 || !off.length) return [];
        return [{
          nodeIds: [w.id, ...fronts.map(f => f.id)],
          reason: `WAF가 ${fronts.map(ctx.nameOf).join('·')}를 잇는 길처럼 놓여, ${off.map(ctx.nameOf).join('·')}에 요청이 닿지 않아요.`,
          action: [...new Set(off.map(f => HOW[f.type]))].join(' '),
        }];
      });
    },
  },
  {
    // 근거: WAF-01, WAF-02 (WAF는 검증 대상이 아니라 제안으로, 사용자 결정 2026-10-27)
    id: 13, kind: 'remove', title: '잘못된 WAF 연결',
    pillars: [],
    basis: 'WAF는 CloudFront·ALB·API Gateway(REST)에만, 입구 하나에 하나씩 붙여요. CloudFront용 WAF는 다른 입구와 같이 못 써요.',
    ref: 'https://docs.aws.amazon.com/waf/latest/developerguide/web-acl-associating-aws-resource.html',
    check(ctx) {
      const issues = [];
      const FRONTS = ['cloudfront', 'lb', 'apigw'];
      const reached = userReached(ctx);
      ctx.ofType('waf').forEach(w => {
        ctx.neighborsOf(w, ...SERVICES.map(v => v.type).filter(t => !FRONTS.includes(t))).forEach(m => issues.push({
          nodeIds: [w.id, m.id],
          reason: `WAF — ${ctx.nameOf(m)}: WAF는 ${ctx.nameOf(m)}에 붙일 수 없어요.`,
          action: '이 선을 지우고 WAF를 CloudFront·Load Balancer·API Gateway와 이어요.',
        }));
        const fronts = ctx.neighborsOf(w, ...FRONTS);
        // 요청이 닿지 않는 입구가 있으면 제안 10이 이미 알림
        if (fronts.every(reached) && fronts.some(f => f.type === 'cloudfront') && fronts.some(f => f.type !== 'cloudfront')) {
          const others = [...new Set(fronts.filter(f => f.type !== 'cloudfront').map(ctx.nameOf))].join('·');
          issues.push({
            nodeIds: [w.id, ...fronts.map(f => f.id)],
            reason: `WAF 하나가 CloudFront와 ${others}에 함께 붙어 있어요. CloudFront용 WAF는 따로 둬야 해요.`,
            action: `CloudFront용 WAF와 ${others}용 WAF를 따로 둬요.`,
          });
        }
      });
      ctx.ofType(...FRONTS).forEach(f => {
        const wafs = ctx.neighborsOf(f, 'waf');
        if (wafs.length > 1) issues.push({
          nodeIds: [f.id, ...wafs.map(w => w.id)],
          reason: `${ctx.nameOf(f)}에 WAF가 ${wafs.length}개예요. 입구 하나에는 하나만 붙어요.`,
          action: 'WAF 하나만 남기고 나머지 선을 지워요.',
        });
      });
      return issues;
    },
  },
  {
    // 근거: LB-03
    id: 11, kind: 'think', title: 'Load Balancer 하나로',
    pillars: ['reliability', 'cost'],
    basis: '하나를 여러 AZ에 걸쳐 쓰면 요청을 AZ 사이에 나누고 관리할 곳이 줄어요. 따로 둘 이유(서비스 분리 등)가 있으면 그대로 둬도 돼요.',
    ref: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html',
    praise(ctx) {
      const lbs = ctx.ofType('lb').filter(lb => new Set(lbTargetsOf(ctx, lb).map(ctx.azOf).filter(Boolean)).size > 1);
      if (!lbs.length) return [];
      return [{ nodeIds: lbs.map(n => n.id),
        text: 'Load Balancer 하나가 여러 AZ의 앱 서버에 요청을 나눠요. 한 AZ에 장애가 나도 나머지 AZ로 이어가요.' }];
    },
    check(ctx) {
      const one = ctx.ofType('lb').filter(lb => lbAzsOf(ctx, lb).length === 1);
      // 인터넷용 하나 + 내부용 하나는 "AZ마다 따로"가 아님
      const lbs = [false, true].map(inner => one.filter(lb => ctx.isInternalLb(lb) === inner))
        .find(g => new Set(g.map(lb => lbAzsOf(ctx, lb)[0].id)).size >= 2);
      if (!lbs) return [];
      return [{
        nodeIds: lbs.map(n => n.id),
        reason: 'AZ마다 따로 둔 Load Balancer를 하나로 합칠까요?',
        action: 'Load Balancer 하나를 두 AZ의 앱 서버와 모두 이어요.',
      }];
    },
  },
  {
    // 근거: NAT-02
    id: 12, kind: 'think', title: 'NAT를 AZ마다',
    pillars: ['reliability', 'cost'],
    basis: 'AZ마다 NAT를 두면 한 AZ가 멈춰도 다른 AZ 서버가 밖으로 나가요. 대신 NAT 요금이 AZ 수만큼 들어요.',
    ref: 'https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html',
    praise(ctx) {
      const { azs, covered } = natCoverage(ctx);
      if (azs.length < 2 || covered.length < azs.length || natCut(ctx)) return [];
      return [{ nodeIds: ctx.ofType('nat').map(n => n.id),
        text: 'NAT를 AZ마다 두었어요. 한 AZ에 장애가 나도 다른 AZ의 서버는 인터넷으로 나갈 수 있어요.' }];
    },
    check(ctx) {
      const c = natCut(ctx);
      if (!c) return [];
      return [{
        nodeIds: [...ctx.ofType('nat'), ...c.cut].map(n => n.id),
        reason: `${c.az.label}가 멈추면 다른 AZ의 ${[...new Set(c.cut.map(ctx.nameOf))].join('·')}도 밖으로 못 나가요. AZ마다 NAT를 둘까요?`,
        action: `${[...new Set(c.cut.map(e => ctx.azOf(e)?.label))].join(', ')}의 퍼블릭 서브넷에도 NAT를 두고 IGW와 이어요.`,
      }];
    },
  },
  {
    // 근거: DB-05
    id: 14, kind: 'think', title: 'DB 서브넷 분리',
    pillars: ['security'],
    basis: 'DB를 따로 된 서브넷에 두면 접근을 서브넷 단위로 더 좁힐 수 있어요. 대신 서브넷이 늘어 관리할 곳이 많아져요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/security-pillar/sec_network_protection_layered.html',
    check(ctx) {
      const dbs = ctx.ofType(...RDS_TYPES).filter(db => ctx.zoneOf(db) === 'private');
      if (!dbs.length) return [];
      return [{
        nodeIds: dbs.map(n => n.id),
        reason: 'DB가 앱 서버와 같은 프라이빗 서브넷에 있는데, DB 서브넷을 나눌까요?',
        action: 'DB 서브넷을 만들어 DB를 옮겨요.',
      }];
    },
  },
  {
    // 근거: SSM-03
    id: 15, kind: 'think', title: 'Session Manager로 서버 관리',
    pillars: ['security', 'operations'],
    basis: '열린 접속 포트·SSH 키 없이 접속하고 기록도 남아요. 대신 서버에 SSM Agent와 권한, 나가는 길이 있어야 해요.',
    ref: 'https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html',
    praise(ctx) {
      const ec2s = ctx.ofType('ec2');
      if (!ec2s.length || ec2s.some(e => !ec2HasSessionManager(e, ctx.s))) return [];
      return [{ nodeIds: ec2s.map(n => n.id),
        text: '모든 EC2를 Session Manager로 관리해요. 열린 접속 포트나 SSH 키 없이 안전하게 접속해요.' }];
    },
    check(ctx) {
      const bare = ctx.ofType('ec2').filter(e => !ec2HasSessionManager(e, ctx.s));
      if (!bare.length) return [];
      return [{
        nodeIds: bare.map(n => n.id),
        reason: 'SSH 포트를 열지 않고 Session Manager로 서버에 들어갈까요?',
        action: 'Session Manager를 VPC 밖에 두고 EC2와 이어요.',
      }];
    },
  },
  {
    // 근거: CTR-04
    id: 16, kind: 'think', title: 'Fargate 짝',
    pillars: ['operations'],
    basis: 'Fargate는 ECS·EKS가 서버 관리 없이 컨테이너를 돌리는 방식이에요. 대신 서버를 직접 고르는 것보다 세부 설정이 적어요.',
    ref: 'https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html',
    check(ctx) {
      const lone = ctx.ofType('fargate').filter(f => !ctx.neighborsOf(f, 'ecs', 'eks').length);
      if (!lone.length) return [];
      return [{
        nodeIds: lone.map(n => n.id),
        reason: '이 Fargate는 어느 ECS·EKS의 컨테이너를 실행하나요?',
        action: 'Fargate를 ECS(또는 EKS)와 이어요.',
      }];
    },
  },
  {
    // 근거: CACHE-04
    id: 18, kind: 'think', title: 'ElastiCache를 다른 AZ에도',
    pillars: ['reliability', 'performance'],
    basis: '다른 AZ에 복제 노드를 두면 장애 때 몇 초 만에 이어받아 DB로 조회가 몰리지 않아요. 대신 노드 요금이 늘어요.',
    ref: 'https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/AutoFailover.html',
    praise(ctx) {
      const caches = ctx.ofType('elasticache');
      if (new Set(caches.map(ctx.azOf).filter(Boolean)).size < 2) return [];
      return [{ nodeIds: caches.map(n => n.id),
        text: 'ElastiCache를 여러 AZ에 두었어요. 한 AZ에 장애가 나도 다른 AZ의 캐시가 이어받아 DB 부담이 갑자기 늘지 않아요.' }];
    },
    check(ctx) {
      const caches = ctx.ofType('elasticache');
      if (new Set(caches.map(ctx.azOf).filter(Boolean)).size !== 1) return [];
      return [{
        nodeIds: caches.map(n => n.id),
        reason: 'ElastiCache가 한 AZ에만 있는데, 다른 AZ에도 둘까요?',
        action: '다른 AZ의 DB 서브넷에도 ElastiCache를 두고 앱 서버와 이어요.',
      }];
    },
  },
  {
    // 근거: HY-07, HY-09
    id: 21, kind: 'think', title: 'IDC 연결 이중화',
    pillars: ['reliability'],
    basis: '연결을 두 개 두면 한 회선이 끊겨도 IDC와 AWS가 계속 통신해요. 대신 회선 비용이 늘어요.',
    ref: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_network_topology_ha_conn_private_networks.html',
    check(ctx) {
      const links = ctx.s.edges.filter(ed => {
        const a = ctx.findNode(ed.from), b = ctx.findNode(ed.to);
        return a && b && ((a.type === 'cgw' && b.type === 'vgw') || (a.type === 'vgw' && b.type === 'cgw'));
      });
      if (links.length !== 1) return [];
      const ed = links[0];
      const kind = edgeInfo(ctx.findNode(ed.from).type, ctx.findNode(ed.to).type, ed.kind || null).kind;
      return [{
        nodeIds: [ed.from, ed.to],
        reason: `IDC 연결이 ${EDGE_KINDS[kind].name} 하나뿐인데, 백업 연결을 둘까요?`,
        action: kind === 'dx'
          ? '고객 게이트웨이와 VGW를 한 번 더 이어 VPN 백업을 둬요.'
          : '고객 게이트웨이와 VGW를 한 번 더 이어 두 번째 연결을 둬요.',
      }];
    },
  },
  {
    // 근거: SV-03
    id: 23, kind: 'think', title: 'Lambda 여러 AZ',
    pillars: ['reliability'],
    basis: '여러 AZ의 서브넷을 고르면 한 AZ가 멈춰도 함수가 실행돼요. 대신 서브넷마다 IP가 쓰여요.',
    ref: 'https://docs.aws.amazon.com/lambda/latest/dg/security-resilience.html',
    check(ctx) {
      const inVpc = ctx.ofType('lambda').filter(l => ctx.zoneOf(l) === 'private');
      if (!inVpc.length || new Set(inVpc.map(ctx.azOf).filter(Boolean)).size >= 2) return [];
      return [{ nodeIds: inVpc.map(n => n.id),
        reason: 'VPC의 Lambda가 한 AZ만 쓰는데, 다른 AZ도 고를까요?',
        action: '다른 AZ의 프라이빗 서브넷에도 Lambda를 둬요.' }];
    },
  },
  {
    // 근거: SV-07
    id: 24, kind: 'think', title: 'RDS Proxy',
    pillars: ['reliability', 'performance'],
    basis: 'RDS Proxy가 연결을 모아 써서 요청이 몰려도 DB 연결이 바닥나지 않아요. 대신 Proxy 요금이 들어요.',
    ref: 'https://docs.aws.amazon.com/lambda/latest/dg/services-rds.html',
    check(ctx) {
      const direct = ctx.ofType('lambda').filter(l => ctx.neighborsOf(l, 'rds').length);
      if (!direct.length) return [];
      return [{ nodeIds: [...direct, ...direct.flatMap(l => ctx.neighborsOf(l, 'rds'))].map(n => n.id),
        reason: '요청이 몰릴 때를 대비해 Lambda와 RDS 사이에 RDS Proxy를 둘까요?',
        action: 'Lambda — RDS Proxy — RDS로 이어요.' }];
    },
  },
  {
    // 근거: MG-02
    id: 22, kind: 'think', title: 'MGN 스테이징 전용 서브넷',
    pillars: ['security', 'operations'],
    basis: '전용 서브넷을 두면 운영 서버와 복제 트래픽을 나눠 관리해요. 기존 서브넷을 써도 동작은 해요.',
    ref: 'https://docs.aws.amazon.com/mgn/latest/ug/Network-Requirements.html',
    check(ctx) {
      return ctx.ofType('mgn').flatMap(m => {
        const sub = ctx.findContainer(m.parentContainer);
        const shared = sub ? ctx.ofType(...APP_TYPES).filter(a => a.parentContainer === sub.id) : [];
        if (!shared.length) return [];
        return [{ nodeIds: [m.id, ...shared.map(a => a.id)],
          reason: 'MGN 복제 서버가 앱 서버와 같은 서브넷에 있는데, 스테이징 서브넷을 나눌까요?',
          action: '앱 서버가 없는 서브넷으로 MGN 복제 서버를 옮겨요.' }];
      });
    },
  },
  {
    // 근거: RL-01 — 웹 서버를 퍼블릭에 두는 AWS 예시도 있어 판정이 아닌 생각해 볼 점 (사용자 결정 2026-11-18)
    id: 25, kind: 'think', title: '웹 서버 위치',
    pillars: ['security'],
    basis: 'Load Balancer 뒤 서버는 공개 IP 없이도 요청을 받아, 프라이빗에 두면 공격받을 곳이 줄어요. 대신 나가는 길(NAT 등)이 따로 필요해요.',
    ref: 'https://docs.aws.amazon.com/prescriptive-guidance/latest/security-reference-architecture/application.html',
    check(ctx) {
      const webs = ctx.ofType(...ROLE_TYPES).filter(n => ctx.roleOf(n) === 'web' && ctx.zoneOf(n) === 'public');
      if (!webs.length) return [];
      return [{ nodeIds: webs.map(n => n.id),
        reason: '웹 서버를 프라이빗 서브넷으로 옮길까요?',
        action: '웹 서버를 프라이빗 서브넷으로 옮겨요. 요청은 그대로 Load Balancer가 넘겨줘요.' }];
    },
  },
  {
    // 근거: RL-02 — 앱 서버가 2대 이상일 때만 (1대면 나눠 줄 곳이 없음, 사용자 결정 2026-11-18)
    id: 26, kind: 'think', title: '내부 Load Balancer',
    pillars: ['reliability', 'operations'],
    basis: '웹 서버는 주소 하나로 보내고, 내부 LB가 정상인 앱 서버에 나눠줘요. 대신 LB 요금과 거치는 단계가 하나 늘어요.',
    ref: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html',
    check(ctx) {
      const webs = ctx.ofType(...ROLE_TYPES).filter(n => ctx.roleOf(n) === 'web');
      const apps = [...new Set(webs.flatMap(w => ctx.neighborsOf(w, ...APP_TYPES).filter(m => ctx.roleOf(m) !== 'web')))];
      if (apps.length < 2) return [];
      return [{ nodeIds: [...webs, ...apps].map(n => n.id),
        reason: `웹 서버가 앱 서버 ${apps.length}대와 바로 이어져 있는데, 사이에 내부 Load Balancer를 둘까요?`,
        action: '웹 서버 → 내부 Load Balancer → 앱 서버로 이어요.' }];
    },
  },
  {
    // 근거: RL-06 (등급 X라 판정이 아닌 질문, 결정 8)
    id: 27, kind: 'think', title: '서버 역할',
    pillars: ['operations'],
    basis: '요청이 앞단 → 웹 → 앱 → DB로 흐르면 구성을 읽기 쉬워요. 의도한 구성이면 그대로 둬도 돼요.',
    ref: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html',
    check(ctx) {
      const issues = [];
      ctx.ofType(...ROLE_TYPES).filter(n => ctx.roleOf(n) === 'web' &&
        !ctx.linkedNodes(n, ...ROLE_ENTRY_TYPES).filter(m => !ctx.isInternalLb(m)).length).forEach(n => {
        const apps = ctx.neighborsOf(n, ...APP_TYPES).filter(m => ctx.roleOf(m) !== 'web');
        issues.push({ nodeIds: [n.id, ...apps.map(m => m.id)],
          reason: `${ctx.nameOf(n)}가 Load Balancer와 이어지지 않았는데, 웹 서버가 맞나요?`,
          action: '웹 서버를 Load Balancer와 잇거나, 설명 패널에서 역할을 앱 서버로 바꿔요.' });
      });
      ctx.bastions().forEach(b => {
        const fronts = ctx.linkedNodes(b, 'lb', 'cloudfront', 'apigw');
        if (fronts.length) issues.push({ nodeIds: [b.id, ...fronts.map(f => f.id)],
          reason: `점프 서버가 ${[...new Set(fronts.map(ctx.nameOf))].join('·')}에서 사용자 요청을 받는데, 점프 서버가 맞나요?`,
          action: '이 선을 지우거나, 설명 패널에서 역할을 웹·앱 서버로 바꿔요.' });
      });
      return issues;
    },
  },
];

// 사용자에게서 요청이 닿는 박스인지 (사실 계산기 기준)
function userReached(ctx) {
  const f = ctx.facts();
  const users = ctx.ofType(...USER_TYPES);
  return n => users.some(u => f.reach(u.id, n.id));
}

// AZ 하나를 끄면 다른 AZ의 프라이빗 앱 서버가 밖으로 못 나가게 되는 경우 { az, cut } (없으면 null)
function natCut(ctx) {
  const f = ctx.facts();
  const out = ctx.ofType(...APP_TYPES).filter(e => ctx.zoneOf(e) === 'private' && f.internetOut.has(e.id));
  for (const az of [...new Set(ctx.ofType('nat').map(ctx.azOf).filter(Boolean))]) {
    const g = factsWithoutAz(az.id, ctx.s);
    const cut = out.filter(e => ctx.azOf(e) !== az && !g.internetOut.has(e.id));
    if (cut.length) return { az, cut };
  }
  return null;
}
