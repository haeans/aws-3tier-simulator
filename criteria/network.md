# 네트워크 사실 계산기 근거 (52번 v2)

- 쓰는 곳: `js/rules/facts.js` (`computeFacts`). 규칙 코드에 `// 근거: NET-xx`.
- 방법: docs.aws.amazon.com 본문을 WebFetch로 열어 문장을 확인. "(F번호)"는 criteria/flow.md에서 2026-11-12에 확인한 것을 옮김.
- 사실 계산기는 판정이 아니라 "닿는가"만 계산한다. 등급은 모두 A(문서상 동작).

### NET-01 · 등급 A (IGW가 VPC와 인터넷을 잇는다)
- 근거 문장: "...VPC component that allows communication between your VPC and the internet."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html (2026-11-12, F4)
- 상태: 반영 (facts.js)

### NET-02 · 등급 A (IGW 경로가 있는 서브넷 = 퍼블릭, 없으면 프라이빗)
- 근거 문장: "If a subnet is associated with a route table that has a route to an internet gateway, it's known as a public subnet."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/VPC_Internet_Gateway.html (2026-11-12, F5)
- 상태: 반영 (facts.js)

### NET-03 · 등급 A (local 경로 → VPC 안 서브넷끼리는 닿는다)
- 근거 문장: "Every route table contains a local route for communication within the VPC."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/subnet-route-tables.html (2026-11-12, F6)
- 상태: 계산기 약속 (VPC 안끼리는 막지 않음)

### NET-04 · 등급 A (가장 긴 접두사 우선)
- 근거 문장: "...we direct traffic using the most specific route that matches the traffic. This is known as the longest prefix match."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/route-tables-priority.html (2026-12-03)
- 상태: 계산기 약속 (엔드포인트 경로가 NAT 경로보다 먼저)

### NET-05 · 등급 A (NAT는 안에서 밖으로만)
- 근거 문장: "...instances in a private subnet can connect to services outside your VPC but external services can't initiate a connection with those instances."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html (2026-11-12, F14)
- 상태: 반영 (facts.js)

### NET-06 · 등급 A (프라이빗 → NAT, 퍼블릭 NAT는 퍼블릭 서브넷에서 IGW로)
- 근거 문장: "You create a public NAT gateway in a public subnet..." / "You route traffic from the NAT gateway to the internet gateway for the VPC."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html (2026-11-12, F16)
- 상태: 반영 (facts.js)

### NET-07 · 등급 A (보안 그룹은 상태 저장)
- 근거 문장: "Responses to allowed inbound traffic are allowed to leave the instance, regardless of the outbound rules."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html (2026-11-12, F9)
- 상태: 계산기 약속 (선이 있으면 허용, 응답은 따로 보지 않음)

### NET-08 · 등급 A (기본 네트워크 ACL은 전부 허용)
- 근거 문장: "A default network ACL is configured to allow all traffic to flow in and out of the subnets with which it is associated."
- URL: https://docs.aws.amazon.com/vpc/latest/userguide/default-network-acl.html (2026-12-03)
- 상태: 계산기 약속 (NACL은 다루지 않음)

### NET-09 · 등급 A (게이트웨이 엔드포인트 = 라우팅 경로)
- 근거 문장: "The destination is a prefix list for the service owned by AWS and the target is the gateway endpoint."
- URL: https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html (2026-11-12, F18)
- 상태: 반영 (facts.js)

### NET-10 · 등급 A (인터페이스 엔드포인트 = 서브넷 안의 네트워크 인터페이스)
- 근거 문장: "We create an endpoint network interface for the VPC endpoint in your subnet."
- URL: https://docs.aws.amazon.com/vpc/latest/privatelink/privatelink-access-aws-services.html (2026-11-12, F18)
- 상태: 반영 (facts.js)

### NET-11 · 등급 A (엔드포인트로는 IGW·NAT 없이 닿는다)
- 근거 문장: "You do not need to use an internet gateway, NAT device, public IP address, ..."
- URL: https://docs.aws.amazon.com/vpc/latest/privatelink/what-is-privatelink.html (2026-11-12, F17)
- 상태: 반영 (facts.js)

### NET-12 · 등급 A (인터넷용 LB 노드는 공인 IP, 내부 LB 노드는 사설 IP만)
- 근거 문장: "The nodes of an internet-facing load balancer have public IP addresses." / "The nodes of an internal load balancer have only private IP addresses."
- URL: https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html (2026-12-03)
- 상태: 반영 (facts.js)

## 계산기 약속 (문서가 정하지 않는 부분)

- 앱은 라우팅 테이블을 그리지 않는다. 선으로 경로를 짐작한다 (`networkRouteTable`과 같은 방식).
- 프라이빗 서브넷은 다른 AZ의 NAT로도 나갈 수 있다고 본다. 그 AZ가 꺼지면 끊긴다.
- Lambda는 서비스가 불러 주므로 VPC 안이어도 API Gateway에서 닿는다. RDS Proxy는 LB처럼 여러 AZ에 걸친 관리형으로 본다 (AZ 장애로 끄지 않음).
- 못 찾은 것: "명시적으로 연결하지 않은 서브넷은 주 라우팅 테이블을 쓴다" (how-route-tables-work.html 본문을 읽지 못함). 앱에 주 라우팅 테이블이 없어 쓰지 않는다.
