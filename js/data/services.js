// @ts-check
// js/data/services.js — 서비스·영역 데이터 (카테고리, 서비스 목록, 영역 목록, 설명 문구)

/* =========================================================
   서비스 데이터 정의
   ========================================================= */
const GRID = 20;          // 격자 간격(px)
const NODE_W = 48;        // 서비스 박스 = AWS 아이콘 크기 (선이 아이콘에 닿게, 이름은 박스 아래)
const NODE_H = 48;

// 카테고리: 테두리색(color) / 배경색(bg) / 글자색(fg)
const CATEGORIES = [
  { key: 'user',      label: '사용자',          color: '#5a6b7d', bg: '#f1f4f7', fg: '#2f3b48' },
  { key: 'network',   label: '네트워크',        color: '#8c4fff', bg: '#f4eeff', fg: '#5a2db5' },
  { key: 'compute',   label: '컴퓨팅',          color: '#ed7100', bg: '#fff3e6', fg: '#a34e00' },
  { key: 'container', label: '컨테이너/도커',   color: '#c98a00', bg: '#fff8e1', fg: '#7a5300' },
  { key: 'data',      label: '데이터',          color: '#2e73b8', bg: '#eaf2fb', fg: '#1d4f82' },
  { key: 'cicd',      label: 'CI/CD',           color: '#2e9e47', bg: '#ebf7ee', fg: '#1d6b30' },
  { key: 'ops',       label: '접근/운영',       color: '#d13212', bg: '#fdecea', fg: '#9b2410' },
  { key: 'onprem',    label: 'IDC (온프레미스)', color: '#6b5b4b', bg: '#f5f1ec', fg: '#4a3d30' },   // 48번
  { key: 'migration', label: '마이그레이션',     color: '#0b7a75', bg: '#e6f5f4', fg: '#06504c' },   // 49번
  { key: 'serverless', label: '서버리스',        color: '#b0084d', bg: '#fdecf3', fg: '#7a0535' },   // 50번
];
const CAT_MAP = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));

