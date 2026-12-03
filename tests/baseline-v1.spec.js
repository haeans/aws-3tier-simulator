// v1 판정 기준선: 52-2에서 판정을 바꾼 뒤 "v1과 무엇이 달라졌나" 비교용. 비교가 끝나면 지운다
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

const CASES = [
  ...['basic', 'ha', 'container', 'tiers', 'onprem', 'hybrid', 'migrating', 'serverless', 'serverless-vpc'].map(key => ({ key })),
  { key: 'fix', picks: ['igw-ec2', 'ec2-standby'] },
  { key: 'fix', picks: ['user-ec2', 'db-public'] },
  { key: 'fix', picks: ['ec2-public', 'igw-ec2'] },
];

function summarize([key, picks]) {
  loadExample(key, picks);
  const name = id => {
    const n = findNode(id);
    return n ? n.type + '#' + state.nodes.filter(m => m.type === n.type).indexOf(n) : id;
  };
  const v = validateArchitecture();
  return {
    status: v.status,
    issues: v.issues.map(i => ({ rule: i.rule.level[0] + i.rule.id, nodes: i.nodeIds.map(name), message: i.message })),
    praises: v.praises.map(p => ({ rule: (p.rule.level ? 'V' : 'S') + p.rule.id, text: p.text })),
    sug: v.suggestions.map(s => ({ rule: 'S' + s.rule.id, nodes: s.nodeIds.map(name), reason: s.reason, action: s.action })),
  };
}

for (const c of CASES) {
  const label = c.picks ? `${c.key}-${c.picks.join('+')}` : c.key;
  test(`v1 기준선: ${label}`, async ({ page }) => {
    const errors = await openApp(page);
    const out = await page.evaluate(summarize, [c.key, c.picks]);
    expect(JSON.stringify(out, null, 2)).toMatchSnapshot(`${label}.json`);
    expect(errors).toEqual([]);
  });
}
