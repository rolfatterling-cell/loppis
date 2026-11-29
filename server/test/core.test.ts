// Automatiserade varianter av godkännandeproven (T1, T3, T4, T6, T9, T12, T13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Store, ApiError } from '../../app/src/core/store.ts';
import { seedDB } from '../../app/src/core/seed.ts';
import { scheduleOpen, effectiveOpen } from '../../app/src/core/hours.ts';
import { matches } from '../../app/src/core/search.ts';

// Fast tidpunkt: tisdag 2026-12-01 12:00 svensk tid (11:00 UTC)
const NOON = Date.UTC(2026, 11, 1, 11, 0);
function mk() { const s = new Store(seedDB(NOON)); s.now = () => NOON; return s; }
const ids = (r: { hits: { productId: string }[] }) => r.hits.map((h) => h.productId).sort();
const code = (fn: () => unknown) => { try { fn(); return 'ok'; } catch (e) { return (e as ApiError).code; } };

test('sökning: tomte hittar tomtar', () => {
  assert.ok(matches('tomte', ['Tomtar']));
  assert.ok(matches('tomtar', ['Tomte i trä']));
  assert.ok(!matches('tomte', ['Vinkelslip']));
});

test('T6 tomtesökning', () => {
  const s = mk();
  assert.equal(s.search({ q: 'tomte', scope: 'sweden' }).needsPostcode, true);
  // Hela Sverige med giltigt leveranspostnummer: bara fraktbara (p5 Kiruna A, p8 Kumla B), ej p1 (bara hämtning)
  assert.deepEqual(ids(s.search({ q: 'tomte', scope: 'sweden', postcode: '70212' })), ['p5', 'p8']);
  // Örebro inom 25 km: båda närbelägna
  assert.deepEqual(ids(s.search({ q: 'tomte', scope: 'near', place: 'Örebro', radiusKm: 25 })), ['p1', 'p8']);
  // Hämtning: bara varor med avhämtning
  const pick = s.search({ q: 'tomte', scope: 'near', place: 'Örebro', radiusKm: 25, delivery: 'pickup' });
  assert.ok(pick.hits.every((h) => h.delivery.pickup));
  // Sälj Kirunatomten -> försvinner från rikssökningen
  s.sellOnSite('u_s2', 'p5');
  assert.deepEqual(ids(s.search({ q: 'tomte', scope: 'sweden', postcode: '70212' })), ['p8']);
});

test('T3 två köpare om sista lampglaset', () => {
  const s = mk();
  const o1 = s.checkout('u_karin', { productId: 'p4', delivery: 'pickup' });
  assert.equal(code(() => s.checkout('u_olle', { productId: 'p4', delivery: 'pickup' })), 'sold_out');
  assert.equal(code(() => s.sellOnSite('u_s1', 'p4')), 'sold_out'); // konkurrerande butiksköp
  const { paymentId } = s.startPayment('u_karin', o1.id);
  s.paymentWebhook({ eventId: 'e1', paymentId, result: 'success' });
  s.paymentWebhook({ eventId: 'e1', paymentId, result: 'success' }); // dubbelt besked
  s.paymentWebhook({ eventId: 'e2', paymentId, result: 'success' });
  assert.equal(s.db.products.find((p) => p.id === 'p4')!.qty, 0);
  assert.equal(s.db.orders.filter((o) => o.status === 'paid').length, 1);
});

test('T3 avbruten betalning frigör, sent besked för såld vara återbetalas', () => {
  const s = mk();
  let t = NOON; s.now = () => t;
  const o1 = s.checkout('u_karin', { productId: 'p4', delivery: 'pickup' });
  const pay1 = s.startPayment('u_karin', o1.id).paymentId;
  t += 11 * 60_000; // reservationen går ut
  const o2 = s.checkout('u_olle', { productId: 'p4', delivery: 'pickup' });
  const pay2 = s.startPayment('u_olle', o2.id).paymentId;
  s.paymentWebhook({ eventId: 'b1', paymentId: pay2, result: 'success' });
  const late = s.paymentWebhook({ eventId: 'a1', paymentId: pay1, result: 'success' });
  assert.equal(late.status, 'refunded');
  assert.equal(late.refundedAmount, late.total);
});

