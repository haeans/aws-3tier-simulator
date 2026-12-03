# 네트워크 사실 계산기 근거 (52번 v2)

- 쓰는 곳: `js/rules/facts.js` (`computeFacts`). 규칙 코드에 `// 근거: NET-xx`.
- 방법: docs.aws.amazon.com 본문을 WebFetch로 열어 문장을 확인. `(F번호)`는 criteria/flow.md에서 2026-11-12에 확인한 것을 그대로 옮김.
- 등급은 모두 A(문서상 동작). 사실 계산기는 판정이 아니라 "닿는가"만 계산한다.

| ID | 사실 | 근거 문장 | URL | 확인 |
|---|---|---|---|---|
| NET-01 | IGW가 VPC와 인터넷을 잇는다 | "...VPC component that allows communication between your VPC and the internet." | https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html | 2026-11-12 (F4) |
| NET-02 | IGW로 가는 경로가 있는 서브넷 = 퍼블릭, 없으면 프라이빗 | "If a subnet is associated with a route table that has a route to an internet gateway, it's known as a public subnet." | https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html | 2026-11-12 (F5) |
| NET-03 | 모든 라우팅 테이블에 VPC 안 local 경로 → VPC 안 서브넷끼리는 닿는다 | "Every route table contains a local route for communication within the VPC." | https://docs.aws.amazon.com/vpc/latest/userguide/subnet-route-tables.html | 2026-11-12 (F6) |
| NET-04 | 경로가 여럿 맞으면 가장 긴 접두사(가장 구체적인 경로)를 쓴다 | "...we direct traffic using the most specific route that matches the traffic. This is known as the longest prefix match." | https://docs.aws.amazon.com/vpc/latest/userguide/route-tables-priority.html | 2026-12-03 |
| NET-05 | NAT: 안에서 밖으로만. 밖에서 안으로 연결을 시작할 수 없다 | "...instances in a private subnet can connect to services outside your VPC but external services can't initiate a connection with those instances." | https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html | 2026-11-12 (F14) |
| NET-06 | 프라이빗 서브넷은 0.0.0.0/0 → NAT. 퍼블릭 NAT는 퍼블릭 서브넷에 두고 IGW로 나간다 | "You create a public NAT gateway in a public subnet..." / "You route traffic from the NAT gateway to the internet gateway for the VPC." | https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html | 2026-11-12 (F16) |
| NET-07 | 보안 그룹은 상태 저장 → 허용한 요청의 응답은 따로 열지 않는다 | "Responses to allowed inbound traffic are allowed to leave the instance, regardless of the outbound rules." | https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html | 2026-11-12 (F9) |
| NET-08 | 기본 네트워크 ACL은 전부 허용 → 계산기는 NACL을 다루지 않는다 | "A default network ACL is configured to allow all traffic to flow in and out of the subnets with which it is associated." | https://docs.aws.amazon.com/vpc/latest/userguide/default-network-acl.html | 2026-12-03 |
| NET-09 | 게이트웨이 엔드포인트(S3·DynamoDB) = 라우팅 테이블 경로 | "The destination is a prefix list for the service owned by AWS and the target is the gateway endpoint." | https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html | 2026-11-12 (F18) |
| NET-10 | 인터페이스 엔드포인트 = 서브넷 안의 네트워크 인터페이스 | "We create an endpoint network interface for the VPC endpoint in your subnet." | https://docs.aws.amazon.com/vpc/latest/privatelink/privatelink-access-aws-services.html | 2026-11-12 (F18) |
| NET-11 | 엔드포인트로 가는 AWS 서비스는 IGW·NAT 없이 닿는다 | "You do not need to use an internet gateway, NAT device, public IP address, ..." | https://docs.aws.amazon.com/vpc/latest/privatelink/what-is-privatelink.html | 2026-11-12 (F17) |
| NET-12 | 인터넷용 LB 노드는 공인 IP, 내부 LB 노드는 사설 IP만 | "The nodes of an internet-facing load balancer have public IP addresses." / "The nodes of an internal load balancer have only private IP addresses." | https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html | 2026-12-03 |

## 계산기 약속 (문서에서 정하지 않는 부분)

- 앱은 라우팅 테이블을 그리지 않는다. 선(서브넷 안 박스 — IGW·NAT·엔드포인트)으로 경로를 짐작한다 (`networkRouteTable`과 같은 방식).
- 보안 그룹은 "선이 있으면 허용"으로 본다 (NET-07이라 응답은 따로 보지 않음).
- 못 찾은 것: "명시적으로 연결하지 않은 서브넷은 주 라우팅 테이블을 쓴다" (how-route-tables-work.html 본문을 읽지 못함). 앱에 주 라우팅 테이블 개념이 없어 쓰지 않는다.
