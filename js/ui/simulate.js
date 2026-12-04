// @ts-check
// js/ui/simulate.js — UI-11 장애 탭: 박스·AZ를 끄고 요청이 어디까지 가는지 (계산은 js/rules/faults.js)

let resultTab = 'validate';   // 결과 영역 탭: 'validate' | 'sim' | 'compare' | 'cost'
let simFaultMode = false;     // 켜면 박스·AZ를 눌러 끄기/되살리기
const simDown = { nodes: new Set(), azs: new Set() };
let simView = null;           // 지금 화면에 그린 표시 { marks: Map<id, { level, label, tip }>, azs: Set }

const simName = id => { const n = findNode(id); return n ? SVC_MAP[n.type].name : ''; };
const simNames = list => [...new Set(list.map(n => SVC_MAP[n.type].name))].join('·');

function renderSimPanel(head) {
  simView = null;
  [...simDown.nodes].forEach(id => { if (!findNode(id)) simDown.nodes.delete(id); });
  [...simDown.azs].forEach(id => { if (!findContainer(id)) simDown.azs.delete(id); });
  if (!state.nodes.length) {
    head.insertAdjacentHTML('beforeend', '<span class="msg">서비스를 먼저 배치해주세요.</span>');
    return applySimMarks();
  }
  if (validateArchitecture().status === 'error') {
    head.insertAdjacentHTML('beforeend', '<span class="msg">검증 오류가 있어 요청이 끝까지 가지 못해요. [검증 결과] 탭에서 오류를 먼저 고쳐주세요.</span>');
    return applySimMarks();
  }
  head.insertAdjacentHTML('beforeend', '<span class="msg">박스나 AZ를 끄면 사용자 요청이 DB까지 가는지 다시 계산해요.</span>');

  const azs = state.containers.filter(c => c.type === 'az' && state.nodes.some(n => azOf(n)?.id === c.id));
  const box = document.createElement('div');
  box.className = 'sim-panel';
  box.innerHTML = '<div class="sim-controls">' +
    `<button class="btn sim-fault${simFaultMode ? ' active' : ''}" id="sim-fault" title="켜고 박스나 AZ를 누르면 꺼지고, 다시 누르면 되살아나요">⚡ 장애 넣기</button>` +
    azs.map(az => `<button class="btn${simDown.azs.has(az.id) ? ' active' : ''}" data-az="${az.id}">${az.label} ${simDown.azs.has(az.id) ? '되살리기' : '끄기'}</button>`).join('') +
    '<button class="btn" id="sim-heal">모두 되살리기</button></div>' +
    '<div class="sim-report" id="sim-report"></div>';
  $result.appendChild(box);
  box.querySelector('#sim-fault').addEventListener('click', () => setSimFaultMode(!simFaultMode));
  box.querySelector('#sim-heal').addEventListener('click', () => { simDown.nodes.clear(); simDown.azs.clear(); renderResult(); });
  box.querySelectorAll('[data-az]').forEach(b => b.addEventListener('click', () => toggleSimAz(b.getAttribute('data-az'))));
  computeSim();
}

// 지금 끈 것으로 계산해 패널 글과 캔버스 표시를 맞춘다
function computeSim() {
  const report = document.getElementById('sim-report');
  if (!report) return;
  const marks = new Map();
  const lines = [];
  const noneDown = !simDown.nodes.size && !simDown.azs.size;
  if (noneDown) {
    const spof = faultSinglePoints(state);
    spof.forEach(n => marks.set(n.id, { level: 'busy', label: '예비 없음', tip: '이 박스 하나만 멈춰도 요청이 끝까지 가지 못해요.' }));
    lines.push(spof.length
      ? `<div class="sim-line bad">예비가 없는 곳: <b>${simNames(spof)}</b> — 하나만 멈춰도 요청이 끊겨요. 다른 AZ에 하나 더 두세요.</div>`
      : '<div class="sim-line good">어느 박스 하나가 멈춰도 요청이 끝까지 가요.</div>');
    const azLines = faultAzResults(state).map(r => `${r.az.label} ${r.ok ? '버팀' : '<b>끊김</b>'}`);
    if (azLines.length) lines.push(`<div class="sim-line">AZ 하나가 멈추면: ${azLines.join(' · ')} <span class="sim-hint">(위 버튼으로 직접 꺼 볼 수 있어요)</span></div>`);
  } else {
    const down = faultDownSet(state, [...simDown.nodes], [...simDown.azs]);
    const r = faultResult(state, down);
    down.forEach(id => { if (findNode(id)) marks.set(id, { level: 'down', label: '멈춤', tip: '멈춘 박스예요.' }); });
    const lost = r.results.filter(x => !x.by).map(x => x.target);
    lost.filter(t => !down.has(t.id)).forEach(t => marks.set(t.id, { level: 'stuck', label: '닿지 않음', tip: '사용자 요청이 여기까지 오지 못해요.' }));
    const takes = r.results.filter(x => x.by && x.by !== x.target.id);
    takes.forEach(x => marks.set(x.by, { level: 'recover', label: '이어받음', tip: `${simName(x.target.id)} 대신 요청을 받아요 (Multi-AZ 장애 조치).` }));
    r.egressCut.forEach(n => { if (!marks.has(n.id)) marks.set(n.id, { level: 'busy', label: '밖으로 못 나감', tip: '인터넷으로 나가는 길(NAT)이 끊겼어요.' }); });
    const what = r.toDb ? 'DB' : '앱 서버';
    lines.push(r.ok
      ? `<div class="sim-line good">요청이 ${what}까지 가요.${takes.length ? ` ${simNames(takes.map(x => findNode(x.by)))}가 이어받았어요.` : ''}</div>`
      : `<div class="sim-line bad">요청이 끊겨요: <b>${simNames(lost)}</b>에 닿지 못해요.</div>`);
    if (r.egressCut.length) lines.push(`<div class="sim-line bad">${simNames(r.egressCut)}가 밖으로 나가지 못해요. AZ마다 NAT를 두면 버텨요.</div>`);
  }
  report.innerHTML = lines.join('');
  simView = { marks, azs: new Set(simDown.azs) };
  applySimMarks();
}