// 서비스 목록 (여기에 항목을 추가하면 팔레트에 자동 반영)
// allowedZone: 'outside' | 'vpcEdge' | 'endpoint' | 'private' | 'db' | 'idc' | 'lambdaZone' | 'any'
// validated: true = 검증 대상 / false = 배치·연결만 가능
const SERVICES = [
  // 사용자
  { type: 'smartphone',     name: '스마트폰',         category: 'user',      allowedZone: 'outside', validated: true  },
  { type: 'tablet',         name: '태블릿',           category: 'user',      allowedZone: 'outside', validated: true  },
  { type: 'pc',             name: 'PC',               category: 'user',      allowedZone: 'outside', validated: true  },
  { type: 'dbadmin',        name: 'DB 관리자',        category: 'user',      allowedZone: 'outside', validated: true  },
  // 네트워크
  { type: 'route53',        name: 'Route 53',         category: 'network',   allowedZone: 'outside', validated: false },
  { type: 'cloudfront',     name: 'CloudFront',       category: 'network',   allowedZone: 'outside', validated: true  },
  { type: 'igw',            name: 'IGW',              category: 'network',   allowedZone: 'any',     validated: true  },
  { type: 'nat',            name: 'NAT',              category: 'network',   allowedZone: 'any',     validated: true  },
  { type: 'lb',             name: 'Load Balancer',    category: 'network',   allowedZone: 'vpcInner', validated: true  },
  { type: 'vpce',           name: 'VPC Endpoints',    category: 'network',   allowedZone: 'endpoint', validated: false },
  { type: 'clientvpn',      name: 'Client VPN',       category: 'network',   allowedZone: 'vpcEdge', validated: true  },
  { type: 'vgw',            name: 'VGW',              category: 'network',   allowedZone: 'vpcEdge', validated: true  },   // 가상 프라이빗 게이트웨이 (48번)
  // 컴퓨팅
  { type: 'ec2',            name: 'EC2',              category: 'compute',   allowedZone: 'any',     validated: true  },
  // 컨테이너/도커
  { type: 'ecr',            name: 'ECR',              category: 'container', allowedZone: 'outside', validated: false },
  { type: 'ecs',            name: 'ECS',              category: 'container', allowedZone: 'appSubnet', validated: true  },
  { type: 'eks',            name: 'EKS',              category: 'container', allowedZone: 'appSubnet', validated: true  },
  { type: 'fargate',        name: 'Fargate',          category: 'container', allowedZone: 'appSubnet', validated: true  },
  // 데이터
  { type: 's3',             name: 'S3',               category: 'data',      allowedZone: 'outside', validated: false },
  { type: 'dynamodb',       name: 'DynamoDB',         category: 'data',      allowedZone: 'outside', validated: false },
  { type: 'rds',            name: 'RDS',              category: 'data',      allowedZone: 'any',     validated: true  },
  { type: 'rds-replica',    name: 'RDS Read Replica', category: 'data',      allowedZone: 'any',     validated: true  },
  { type: 'rds-standby',    name: 'RDS Standby',      category: 'data',      allowedZone: 'any',     validated: true  },
  { type: 'elasticache',    name: 'ElastiCache',      category: 'data',      allowedZone: 'dataSubnet', validated: false },
  // CI/CD
  { type: 'codecommit',     name: 'CodeCommit',       category: 'cicd',      allowedZone: 'outside', validated: false },
  { type: 'codebuild',      name: 'CodeBuild',        category: 'cicd',      allowedZone: 'outside', validated: false },
  { type: 'codepipeline',   name: 'CodePipeline',     category: 'cicd',      allowedZone: 'outside', validated: false },
  { type: 'codedeploy',     name: 'CodeDeploy',       category: 'cicd',      allowedZone: 'outside', validated: false },
  // 접근/운영
  { type: 'waf',            name: 'WAF',              category: 'ops',       allowedZone: 'outside', validated: false },
  { type: 'sessionmanager', name: 'Session Manager',  category: 'ops',       allowedZone: 'outside', validated: false },
  { type: 'cloudtrail',     name: 'CloudTrail',       category: 'ops',       allowedZone: 'outside', validated: false },
  { type: 'iam',            name: 'IAM',              category: 'ops',       allowedZone: 'outside', validated: false },
  { type: 'cloudwatch',     name: 'CloudWatch',       category: 'ops',       allowedZone: 'outside', validated: false },
  { type: 'cloudformation', name: 'CloudFormation',   category: 'ops',       allowedZone: 'outside', validated: false },
  // IDC (온프레미스, 48번): IDC 영역 안에만. AWS가 아닌 회사 데이터센터의 장비
  { type: 'onprem-server',  name: '온프레미스 서버',  category: 'onprem',    allowedZone: 'idc',     validated: true  },
  { type: 'onprem-db',      name: '온프레미스 DB',    category: 'onprem',    allowedZone: 'idc',     validated: true  },
  { type: 'cgw',            name: '고객 게이트웨이',  category: 'onprem',    allowedZone: 'idc',     validated: true  },
  // 마이그레이션 (49번): 근거 criteria/migration.md. MGN 복제 서버는 스테이징 서브넷(MG-02), DMS 복제 인스턴스는 VPC 안 서브넷(DM-01)
  { type: 'mgn',            name: 'MGN 복제 서버',    category: 'migration', allowedZone: 'appSubnet', validated: true },
  { type: 'dms',            name: 'DMS 복제 인스턴스', category: 'migration', allowedZone: 'dataSubnet', validated: true },
  // 서버리스 (50번): 근거 criteria/serverless.md. API Gateway는 VPC 밖(SV-04), Lambda는 VPC 밖 또는 프라이빗 서브넷(SV-01·02), RDS Proxy는 DB와 같은 VPC(SV-07)
  { type: 'apigw',          name: 'API Gateway',      category: 'serverless', allowedZone: 'outside', validated: true },
  { type: 'lambda',         name: 'Lambda',           category: 'serverless', allowedZone: 'lambdaZone', validated: true },
  { type: 'rdsproxy',       name: 'RDS Proxy',        category: 'serverless', allowedZone: 'dataSubnet', validated: true },
];
// 서비스별 색상은 카테고리 색을 그대로 사용
SERVICES.forEach(s => { s.color = CAT_MAP[s.category].color; });

