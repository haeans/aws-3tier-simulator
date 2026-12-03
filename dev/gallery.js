// @ts-check
// 개발용 디자인 갤러리: index.html#gallery에서만 불러온다 (dev/gallery.html). 저장하지 않는다
(function () {
  const COLS = 8, GX = 150, GY = 100, X0 = 60;
  let y = 60;
  state.nodes = []; state.edges = []; state.containers = [];
  const add = (type, x, yy, extra = {}) => {
    const n = { id: newId('n'), type, x, y: yy, parentContainer: null, ...extra };
    state.nodes.push(n);
    return n;
  };
  const link = (a, b, kind) => state.edges.push({ id: newId('e'), from: a.id, to: b.id, fromSide: null, toSide: null, mid: null, ...(kind ? { kind } : {}) });

  SERVICES.forEach((s, i) => add(s.type, X0 + (i % COLS) * GX, y + Math.floor(i / COLS) * GY));
  y += Math.ceil(SERVICES.length / COLS) * GY + 20;

  AREAS.forEach((a, i) => state.containers.push({ id: newId('c'), type: a.type, x: X0 + i * 170, y, width: 150, height: 100, parentContainer: null, label: a.name }));
  y += 140;

  const pairs = [];
  const seen = new Set();
  for (const [from, to, kind] of EDGE_RULES) {
    if (seen.has(kind)) continue;
    seen.add(kind);
    pairs.push([from[0], to ? to[0] : 'ec2', null]);
  }
  for (const c of EDGE_CHOICES) for (const k of Object.keys(c.kinds)) pairs.push([c.servers[0], c.others[0], k]);
  pairs.push(['pc', 'igw', null]);
  pairs.forEach(([a, b, kind], i) => {
    const x = X0 + (i % 4) * 300, yy = y + Math.floor(i / 4) * GY;
    link(add(a, x, yy), add(b, x + 170, yy), kind);
  });
  y += Math.ceil(pairs.length / 4) * GY + 20;

  const web = add('ec2', X0, y, { role: 'web' });
  const app = add('ec2', X0 + 200, y, { role: 'app' });
  const bastion = add('ec2', X0 + 400, y, { role: 'bastion' });
  link(web, app);
  link(bastion, app);

  recomputeParents();
  render();
  runValidation();
  fitView();
})();
