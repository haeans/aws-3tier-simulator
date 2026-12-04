// 비용 테스트: 비용이 드는 곳과 요금 방식(costOf), 결과 패널 [비용] 탭, 예전 설정이 든 저장 구성 열기
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

async function clickEl(page, sel) {
  const b = await page.locator(sel).first().boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}
const rowsOf = c => c.rows.map(r => `${r.name} ×${r.count}`);

test('기본 3-Tier: 시간 요금이 붙는 곳을 팔레트 순서로, IGW는 무료, 금액은 계산하지 않는다', async ({ page }) => {
  await openApp(page);
  const c = await page.evaluate(() => { loadExample('basic'); return costOf(); });
  expect(rowsOf(c)).toEqual(['NAT ×1', 'Load Balancer ×1', 'EC2 ×2', 'RDS ×1', 'RDS Standby ×1']);
  expect(c.rows.find(r => r.name === 'RDS Standby').how).toContain('약 2배');
  expect(c.free).toEqual(['IGW']);
  expect(c.usage).toEqual([]);
  expect('total' in c).toBe(false);
});

test('쓴 만큼·무료·회사 비용과 IDC 연결(VPN·Direct Connect)이 나뉜다', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => {
    loadExample('ha'); const ha = costOf();
    loadExample('container'); const ct = costOf();
    loadExample('hybrid'); const hy = costOf();
    return { haUsage: ha.usage, ctFree: ct.free, ctUsage: ct.usage, hyRows: hy.rows.map(x => x.name), hyOnprem: hy.onprem };
  });
  expect(r.haUsage).toEqual(['CloudFront', 'Session Manager', 'CloudWatch', 'CloudTrail']);
  expect(r.ctFree).toEqual(['IGW', 'ECS']);
  expect(r.ctUsage).toEqual(['ECR']);
  expect(r.hyRows).toEqual(expect.arrayContaining(['Site-to-Site VPN 연결', 'Direct Connect 포트']));
  expect(r.hyOnprem.length).toBeGreaterThan(0);
});

test('[비용] 탭: 요금 방식 표·가격 링크·AWS Pricing Calculator 링크가 나오고 금액은 없다', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => loadExample('basic'));
  await clickEl(page, '.result-head .tab[data-tab="cost"]');
  await expect(page.locator('.cost-table tbody tr')).toHaveCount(5);
  await expect(page.locator('.cost-table tbody tr').first()).toContainText('NAT마다 시간 + 지나간 데이터 양');
  await expect(page.locator('.cost-table a').first()).toHaveAttribute('href', /aws\.amazon\.com\/vpc\/pricing/);
  await expect(page.locator('.result-head a')).toHaveAttribute('href', 'https://calculator.aws/');
  await expect(page.locator('#result')).not.toContainText('$');
});

test('예전 설정(박스 크기·Auto Scaling 최소·최대·목표)이 든 저장 구성도 열리고, 그 칸은 버리며 박스 가운데는 그대로다', async ({ page }) => {
  await openApp(page);
  const r = await page.evaluate(() => {
    loadExample('ha');
    state.nodes.find(n => n.type === 'ec2').size = 'large';
    Object.assign(state.containers.find(c => c.type === 'asg'), { asgMin: 4, asgMax: 8, asgTarget: 70 });
    const m = migrateSaved(JSON.parse(JSON.stringify(state)), 1);
    const e0 = state.nodes.find(n => n.type === 'ec2'), e1 = m.nodes.find(n => n.id === e0.id);
    return { center: [e1.x + NODE_W / 2 - (e0.x + 50), e1.y + NODE_H / 2 - (e0.y + 30)], n: m.nodes.length === state.nodes.length, size: m.nodes.some(n => 'size' in n),
      asg: m.containers.some(c => 'asgMin' in c || 'asgMax' in c || 'asgTarget' in c), version: SAVE_VERSION };
  });
  expect(r).toEqual({ center: [0, 0], n: true, size: false, asg: false, version: 3 });   // 예전 박스는 100×60
});