// 역할별 박스 종류 (판정·제안·시뮬레이션이 "종류" 대신 "역할"로 박스를 찾을 때 쓴다)
// APP_TYPES: 앱 서버 역할 (요청을 받아 처리하는 곳). EC2와 컨테이너(ECS·EKS·Fargate)
//   근거: CTR-05 — ECS 서비스(Fargate 포함)도 Load Balancer의 대상이 된다. 36번에서 컨테이너를 앱 서버로 인정
//   EC2만의 기능은 역할이 아니라 'ec2'로 직접 찾는다: Auto Scaling 그룹, Session Manager, Bastion,
//   서버 위치(판정 11 — 컨테이너는 판정 17이 따로 본다)
const USER_TYPES = ['smartphone', 'tablet', 'pc'];
const APP_TYPES  = ['ec2', 'ecs', 'eks', 'fargate'];
const RDS_TYPES  = ['rds', 'rds-replica', 'rds-standby'];
// 51번: EC2의 역할 (웹 서버·앱 서버·점프 서버). 박스 n.role에 저장, 없으면 자리·연결로 짐작 (serverRoleOf, js/rules/context.js)
//   근거: criteria/roles.md RL-01(계층 나누기)·RL-04(점프 서버는 퍼블릭 서브넷)
//   app: 기본. 요청을 받아 DB까지 처리 (웹·앱을 한 서버가 함께 맡는 지금까지의 EC2)
//   web: 요청을 받아 뒤의 앱 서버로 넘김 / bastion: 관리자가 SSH로 프라이빗 서버에 들어갈 때 거치는 서버 (사용자 요청은 받지 않음)
const SERVER_ROLES = {
  app:     { name: '앱 서버',   tag: '앱',   desc: '요청을 받아 처리하고 DB를 써요. 웹 서버가 따로 없으면 웹 화면도 함께 만들어요.' },
  web:     { name: '웹 서버',   tag: '웹',   desc: 'Load Balancer에서 요청을 받아 화면을 만들고, 일 처리는 뒤의 앱 서버에 맡겨요.' },
  bastion: { name: '점프 서버', tag: '점프', desc: '관리자가 프라이빗 서브넷의 서버에 SSH로 들어갈 때 거치는 서버(Bastion)예요. 사용자 요청은 받지 않아요.' },
};
const ROLE_TYPES = ['ec2'];                        // 역할을 고를 수 있는 박스 종류
// 51-2: Load Balancer 종류 (근거 criteria/roles.md RL-02·03). 인터넷용 = 인터넷에서 요청을 받음, 내부용 = 사설 IP만 (VPC 안에서만 닿음)
const LB_SCHEMES = {
  internet: { name: '인터넷용', tag: '인터넷', desc: '인터넷에서 오는 요청을 받아 뒤의 서버에 나눠줘요. IGW와 이어 두어요.' },
  internal: { name: '내부용',   tag: '내부',   desc: '사설 IP만 가져서 VPC 안에서만 닿아요. 웹 서버가 보낸 요청을 앱 서버에 나눠줘요.' },
};
const LB_INTERNET_TYPES = ['igw', 'cloudfront', ...USER_TYPES];   // 인터넷 쪽 (내부 LB와 바로 이으면 판정 27 오류)
const ROLE_ENTRY_TYPES = ['lb', 'cloudfront', 'igw', 'apigw', ...USER_TYPES];   // 요청이 들어오는 앞단 (웹 서버 짐작·거꾸로 가는 요청 판정)

// IDC(온프레미스) 박스 (48번). 고객 게이트웨이는 IDC와 AWS를 잇는 출입구라 따로 본다
const ONPREM_TYPES = ['onprem-server', 'onprem-db'];