test('T4 hämtorder, dubbel utlämning och avräkning', () => {
  const s = mk();
  const o = s.checkout('u_karin', { productId: 'p2', delivery: 'pickup' });
  s.paymentWebhook({ eventId: 'x', paymentId: s.startPayment('u_karin', o.id).paymentId, result: 'success' });
  const ready = s.markReady('u_s1', o.id);
  assert.equal(code(() => s.handOver('u_s1', o.id, '0000')), 'code');
  s.handOver('u_s1', o.id, ready.pickupCode!);
  assert.equal(code(() => s.handOver('u_s1', o.id, ready.pickupCode!)), 'state');
  const f = s.checkout('u_olle', { productId: 'p9', delivery: 'ship', postcode: '70212', address: 'Storgatan 1, Örebro' });
  s.paymentWebhook({ eventId: 'y', paymentId: s.startPayment('u_olle', f.id).paymentId, result: 'success' });
  s.ship('u_s3', f.id, 'PostNord', 'SE123');
  s.openReturn('u_olle', f.id, 'Fungerar inte');
  s.decideReturn('u_s3', f.id, true, f.total, true);
  const d = s.sellerDashboard('u_s3', 's3');
  assert.equal(d.settlement.payout, -3.6); // 90 + 79 frakt - 3,60 avgift - 169 återbetalt
});

test('T1 kundseparering', () => {
  const s = mk();
  assert.equal(code(() => s.adminDashboard('u_adminA', 'mB')), 'forbidden');
  assert.equal(code(() => s.sellerDashboard('u_s1', 's3')), 'forbidden');
  const o = s.checkout('u_karin', { productId: 'p8', delivery: 'pickup' });
  assert.equal(code(() => s.getOrder('u_adminA', o.id)), 'forbidden');
  s.setMarketplaceStatus('u_platform', 'mA', 'paused');
  assert.equal(code(() => s.checkout('u_olle', { productId: 'p2', delivery: 'pickup' })), 'unavailable');
  assert.ok(s.search({ q: 'tomte', scope: 'sweden', postcode: '70212' }).hits.every((h) => h.marketplaceId === 'mB'));
  assert.equal(code(() => s.checkout('u_olle', { productId: 'p9', delivery: 'pickup' })), 'ok');
});

test('T9 skyltfönster kräver lyckad maskning', () => {
  const s = mk();
  const t = s.createTable('u_s1', 's1', { name: 'Nytt', mode: 'showcase' });
  s.setDraftImage('u_s1', t.id, { uri: 'x', width: 10, height: 10 }, 'failed');
  assert.equal(code(() => s.publishShowcase('u_s1', t.id)), 'mask');
  s.setDraftImage('u_s1', t.id, { uri: 'x', width: 10, height: 10 }, 'ok');
  assert.equal(code(() => s.publishShowcase('u_s1', t.id)), 'ok');
});

test('T12/T13 öppettider', () => {
  const tz = 'Europe/Stockholm';
  const sch = { mode: 'weekly' as const, exceptions: [], week: { 2: [['10:00', '18:00']] as [string, string][] } };
  assert.ok(scheduleOpen(sch, Date.UTC(2026, 11, 1, 16, 59), tz)); // 17:59
  assert.ok(!scheduleOpen(sch, Date.UTC(2026, 11, 1, 17, 0), tz)); // 18:00
  const night = { mode: 'weekly' as const, exceptions: [], week: { 5: [['22:00', '02:00']] as [string, string][] } };
  assert.ok(scheduleOpen(night, Date.UTC(2026, 11, 5, 0, 30), tz)); // lördag 01:30 från fredagens intervall
  // Helgstängt på marknadsplatsen slår ut bordets extraöppet
  const closed = { mode: 'weekly' as const, week: {}, exceptions: [{ date: '2026-12-01', intervals: [] }] };
  const extra = { mode: 'weekly' as const, week: {}, exceptions: [{ date: '2026-12-01', intervals: [['00:00', '23:59']] as [string, string][] }] };
  assert.ok(!effectiveOpen([closed, extra], NOON, tz));
  // Stängt bord spärrar köp även via direktlänk
  const s = mk();
  s.updateTable('u_s1', 't1', { hours: { mode: 'always', week: {}, exceptions: [], tempClosedUntil: 'manual' } });
  assert.equal(code(() => s.checkout('u_karin', { productId: 'p2', delivery: 'pickup' })), 'closed');
});

test('T2/T7 kamera: parning, offline och bekräftelse av markeringar', () => {
  const s = mk();
  let t = NOON; s.now = () => t;
  const { code: c } = s.createPairingCode('u_s3', 't3');
  const { token } = s.pairCamera(c, 'Gammal iPhone');
  assert.equal(s.getTable('t3').table.live.hotspots.length, 0); // dolda tills bekräftade
  s.cameraFrame(token, { paused: false });
  assert.equal(s.getTable('t3').mode, 'live');
  s.setLiveHotspots('u_s3', 't3', s.db.tables.find((x) => x.id === 't3')!.live.hotspots, true);
  assert.equal(s.getTable('t3').table.live.hotspots.length, 3);
  t += 10_000;
  assert.equal(s.getTable('t3').mode, 'offline');
  s.cameraFrame(token, { paused: true });
  assert.equal(s.getTable('t3').mode, 'paused');
  s.disconnectCamera('u_s3', 't3');
  assert.equal(code(() => s.cameraFrame(token, { paused: false })), 'camera');
});
