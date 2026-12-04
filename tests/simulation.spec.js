// 장애 탭 테스트: 박스·AZ 끄기, 예비가 없는 곳, Standby 이어받기, 나가는 길 끊김
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

async function clickEl(page, sel) {
  const b = await page.locator(sel).first().boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}
const openFaultTab = page => clickEl(page, '#result .tab[data-tab="sim"]');
const markOf = (page, type, i = 0) => page.evaluate(([type, i]) => {
  const n = state.nodes.filter(m => m.type === type)[i];
  const el = document.querySelector(`.node[data-id="${n.id}"]`);
  return [...el.classList].filter(c => c.startsWith('sim-')).join(' ') + '|' + (el.querySelector('.sim-bar')?.textContent || '');
}, [type, i]);

test('기본 3-Tier: 하나만 멈춰도 끊기는 박스가 없고, AZ 하나가 멈춰도 버틴다', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => loadExample('basic'));
  await openFaultTab(page);
  await expect(page.locator('#result .tab[data-tab="sim"]')).toHaveText('장애');
  await expect(page.locator('#sim-report')).toContainText('어느 박스 하나가 멈춰도 요청이 끝까지 가요.');
  await expect(page.locator('#sim-report')).toContainText('AZ 하나가 멈추면: 가용 영역 A 버팀 · 가용 영역 B 버팀');
});

test('Standby가 없으면 RDS가 예비 없는 곳으로 표시되고, AZ A가 멈추면 끊긴다', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    loadExample('basic');
    const sb = state.nodes.find(n => n.type === 'rds-standby');
    state.nodes = state.nodes.filter(n => n !== sb);
    state.edges = state.edges.filter(e => e.from !== sb.id && e.to !== sb.id);
    render();
  });
  await openFaultTab(page);
  await expect(page.locator('#sim-report')).toContainText('예비가 없는 곳: RDS');
  await expect(page.locator('#sim-report')).toContainText('가용 영역 A 끊김');
  expect(await markOf(page, 'rds')).toBe('sim-busy|예비 없음');
});

test('[가용 영역 A 끄기]: Standby가 이어받고, NAT가 A에만 있어 B의 EC2는 밖으로 못 나가며, [모두 되살리기]로 돌아온다', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => loadExample('basic'));
  await openFaultTab(page);
  await clickEl(page, '.sim-controls button:has-text("가용 영역 A 끄기")');
  await expect(page.locator('#sim-report')).toContainText('요청이 DB까지 가요. RDS Standby가 이어받았어요.');
  await expect(page.locator('#sim-report')).toContainText('EC2가 밖으로 나가지 못해요');
  expect(await markOf(page, 'rds')).toBe('sim-down|멈춤');
  expect(await markOf(page, 'rds-standby')).toBe('sim-recover|이어받음');
  expect(await markOf(page, 'ec2', 1)).toBe('sim-busy|밖으로 못 나감');
  await expect(page.locator('#area-layer .sim-az-down')).toHaveCount(1);
  await clickEl(page, '#sim-heal');
  await expect(page.locator('#sim-report')).toContainText('어느 박스 하나가 멈춰도');
  await expect(page.locator('.node.sim-down')).toHaveCount(0);
});

test('[⚡ 장애 넣기]: 박스를 누르면 멈추고 다시 누르면 되살아나며, IGW는 끌 수 없고, Esc로 끄고 탭을 옮기면 표시가 사라진다', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => loadExample('basic'));
  await openFaultTab(page);
  await clickEl(page, '#sim-fault');
  await expect(page.locator('body')).toHaveClass(/fault-mode/);
  const nodeSel = (type, i = 0) => page.evaluate(([type, i]) => `.node[data-id="${state.nodes.filter(n => n.type === type)[i].id}"]`, [type, i]);
  const ec2 = await nodeSel('ec2');
  await clickEl(page, ec2);
  expect(await markOf(page, 'ec2')).toBe('sim-down|멈춤');
  await expect(page.locator('#sim-report')).toContainText('요청이 DB까지 가요.');
  const n = await page.evaluate(() => state.nodes.length);
  await clickEl(page, await nodeSel('igw'));
  await expect(page.locator('#toast')).toContainText('IGW·Load Balancer는 AWS가 여러 AZ에 걸쳐 운영해요');
  expect(await page.evaluate(() => [state.nodes.length, selectedId])).toEqual([n, null]);   // 지우거나 고르지 않음
  await clickEl(page, ec2);
  expect(await markOf(page, 'ec2')).toBe('|');
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/fault-mode/);
  await page.evaluate(() => { simDown.nodes.add(state.nodes.find(m => m.type === 'ec2').id); });
  await clickEl(page, '#result .tab[data-tab="validate"]');
  await expect(page.locator('.node.sim-down')).toHaveCount(0);
});

test('판정 오류가 있으면 장애 탭은 먼저 오류를 고치라고 안내한다', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => { loadExample('basic'); state.edges = state.edges.slice(1); render(); });
  await openFaultTab(page);
  await expect(page.locator('#result .msg')).toContainText('검증 오류가 있어');
  await expect(page.locator('#sim-report')).toHaveCount(0);
});