// 서비스 설명 (툴팁에 표시)
const SERVICE_DESC = {
  smartphone:     '서비스를 이용하는 사용자예요. 인터넷을 통해 들어와요.',
  tablet:         '서비스를 이용하는 사용자예요. 인터넷을 통해 들어와요.',
  pc:             '서비스를 이용하는 사용자예요. 인터넷을 통해 들어와요.',
  dbadmin:        'DB를 관리하는 사람이에요. DB를 인터넷에 공개하지 않고, Client VPN 같은 비공개 연결로 접속해요.',
  route53:        '도메인 이름(example.com)을 서버 주소로 바꿔 사용자를 웹 서비스로 안내하는 DNS 서비스예요. 상태 확인으로 정상인 곳으로만 보낼 수 있어요.',
  cloudfront:     '콘텐츠를 사용자와 가까운 엣지 로케이션에서 전달하는 CDN이에요. 캐시에 없으면 원본(S3, 웹 서버 등)에서 가져와요.',
  igw:            'VPC와 인터넷 사이의 통신을 가능하게 하는 출입문이에요. IGW로 가는 경로가 있는 서브넷이 퍼블릭 서브넷이에요.',
  nat:            '프라이빗 서브넷의 서버가 VPC 밖으로 연결할 수 있게 해줘요. 밖에서 먼저 연결을 시작할 수는 없어요.',
  lb:             '들어온 요청을 여러 AZ의 대상(EC2 등)에 나눠줘요. 상태 확인을 해서 정상인 대상에만 보내요. 하나를 만들어 여러 AZ에 걸쳐 쓰므로, 서브넷 밖(두 AZ의 퍼블릭 서브넷 사이)에 놓아요.',
  vpce:           'IGW나 NAT 없이 VPC에서 AWS 서비스에 비공개로 접속하게 해줘요. S3·DynamoDB는 게이트웨이 엔드포인트(VPC 경계), 그 밖의 서비스는 인터페이스 엔드포인트(프라이빗 서브넷 안)를 써요.',
  clientvpn:      '관리형 VPN 서비스예요. 관리자 PC에서 암호화된 연결로 VPC 안의 리소스에 접속하게 해줘요.',
  ec2:            'AWS 클라우드의 가상 서버예요. 필요한 만큼 늘리고 줄일 수 있고, 3-Tier에서 앱(로직) 계층을 맡아요.',
  ecr:            '컨테이너 이미지(Docker 등)를 보관하고 관리하는 AWS 관리형 저장소(레지스트리)예요.',
  ecs:            '컨테이너 앱을 배포하고 실행·확장하는 AWS 완전관리형 서비스예요.',
  eks:            'Kubernetes로 컨테이너를 실행하는 관리형 서비스예요. Kubernetes의 컨트롤 플레인은 AWS가 관리해요.',
  fargate:        '서버(EC2)를 직접 준비하거나 관리하지 않고 컨테이너를 실행하는 서버리스 방식이에요. ECS·EKS에서 써요.',
  s3:             '파일을 객체로 버킷에 저장하는 저장소예요. 원하는 만큼 저장할 수 있고, 기본은 비공개예요.',
  dynamodb:       '서버 관리가 필요 없는 완전관리형 NoSQL 데이터베이스예요. 키-값과 문서 형태로 데이터를 빠르게 읽고 써요.',
  rds:            '관계형 데이터베이스(MySQL, PostgreSQL 등)를 쉽게 운영하게 해주는 관리형 서비스예요. 백업·패치를 AWS가 맡아요.',
  'rds-replica':  'RDS의 읽기 전용 복사본이에요. 원본의 변경을 비동기식으로 받아, 조회가 많을 때 부담을 나눠 가져요.',
  'rds-standby':  'Multi-AZ에서 다른 AZ에 두는 RDS 예비본이에요. 동기식으로 복제되고, 장애가 나면 예비본으로 넘어가요. 읽기 요청은 받지 않아요.',
  elasticache:    '자주 쓰는 데이터를 메모리에 두고 빠르게 꺼내 쓰는 캐시예요. Valkey, Memcached, Redis OSS를 지원해요.',
  codecommit:     '비공개 Git 저장소를 제공하는 관리형 소스 코드 저장소예요.',
  codebuild:      '소스 코드를 컴파일하고 테스트를 실행해서, 배포할 결과물을 만들어 줘요. 빌드 서버를 직접 관리하지 않아도 돼요.',
  codepipeline:   '소프트웨어를 내보내는 단계(소스→빌드→배포)를 정해 두고 자동으로 이어 실행해줘요.',
  codedeploy:     '앱을 EC2, 온프레미스 서버, Lambda, ECS에 자동으로 배포해요.',
  waf:            '웹 방화벽이에요. CloudFront나 Load Balancer(ALB)로 들어오는 HTTP(S) 요청을 규칙에 따라 검사해서, 위험한 요청은 막아요.',
  sessionmanager: '인바운드 포트를 열거나 Bastion 서버·SSH 키를 관리하지 않고, 브라우저나 CLI로 서버에 접속하게 해줘요.',
  cloudtrail:     '사용자·역할·AWS 서비스가 한 작업을 이벤트로 기록해요. 누가 언제 무엇을 했는지 확인할 수 있어요.',
  iam:            '누가 로그인할 수 있고(인증) 어떤 AWS 리소스를 쓸 수 있는지(권한) 관리해요.',
  cloudwatch:     'AWS 리소스와 앱의 지표·로그를 모아 지켜보고, 기준을 넘으면 경보로 알려줘요.',
  cloudformation: '템플릿에 필요한 AWS 리소스를 적으면, 그대로 만들고 설정해줘요. 스택 단위로 한 번에 관리해요.',
  vgw:            '가상 프라이빗 게이트웨이예요. VPC에 붙여서 Site-to-Site VPN이나 Direct Connect로 회사 데이터센터(IDC)와 사설망으로 이어요. VPC 하나에 하나만 붙어요.',
  'onprem-server': '회사 데이터센터(IDC)에서 직접 운영하는 서버예요. AWS로 옮기기 전의 앱 서버를 나타내요.',
  'onprem-db':     '회사 데이터센터(IDC)에서 직접 운영하는 데이터베이스예요. AWS로 옮기기 전의 DB를 나타내요.',
  cgw:            '회사 데이터센터(IDC)의 라우터(고객 게이트웨이 장치)예요. AWS의 VGW와 VPN이나 Direct Connect로 이어져요.',
  mgn:            'AWS Application Migration Service(MGN)의 복제 서버예요. 원본 서버에 설치한 에이전트가 디스크를 계속 복제해 오고, 전환(cutover) 때 그대로 EC2로 띄워요. 서버를 그대로 옮기는(rehost) 방법이에요.',
  apigw:          'API를 만들고 공개하는 관리형 입구예요. 받은 요청으로 Lambda 함수를 호출해요(프록시 통합). 서버를 두지 않고 트래픽에 맞춰 알아서 늘어나요.',
  lambda:         '서버 없이 코드를 실행하는 서비스예요. 요청이 올 때만 실행되고 자동으로 늘어나요. 기본은 VPC 밖에서 돌고, RDS 같은 내 VPC의 리소스를 쓰려면 프라이빗 서브넷에 연결해요.',
  rdsproxy:       'RDS 앞에 두는 연결 관리자예요. Lambda처럼 짧은 연결을 자주 여닫는 앱의 DB 연결을 모아 써서, DB 연결이 바닥나지 않게 해요.',
  dms:            'AWS Database Migration Service(DMS)의 복제 인스턴스예요. 원본 DB에서 데이터를 읽어 대상 DB(RDS)에 넣고, 옮기는 동안 생긴 변경(CDC)도 이어서 반영해요.',
};
SERVICES.forEach(s => { s.desc = SERVICE_DESC[s.type] || ''; });

