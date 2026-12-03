// 네트워크 사실 계산기 (js/rules/facts.js)
/* global sub, T, user, dropNode */
const { test, expect } = require('@playwright/test');
const { openApp, buildValidArch } = require('./helpers');

test.beforeEach(async ({ page }) => {
  const errors = await openApp(page);
  page.on('close', () => expect(errors).toEqual([]));
  await page.evaluate(() => {
    const azs = () => state.containers.filter(c => c.type === 'az').sort((a, b) => a.x - b.x);
    window.sub = (type, i) => state.containers.find(c => c.type === type && c.parentContainer === azs()[i].id).id;
    window.T = type => state.nodes.filter(n => n.type === type);
    window.user = () => state.nodes.find(n => USER_TYPES.includes(n.type));
    window.dropNode = n => { state.nodes = state.nodes.filter(m => m !== n); state.edges = state.edges.filter(e => e.from !== n.id && e.to !== n.id); };
  });
});

test.describe('subnetReach', () => {
  test('정상 구성: 퍼블릭은 public, 프라이빗은 private(다른 AZ의 NAT 포함), DB 서브넷은 isolated', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => {
      const f = computeFacts();
      return [0, 1].map(i => ['public', 'private', 'db'].map(t => f.subnetReach.get(sub(t, i))));
    });
    expect(r).toEqual([['public', 'private', 'isolated'], ['public', 'private', 'isolated']]);
  });

  test('IGW가 없으면 퍼블릭 서브넷도 isolated', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => { dropNode(T('igw')[0]); const f = computeFacts(); return [f.subnetReach.get(sub('public', 0)), f.subnetReach.get(sub('private', 0))]; });
    expect(r).toEqual(['isolated', 'isolated']);
  });

  test('NAT가 IGW와 이어지지 않으면 프라이빗 서브넷은 isolated', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => {
      const nat = T('nat')[0];
      state.edges = state.edges.filter(e => e.from !== nat.id && e.to !== nat.id);
      return computeFacts().subnetReach.get(sub('private', 0));
    });
    expect(r).toBe('isolated');
  });
});

test.describe('internetIn·internetOut', () => {
  test('정상 구성: LB는 internetIn, EC2·RDS는 아님', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => {
      const f = computeFacts();
      return ['lb', 'ec2', 'rds'].map(t => T(t).some(n => f.internetIn.has(n.id)));
    });
    expect(r).toEqual([true, false, false]);
  });

  test('EC2를 IGW와 직접 이으면 퍼블릭 서브넷일 때만 internetIn', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => {
      const igw = T('igw')[0];
      const priv = T('ec2')[0];
      addNode('ec2', 520, 270);
      const pub = T('ec2')[2];
      [priv, pub].forEach(n => state.edges.push({ id: newId('e'), from: igw.id, to: n.id, fromSide: null, toSide: null, mid: null }));
      recomputeParents();
      const f = computeFacts();
      return [zoneOf(pub), f.internetIn.has(priv.id), f.internetIn.has(pub.id)];
    });
    expect(r).toEqual(['public', false, true]);
  });

  test('프라이빗 EC2는 NAT 경로가 있을 때만 internetOut', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => {
      const before = T('ec2').every(n => computeFacts().internetOut.has(n.id));
      dropNode(T('nat')[0]);
      return [before, T('ec2').some(n => computeFacts().internetOut.has(n.id))];
    });
    expect(r).toEqual([true, false]);
  });

  test('반쯤 그린 구성(VPC 없음, 선 없는 박스)에서 예외 없이 빈 결과', async ({ page }) => {
    const r = await page.evaluate(() => {
      state.nodes = []; state.edges = []; state.containers = [];
      addNode('igw', 300, 300); addNode('ec2', 600, 300); addNode('pc', 100, 300);
      recomputeParents();
      const f = computeFacts();
      return [f.internetIn.size, f.subnetReach.size, f.reach(user().id, T('ec2')[0].id), f.path(user().id, 'none')];
    });
    expect(r).toEqual([0, 0, false, null]);
  });

  test('선이 고리 모양이어도 계산이 끝난다', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => {
      const [a, b] = T('ec2');
      const E = (x, y) => state.edges.push({ id: newId('e'), from: x.id, to: y.id, fromSide: null, toSide: null, mid: null });
      E(a, b); E(T('rds')[0], b); E(T('rds')[0], T('lb')[0]);
      return computeFacts().reach(user().id, T('rds')[0].id);
    });
    expect(r).toBe(true);
  });
});

test.describe('reach·path·factsWithoutAz', () => {
  test('정상 구성: 사용자 → RDS reach가 true, path는 IGW·LB·EC2를 거친다', async ({ page }) => {
    await buildValidArch(page);
    const r = await page.evaluate(() => {
      const p = computeFacts().path(user().id, T('rds')[0].id);
      return p && [...new Set(p.flatMap(id => { const e = state.edges.find(x => x.id === id); return [findNode(e.from).type, findNode(e.to).type]; }))].sort();
    });
    expect(r).toEqual(['ec2', 'igw', 'lb', 'pc', 'rds']);
  });

  test('예시 hybrid: EC2 → 온프레미스 DB reach가 true (VGW·VPN 거쳐)', async ({ page }) => {
    const r = await page.evaluate(() => { loadExample('hybrid'); const f = computeFacts(); return T('ec2').map(n => f.reach(n.id, T('onprem-db')[0].id)); });
    expect(r).toContain(true);
  });

  test('예시 serverless: 사용자 → DynamoDB reach가 true (VPC 밖)', async ({ page }) => {
    const r = await page.evaluate(() => { loadExample('serverless'); return computeFacts().reach(user().id, T('dynamodb')[0].id); });
    expect(r).toBe(true);
  });

  test('예시 ha: RDS 본체의 AZ를 꺼도 사용자 → RDS Standby 경로가 산다', async ({ page }) => {
    const r = await page.evaluate(() => {
      loadExample('ha');
      const f = factsWithoutAz(azOf(T('rds')[0]).id);
      return [f.reach(user().id, T('rds')[0].id), T('rds-standby').some(n => f.reach(user().id, n.id))];
    });
    expect(r).toEqual([false, true]);
  });

  test('EC2가 한 AZ뿐이면 그 AZ를 끄면 사용자 → DB 경로가 끊긴다', async ({ page }) => {
    const r = await page.evaluate(() => {
      loadExample('basic');
      const [a, b] = T('ec2').sort((x, y) => x.x - y.x);
      dropNode(b);
      const dbs = () => [...T('rds'), ...T('rds-standby')];
      const ok = dbs().some(n => computeFacts().reach(user().id, n.id));
      const f = factsWithoutAz(azOf(a).id);
      return [ok, dbs().some(n => f.reach(user().id, n.id))];
    });
    expect(r).toEqual([true, false]);
  });
});

test('모든 예시에서 factsDiff 결과를 파일로 남긴다', async ({ page }) => {
  const out = await page.evaluate(() => {
    const cases = [...EXAMPLES.filter(e => !['template', 'fix'].includes(e.key)).map(e => [e.key]),
      ...EXAMPLE_MISTAKES.map(m => ['fix', [m.key]])];
    return cases.map(([key, picks]) => { loadExample(key, picks); return { example: picks ? `fix:${picks[0]}` : key, diff: factsDiff() }; });
  });
  require('fs').mkdirSync('test-results', { recursive: true });
  require('fs').writeFileSync('test-results/facts-diff.json', JSON.stringify(out, null, 1));
});