function toggleSimAz(azId) {
  if (simDown.azs.has(azId)) simDown.azs.delete(azId); else simDown.azs.add(azId);
  renderResult();
}

// 캔버스 표시: 박스 색과 아래 띠 글자, 멈춘 AZ 빗금
const SIM_BOX_CLASSES = ['sim-busy', 'sim-stuck', 'sim-down', 'sim-recover'];
function applySimMarks() {
  const on = resultTab === 'sim' && !!simView;
  elMap.forEach((el, id) => {
    if (!findNode(id)) { el.classList.toggle('sim-az-down', on && simView.azs.has(id)); return; }
    const m = on ? simView.marks.get(id) : null;
    SIM_BOX_CLASSES.forEach(c => el.classList.toggle(c, !!m && c === 'sim-' + m.level));
    const old = el.querySelector('.sim-bar');
    if (!m) { if (old) old.remove(); return; }
    const bar = old || el.appendChild(document.createElement('div'));
    bar.className = 'sim-bar ' + m.level;
    bar.innerHTML = `<i style="width:100%"></i><span>${m.label}</span>`;
  });
  document.body.classList.toggle('fault-mode', simFaultMode && resultTab === 'sim');
}

// 박스 설명 팝업 맨 위에 붙일 장애 표시 설명
function simTooltip(id) {
  const m = resultTab === 'sim' && simView ? simView.marks.get(id) : null;
  return m ? `<div class="tt-sim"><b>${m.label}</b><div>${m.tip}</div></div>` : '';
}

function setSimFaultMode(on) {
  simFaultMode = on;
  if (on) {
    select(null);
    showToast('끌 박스(서버·DB·NAT 등)나 AZ 영역을 누르세요. 다시 누르면 되살아나요. (끄기: Esc)');
  }
  const b = document.getElementById('sim-fault');
  if (b) b.classList.toggle('active', on);
  document.body.classList.toggle('fault-mode', on && resultTab === 'sim');
}

function stopSimAll() {
  simView = null;
  applySimMarks();
}

// 장애 넣기 모드: 박스·AZ를 누르면 끄기/되살리기 (끌기·선택보다 먼저 가로챔)
$world.addEventListener('pointerdown', e => {
  if (!simFaultMode || resultTab !== 'sim' || !simView || e.button !== 0) return;
  const target = /** @type {Element} */ (e.target);
  const el = target.closest('.node') || target.closest('.area');
  const hit = el && [...elMap].find(([, v]) => v === el);
  if (!hit) return;
  e.stopPropagation();
  e.preventDefault();
  const id = hit[0], n = findNode(id);
  const warn = () => showToast('AZ 안에서 도는 박스(서버·DB·NAT 등)나 AZ 영역을 끌 수 있어요. IGW·Load Balancer는 AWS가 여러 AZ에 걸쳐 운영해요.', 'warn');
  if (n) {
    if (!FAULT_TYPES.includes(n.type)) return warn();
    if (simDown.nodes.has(id)) simDown.nodes.delete(id); else simDown.nodes.add(id);
    renderResult();
    return;
  }
  let c = findContainer(id);
  while (c && c.type !== 'az') c = findContainer(c.parentContainer);
  if (!c) return warn();
  toggleSimAz(c.id);
}, true);
// 장애 넣기 모드에서는 박스·영역의 클릭(삭제 버튼 등)이 원래 동작을 하지 않게 막음
$world.addEventListener('click', e => {
  if (!simFaultMode || resultTab !== 'sim') return;
  const target = /** @type {Element} */ (e.target);
  if (target.closest('.node') || target.closest('.area')) { e.stopPropagation(); e.preventDefault(); }
}, true);