// 검증 규칙상 권장 위치 (놓는 곳 안내에 함께 표시)
const RECOMMENDED_ZONE = {
  vgw: 'VPC 경계선', cgw: 'IDC 영역 안 (VPC 쪽 가장자리)', mgn: '스테이징용 전용 서브넷', dms: 'DB 서브넷 (대상 RDS와 같은 VPC)',
  apigw: 'VPC 밖', lambda: 'VPC 밖 (RDS를 쓰면 여러 AZ의 프라이빗 서브넷)', rdsproxy: 'DB 서브넷 (RDS와 같은 VPC)',
  igw: 'VPC 경계선', nat: '퍼블릭 서브넷', lb: '두 AZ의 퍼블릭 서브넷 사이', ec2: '프라이빗 서브넷', ecs: '프라이빗 서브넷', eks: '프라이빗 서브넷', fargate: '프라이빗 서브넷',
  rds: 'DB 서브넷', 'rds-replica': 'DB 서브넷', 'rds-standby': 'DB 서브넷', elasticache: 'DB 서브넷',
};
// allowedZone을 쉬운 말로
const ZONE_TEXT = {
  outside: 'VPC 밖',
  vpcEdge: 'VPC 안팎 모두 가능 (서브넷 안은 불가)',
  vpcInner: 'VPC 안, 서브넷 밖 (여러 AZ에 걸쳐 쓰는 서비스)',
  endpoint: 'VPC 경계·VPC 안, 또는 서브넷 안 (인터페이스 엔드포인트는 보통 프라이빗 서브넷)',
  private: '프라이빗 서브넷만',
  appSubnet: '프라이빗 서브넷 (퍼블릭 서브넷은 경고)',
  db:      'DB 서브넷만',
  dataSubnet: 'DB 서브넷 또는 프라이빗 서브넷',
  idc:     'IDC(온프레미스) 영역 안',
  lambdaZone: 'VPC 밖(기본) 또는 프라이빗 서브넷(VPC 연결)',
  any:     '위치 제한 없음 (IDC 영역 안은 불가)',
};
const SVC_MAP = Object.fromEntries(SERVICES.map(s => [s.type, s]));

