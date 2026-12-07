const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/wsrv|gundam-gcg|jsdelivr|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.route(/wsrv\.nl|gundam-gcg\.com/, (r) => r.abort());
  await p.goto('http://localhost:8765/index.html');
  await p.waitForTimeout(1500);
  const r = {};
  r.status = await p.textContent('#loadStatus');
  r.count = await p.textContent('#resultCount');
  r.series = await p.$$eval('#seriesFilter optgroup', (g) => g.map((x) => x.label + ':' + [...x.children].map((o) => o.textContent).join('|')));
  r.colors = await p.$$eval('#colorPickerSelect option', (o) => o.map((x) => x.textContent));
  r.kw = await p.$$eval('#keywordFilter option', (o) => o.map((x) => x.textContent));
  r.banBadges = await p.$$eval('.ban-badge', (o) => o.map((x) => x.textContent));
  r.banLink = await p.getAttribute('#banlistLink', 'href');
  // add cards
  const add = (uid, n) => p.evaluate(([u, n]) => { for (let i = 0; i < n; i++) addCardByUid(u); }, [uid, n]);
  await add('ST01-004', 6); // Blue (i%4=0)
  r.afterAdd = await p.textContent('#toast');
  await add('ST01-001', 4); // White
  await add('ST01-002', 1); // Green -> 3rd color blocked
  r.colorBlock = await p.textContent('#toast');
  await add('GD01-020', 1);
  r.banned = await p.textContent('#toast');
  await add('ST02-016', 3);
  r.limited = await p.textContent('#toast');
  await add('T-001', 1);
  r.token = await p.textContent('#toast');
  await add('R-001', 12);
  r.res = await p.textContent('#toast');
  r.resName = await p.textContent('#resourceName');
  r.pill = await p.textContent('#deckCountPill');
  r.typeBreak = await p.textContent('#typeBreakdown');
  r.warn = await p.textContent('#colorWarning');
  // modal
  await p.evaluate(() => openCardModalByUid('ST01-002'));
  await p.waitForTimeout(300);
  r.modalTop = await p.textContent('#modalMetaTop');
  r.qa = await p.textContent('#modalQaTitle');
  r.qaLink = await p.$$eval('#modalQaList .qa-card-link', (b) => b.map((x) => x.textContent));
  await p.click('#closeModal');
  await p.screenshot({ path: '/tmp/gcg/test/shot1.png' });
  // share roundtrip
  const code = await p.evaluate(() => encodeDeckCompact());
  await p.goto('http://localhost:8765/index.html?deck=' + code);
  await p.waitForTimeout(1200);
  r.shared = await p.textContent('#deckSlotSelect option:checked');
  // text import
  const imp = await p.evaluate(() => parseAndApplyUniversalDeck('4xST01-001\nST01-008 x2\n10xR-001\n1xXX99-999', false));
  r.import = imp.msg;
  // sim
  await p.evaluate(() => { for (let i = 0; i < 4; i++) { addCardByUid('ST01-004'); addCardByUid('ST01-008'); addCardByUid('ST01-012'); addCardByUid('ST01-016'); } });
  await p.click('#openMulliganBtn');
  await p.waitForTimeout(200);
  r.sim = await p.textContent('#mulliganStats');
  await p.screenshot({ path: '/tmp/gcg/test/shot2.png' });
  r.errs = errs;
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
