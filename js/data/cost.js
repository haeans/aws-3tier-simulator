// @ts-check
// js/data/cost.js — 비용이 드는 곳과 요금 방식 (금액은 넣지 않음, 결정 2). 근거: criteria/cost.md

const COST_CALCULATOR = 'https://calculator.aws/';

// 시간·월 요금이 붙는 박스: 요금 방식 한 줄 + 가격 문서
const COST_HOW = {
  ec2: { how: '켜 둔 시간만큼 (서버 크기에 따라)', doc: 'https://aws.amazon.com/ec2/pricing/on-demand/' },                   // 근거: C1
  rds: { how: '켜 둔 시간 + 저장 공간', doc: 'https://aws.amazon.com/rds/mysql/pricing/' },                                    // 근거: C2
  'rds-standby': { how: 'Multi-AZ라 DB 요금이 약 2배', doc: 'https://aws.amazon.com/rds/mysql/pricing/' },
  'rds-replica': { how: '복제본마다 DB 요금이 하나 더', doc: 'https://aws.amazon.com/rds/mysql/pricing/' },
  elasticache: { how: '노드마다 켜 둔 시간', doc: 'https://aws.amazon.com/elasticache/pricing/' },                          // 근거: C3
  nat: { how: 'NAT마다 시간 + 지나간 데이터 양', doc: 'https://aws.amazon.com/vpc/pricing/' },                                // 근거: C4
  lb: { how: '켜 둔 시간 + 처리량(LCU)', doc: 'https://aws.amazon.com/elasticloadbalancing/pricing/' },                       // 근거: C5
  vpce: { how: '인터페이스형은 AZ마다 시간 + 데이터 (S3·DynamoDB 게이트웨이형은 무료)', doc: 'https://aws.amazon.com/privatelink/pricing/' },   // 근거: C6
  clientvpn: { how: '연결한 서브넷마다 시간 + 접속 시간', doc: 'https://aws.amazon.com/vpn/pricing/' },                        // 근거: C7
  fargate: { how: '작업의 vCPU·메모리 × 실행 시간', doc: 'https://aws.amazon.com/fargate/pricing/' },                         // 근거: C8
  eks: { how: '클러스터마다 시간 (서버·Fargate 요금은 따로)', doc: 'https://aws.amazon.com/eks/pricing/' },                    // 근거: C9
  waf: { how: '웹 ACL·규칙마다 월 요금 + 요청 수', doc: 'https://aws.amazon.com/waf/pricing/' },                              // 근거: C10
  route53: { how: '호스팅 영역마다 월 요금 + 질의 수', doc: 'https://aws.amazon.com/route53/pricing/' },                        // 근거: C11
  dms: { how: '복제 인스턴스 시간 (옮기는 동안만)', doc: 'https://aws.amazon.com/dms/pricing/' },                              // 근거: C15
  mgn: { how: '원본 서버마다 복제 시간 (처음 일정 기간은 무료)', doc: 'https://aws.amazon.com/application-migration-service/pricing/' },   // 근거: C16
  rdsproxy: { how: '이어진 DB의 vCPU 수 × 시간', doc: 'https://aws.amazon.com/rds/proxy/pricing/' },                         // 근거: C17
};
// IDC ↔ VPC 연결 (고객 게이트웨이—VGW 선 종류마다)
const COST_LINK = {
  vpn: { name: 'Site-to-Site VPN 연결', how: '연결마다 시간 + 데이터', doc: 'https://aws.amazon.com/vpn/pricing/' },                    // 근거: C13
  dx: { name: 'Direct Connect 포트', how: '포트 시간 + 나가는 데이터 (회선 비용 따로)', doc: 'https://aws.amazon.com/directconnect/pricing/' },   // 근거: C14
};
// 근거: C12 — 쓴 만큼만 / 무료 / 회사 비용
const COST_USAGE = ['apigw', 'lambda', 'cloudfront', 's3', 'dynamodb', 'cloudwatch', 'cloudtrail', 'ecr', 'sessionmanager',
  'codecommit', 'codebuild', 'codepipeline', 'codedeploy'];
const COST_FREE = ['igw', 'ecs'];
const COST_ONPREM = ['onprem-server', 'onprem-db', 'cgw'];