// 연결선 종류 (25번): 실제로 무엇이 오가고 누가 연결을 시작하는지로 나눈다
//   request     요청 (실선)            사용자가 시작한 요청과 그 처리 중 호출. 응답은 같은 길로 되돌아감
//   egress      서버가 시작한 통신 (청록 실선, 한 방향)  서버가 먼저 밖으로 여는 연결. 밖에서는 이 길로 들어올 수 없음
//   replication 복제·전달 (보라 점선, 한 방향)          AWS가 뒤에서 데이터를 옮김 (복제·로그·배포)
//   relation    설정 관계 (회색 점점선, 화살표 없음)    데이터가 오가지 않음 (부착·권한·생성·주소 등록·실행 방식)
const EDGE_KINDS = {
  request:     { name: '요청',               desc: '사용자가 시작한 요청과 그 처리 중 호출이에요. 응답은 같은 길로 되돌아가요.' },
  egress:      { name: '서버가 시작한 통신', desc: '서버가 먼저 밖으로 여는 연결이에요. 밖에서는 이 길로 들어올 수 없어요.' },
  replication: { name: '복제·전달',          desc: 'AWS가 뒤에서 데이터를 옮겨요 (복제·로그·배포). 사용자 요청과는 상관없어요.' },
  relation:    { name: '설정 관계',          desc: '데이터가 오가지 않는 연결이에요. 붙이거나 권한·생성·주소 등록을 맡아요.' },
  // 48번: IDC(고객 게이트웨이) — VGW 사이의 사설 연결. 근거 criteria/hybrid.md HY-01·03·06·08
  vpn:         { name: 'Site-to-Site VPN',   hybrid: true, desc: '인터넷을 거치는 암호화(IPsec) 연결이에요. 터널 2개가 서로 다른 AZ에서 끝나요. 빨리 만들 수 있고 싸지만, 인터넷 상태에 따라 느려질 수 있어요.' },
  // 51번: 점프 서버를 거치는 관리 접속 (RL-04). 점프 서버가 있을 때만 범례에 보인다
  admin:       { name: '관리 접속',          bastion: true, desc: '관리자가 점프 서버를 거쳐 서버에 SSH(22번)로 들어가는 길이에요. 사용자 요청은 이 길로 다니지 않아요.' },
  dx:          { name: 'Direct Connect',     hybrid: true, desc: '인터넷을 거치지 않는 전용선 연결이에요. 대역폭이 크고 일정하지만, 기본으로 암호화되지 않고 회선을 놓는 데 시간이 걸려요.' },
};
const EDGE_SERVERS = ['ec2', 'ecs', 'eks', 'fargate'];   // 서버(앱이 도는 곳)
// 위에서부터 처음 맞는 규칙을 쓴다. [앞 종류들, 뒤 종류들, 연결선 종류] — 화살표는 앞 → 뒤 (null = 아무 종류)
// 표에 없는 짝은 요청(request). 잘못 이은 선(IGW—EC2 등)도 요청이 지나가므로 요청으로 두고 판정이 알린다
const EDGE_RULES = [
  // 49번: 옮기기 (원본 → 복제 → 대상). 근거 MG-01·05, DM-02
  [['onprem-server'], ['mgn'], 'replication'],
  [['mgn'], ['ec2'], 'replication'],
  [['onprem-db'], ['dms'], 'replication'],
  [['dms'], ['rds'], 'replication'],
  [['cgw'], ['vgw'], 'vpn'],                                     // IDC ↔ VPC 사설 연결 (기본 VPN, 선을 골라 Direct Connect로, 48번)
  [['waf'], null, 'relation'],                                   // CloudFront·LB에 붙는 검사 규칙
  [['iam'], null, 'relation'],                                   // 권한
  [['cloudformation'], null, 'relation'],                        // 리소스 생성
  [['route53'], ['cloudfront', 'lb', 'ec2', 's3', 'apigw'], 'relation'],  // 주소 등록 (사용자—Route 53 주소 묻기는 요청)
  [['ecs', 'eks'], ['fargate'], 'relation'],                     // 실행 방식
  [['rds'], ['rds-standby', 'rds-replica'], 'replication'],      // DB 복제 (Standby 동기, Replica 비동기)
  [['elasticache'], ['elasticache'], 'replication'],             // 캐시 복제
  [['cloudtrail'], ['cloudwatch', 's3'], 'replication'],         // 기록 전달
  // 서버가 VPC Endpoints를 거쳐 AWS 서비스로 나가는 길 (28번). "→ CloudWatch는 복제·전달" 줄보다 먼저 와야 한다
  [['vpce'], ['s3', 'dynamodb', 'cloudwatch', 'sessionmanager', 'ecr'], 'egress'],
  [null, ['cloudwatch'], 'replication'],                         // 지표·로그 보내기
  [['codecommit'], ['codepipeline', 'codebuild'], 'replication'],   // 배포 단계 (소스 → 빌드 → 배포)
  [['codepipeline'], ['codebuild', 'codedeploy'], 'replication'],
  [['codebuild'], ['codedeploy', 'ecr', 's3'], 'replication'],
  [['codedeploy'], EDGE_SERVERS, 'replication'],
  [EDGE_SERVERS, ['nat', 'vpce', 'sessionmanager', 'ecr'], 'egress'],   // 서버가 밖으로 (Session Manager·ECR은 서버 쪽 에이전트가 연결을 염)
  [['nat'], ['igw'], 'egress'],
];
// 실제로 두 가지가 다 가능한 짝 (26번): 선을 골라 설명 패널에서 종류를 바꿀 수 있다. 첫 번째가 자동(기본) 종류
// 서버가 시작한 통신일 때 화살표는 서버 → 상대
const EDGE_CHOICES = [
  { servers: EDGE_SERVERS, others: ['s3', 'dynamodb'], kinds: {
    request: '사용자 요청을 처리하면서 읽고 써요. (예: 상품 이미지·주문 정보 읽기)',
    egress:  '사용자 요청과 상관없이 서버가 스스로 보내요. (예: 백업·배치 작업으로 올리기)',
  } },
  { servers: ['cgw'], others: ['vgw'], kinds: {   // 48번: 화살표 없음 (양쪽 모두 연결을 시작할 수 있는 사설망)
    vpn: '인터넷을 거쳐 암호화된 터널(2개)로 이어요. 빨리 만들 수 있고 싸요.',
    dx:  '전용선으로 이어요. 대역폭이 크고 속도가 일정해요. 기본으로 암호화되지 않아요.',
  } },
  { servers: EDGE_SERVERS, others: ['cloudwatch'], kinds: {
    replication: '기본 지표(CPU 사용률 등)는 AWS가 알아서 모아 보내요.',
    egress:      '서버 안의 CloudWatch 에이전트가 로그·추가 지표를 보내요. (프라이빗 서브넷이면 NAT나 VPC Endpoints가 필요해요)',
  } },
];
// 화살표 없는 종류: 요청(흐름이 방향을 정함)·설정 관계·사설 연결(VPN·Direct Connect, 양쪽에서 시작)
const EDGE_NO_DIR = ['request', 'relation', 'vpn', 'dx'];
// 두 박스 종류로 바꿀 수 있는 종류 목록. 없으면 null. serverIsA: A 쪽이 서버인지 (화살표 방향용)
function edgeChoices(typeA, typeB) {
  for (const c of EDGE_CHOICES) {
    if (c.servers.includes(typeA) && c.others.includes(typeB)) return { kinds: c.kinds, serverIsA: true };
    if (c.servers.includes(typeB) && c.others.includes(typeA)) return { kinds: c.kinds, serverIsA: false };
  }
  return null;
}
// 두 박스 종류로 연결선 종류와 방향을 정한다. dir: 1 = A→B, -1 = B→A, 0 = 방향 없음(요청은 흐름으로 정함, 설정 관계는 화살표 없음)
// chosen: 사용자가 고른 종류 (바꿀 수 있는 짝이고 그 종류가 목록에 있을 때만 쓴다. 아니면 자동 종류)
function edgeInfo(typeA, typeB, chosen = null) {
  const choice = chosen ? edgeChoices(typeA, typeB) : null;
  if (choice && choice.kinds[chosen]) {
    const one = EDGE_NO_DIR.includes(chosen) ? 0 : 1;
    return { kind: chosen, dir: choice.serverIsA ? one : -one };
  }
  const hit = (list, t) => !list || list.includes(t);
  for (const [from, to, kind] of EDGE_RULES) {
    const one = EDGE_NO_DIR.includes(/** @type {string} */ (kind)) ? 0 : 1;
    if (hit(from, typeA) && hit(to, typeB)) return { kind, dir: one };
    if (hit(from, typeB) && hit(to, typeA)) return { kind, dir: -one };
  }
  return { kind: 'request', dir: 0 };
}
const edgeKind = (typeA, typeB) => edgeInfo(typeA, typeB).kind;

