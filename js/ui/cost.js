// @ts-check
// js/ui/cost.js — UI-19 결과 패널 [비용] 탭: 비용이 드는 곳과 요금 방식 (계산은 js/rules/cost.js)

function renderCostPanel(head) {
  const c = costOf();
  const msg = document.createElement('span');
  msg.className = 'msg';
  msg.innerHTML = `금액은 쓰는 양·지역에 따라 달라요. <a href="${COST_CALCULATOR}" target="_blank" rel="noopener">AWS Pricing Calculator ↗</a>로 계산해 보세요.`;
  head.appendChild(msg);
  const panel = document.createElement('div');
  panel.className = 'cost-panel';
  $result.appendChild(panel);
  if (!c.rows.length) {
    panel.innerHTML = '<div class="cost-note">켜 둔 시간만큼 요금이 붙는 박스가 아직 없어요. EC2·RDS·NAT·Load Balancer 같은 박스를 놓으면 여기에 나와요.</div>';
  } else {
    const table = document.createElement('table');
    table.className = 'compare-table cost-table';
    table.innerHTML = '<thead><tr><th>비용이 드는 곳</th><th>개수</th><th>요금 방식</th><th></th></tr></thead>';
    const tbody = document.createElement('tbody');
    c.rows.forEach(r => {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td class="compare-name"></td><td></td><td></td><td><a target="_blank" rel="noopener">가격 ↗</a></td>';
      const td = tr.querySelectorAll('td');
      td[0].textContent = r.name;
      td[1].textContent = `${r.count}`;
      td[2].textContent = r.how;
      td[3].querySelector('a').href = r.doc;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    panel.appendChild(table);
  }
  const notes = document.createElement('div');
  notes.className = 'compare-diff cost-notes';
  const line = (label, text) => {
    const p = document.createElement('div');
    p.innerHTML = '<b></b><span></span>';
    p.querySelector('b').textContent = label;
    p.querySelector('span').textContent = text;
    notes.appendChild(p);
  };
  if (c.usage.length) line('쓴 만큼', `${c.usage.join(' · ')} — 요청 수·데이터 양에 따라 붙어요`);
  if (c.free.length) line('무료', c.free.join(' · '));
  if (c.onprem.length) line('회사 비용', `${c.onprem.join(' · ')} — IDC 장비라 AWS 요금이 아니에요`);
  line('그 밖에', '데이터 전송(인터넷·AZ 사이)과 저장 공간은 쓰는 양만큼 따로 붙어요.');
  panel.appendChild(notes);
}