// 영역 목록: 기본 크기(w,h) / 최소 크기(minW,minH) / 중첩 깊이(rank: 0=VPC, 1=AZ, 2=서브넷, 3=그룹)
// overlay: 덧씌우는 영역. AZ 경계를 가로질러 놓을 수 있고, 다른 항목의 소속(parentContainer)에는 끼지 않는다.
const AREAS = [
  { type: 'vpc',     name: 'VPC',             w: 560, h: 400, minW: 200, minH: 140, rank: 0 },
  { type: 'az',      name: 'AZ (가용 영역)',  w: 260, h: 340, minW: 160, minH: 120, rank: 1 },
  { type: 'public',  name: '퍼블릭 서브넷',   w: 220, h: 120, minW: 120, minH: 80,  rank: 2 },
  { type: 'private', name: '프라이빗 서브넷', w: 220, h: 120, minW: 120, minH: 80,  rank: 2 },
  { type: 'db',      name: 'DB 서브넷',       w: 220, h: 120, minW: 120, minH: 80,  rank: 2 },
  { type: 'asg',     name: 'Auto Scaling 그룹', w: 480, h: 160, minW: 160, minH: 100, rank: 3, overlay: true },
  { type: 'idc',     name: 'IDC (온프레미스)', w: 400, h: 300, minW: 200, minH: 140, rank: 0 },   // 48번: VPC와 같은 단계(서로 겹칠 수 없음)
];
const AREA_MAP = Object.fromEntries(AREAS.map(a => [a.type, a]));

// 영역 설명과 놓는 곳 (툴팁에 표시)
const AREA_DESC = {
  vpc:     { desc: 'AWS 안에 직접 만드는, 논리적으로 격리된 가상 네트워크예요.', zone: '다른 영역 바깥' },
  az:      { desc: '리전 안에서 서로 떨어진 독립된 위치(가용 영역)예요. 여러 AZ에 나눠 두면 한 AZ에 장애가 나도 버틸 수 있어요. 서브넷은 한 AZ 안에만 만들어요.', zone: 'VPC 안' },
  public:  { desc: 'IGW로 가는 경로가 있는 서브넷이에요. 인터넷과 통신할 수 있어서 NAT를 두고, Load Balancer가 AZ마다 이 서브넷을 써요.', zone: 'AZ 안' },
  private: { desc: 'IGW로 가는 경로가 없는 서브넷이에요. 인터넷에서 직접 들어올 수 없어서 앱 서버(EC2)를 둬요.', zone: 'AZ 안' },
  db:      { desc: '데이터베이스를 두는 프라이빗 서브넷이에요. 앱 서버와 다른 서브넷으로 나눠 보호해요. RDS는 두 AZ 이상의 서브넷이 필요해요.', zone: 'AZ 안' },
  asg:     { desc: 'EC2를 한 그룹으로 묶어 정한 수를 유지하고, 사용량에 따라 자동으로 늘리고 줄여요. 문제가 생긴 EC2는 새 EC2로 바꿔요. 두 AZ의 프라이빗 서브넷에 걸쳐 놓고 그 안에 EC2를 두세요.',
             zone: 'VPC 안 (AZ 경계를 넘어 걸쳐 놓을 수 있어요)' },
  idc:     { desc: '회사가 직접 운영하는 데이터센터(온프레미스)예요. AWS로 옮기기 전의 서버·DB와, AWS와 잇는 고객 게이트웨이를 둬요.', zone: '다른 영역 바깥 (VPC와 겹치지 않게)' },
};
const SUBNET_TYPES = ['public', 'private', 'db'];

