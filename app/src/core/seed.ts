// Demodata som speglar godkännandeproven T1, T3, T6 och T9:
// marknadsplats A och B, tomtar nära Örebro och i Kiruna, det sista lampglaset.
import type { DB, ImageRef, Schedule } from './types';
import { ALWAYS } from './hours';

const img = (key: string, width = 1200, height = 800): ImageRef => ({ uri: `seed:${key}`, width, height });
const pimg = (k: string) => img('p-' + k, 480, 480);

const weekly = (from: string, to: string): Schedule => ({
  mode: 'weekly', exceptions: [],
  week: { 0: [[from, to]], 1: [[from, to]], 2: [[from, to]], 3: [[from, to]], 4: [[from, to]], 5: [[from, to]], 6: [[from, to]] },
});

export function seedDB(now = Date.now()): DB {
  const t0 = now - 3 * 24 * 3600_000;
  return {
    version: 1,
    seq: 1000,
    marketplaces: [
      {
        id: 'mA', slug: 'orebro-loppis', name: 'Örebro Loppis', tenantName: 'Örebro Loppis ek. för.', contactEmail: 'avtal@orebroloppis.example',
        color: '#2f6f4f', logo: 'Ö', status: 'active', template: 'secondhand', shippingEnabled: true, feePercent: 5, monthlyRent: 990,
        limits: { tables: 50, cameras: 2 }, tz: 'Europe/Stockholm', hours: { ...ALWAYS }, afterClose: 'showcase',
        closedMessage: 'Loppisen har stängt. Välkommen åter!', createdAt: t0,
      },
      {
        id: 'mB', slug: 'bergslagen', name: 'Bergslagens Secondhand', tenantName: 'Bergslagen Återbruk AB', contactEmail: 'info@bergslagen.example',
        color: '#8a3b12', logo: 'B', status: 'active', template: 'secondhand', shippingEnabled: true, feePercent: 4, monthlyRent: 1490,
        limits: { tables: 20, cameras: 2 }, tz: 'Europe/Stockholm', hours: weekly('07:00', '23:00'), afterClose: 'showcase',
        closedMessage: 'Vi har stängt för dagen.', createdAt: t0,
      },
    ],
    sellers: [
      { id: 's1', marketplaceId: 'mA', name: 'Majas gårdsloppis', type: 'private', city: 'Örebro', lat: 59.29, lng: 15.18,
        pickupAddress: 'Mosåsvägen 12, 702 XX Örebro', pickupHours: 'Lör–sön 10–15', shipsTo: ['70', '69', '71'], shippingPrice: 69 },
      { id: 's2', marketplaceId: 'mA', name: 'Kiruna Retro', type: 'business', city: 'Kiruna', lat: 67.856, lng: 20.225,
        pickupAddress: 'Föreningsgatan 5, 981 XX Kiruna', pickupHours: 'Vardagar 10–18', shipsTo: 'all', shippingPrice: 89 },
      { id: 's3', marketplaceId: 'mB', name: 'Kumla Återbruk', type: 'business', city: 'Kumla', lat: 59.128, lng: 15.143,
        pickupAddress: 'Industrigatan 3, 692 XX Kumla', pickupHours: 'Mån–lör 9–19', shipsTo: 'all', shippingPrice: 79 },
    ],
    tables: [
      { id: 't1', marketplaceId: 'mA', sellerId: 's1', name: 'Julbordet', department: 'Jul & högtid', mode: 'showcase',
        showcase: { image: img('table-julbordet'), version: 1, publishedAt: now - 3600_000, hotspots: [
          { productId: 'p1', x: 0.11, y: 0.37, w: 0.15, h: 0.43 },
          { productId: 'p2', x: 0.31, y: 0.46, w: 0.18, h: 0.33 },
          { productId: 'p3', x: 0.54, y: 0.45, w: 0.12, h: 0.34 },
          { productId: 'p4', x: 0.73, y: 0.52, w: 0.17, h: 0.28 },
        ] },
        live: { hotspots: [], hotspotsConfirmed: false, aspect: 1.5 } },
      { id: 't2', marketplaceId: 'mA', sellerId: 's2', name: 'Retrohyllan', department: 'Verktyg & retro', mode: 'showcase',
        showcase: { image: img('table-kiruna'), version: 1, publishedAt: now - 2 * 3600_000, hotspots: [
          { productId: 'p5', x: 0.22, y: 0.38, w: 0.15, h: 0.42 },
          { productId: 'p6', x: 0.56, y: 0.62, w: 0.24, h: 0.21 },
        ] },
        live: { hotspots: [], hotspotsConfirmed: false, aspect: 1.5 } },
      { id: 't3', marketplaceId: 'mB', sellerId: 's3', name: 'Verkstadshyllan', department: 'Hem & verkstad', mode: 'live',
        showcase: { image: img('table-kumla'), version: 1, publishedAt: now - 5 * 3600_000, hotspots: [
          { productId: 'p7', x: 0.10, y: 0.30, w: 0.24, h: 0.45 },
          { productId: 'p8', x: 0.45, y: 0.39, w: 0.14, h: 0.40 },
          { productId: 'p9', x: 0.68, y: 0.62, w: 0.22, h: 0.20 },
        ] },
        live: { aspect: 1.5, hotspotsConfirmed: true, hotspots: [
          { productId: 'p7', x: 0.10, y: 0.30, w: 0.24, h: 0.45 },
          { productId: 'p8', x: 0.45, y: 0.39, w: 0.14, h: 0.40 },
          { productId: 'p9', x: 0.68, y: 0.62, w: 0.22, h: 0.20 },
        ] } },
    ],
    products: [
      { id: 'p1', marketplaceId: 'mA', sellerId: 's1', tableId: 't1', name: 'Tomte i trä', category: 'Jul', keywords: ['tomte', 'julpynt', 'tomtar'],
        description: 'Handmålad tomte, ca 25 cm. Endast hämtning.', condition: 'Fint skick', price: 40, qty: 1, images: [pimg('tomte')],
        delivery: { ship: false, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p2', marketplaceId: 'mA', sellerId: 's1', tableId: 't1', name: 'Ängel', category: 'Jul', keywords: ['änglar', 'julpynt'],
        description: 'Ängel i porslin med gyllene gloria.', condition: 'Som ny', price: 30, qty: 1, images: [pimg('angel')],
        delivery: { ship: true, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p3', marketplaceId: 'mA', sellerId: 's1', tableId: 't1', name: 'Lucia', category: 'Jul', keywords: ['lucia', 'luciafigur', 'julpynt'],
        description: 'Luciafigur med ljuskrona.', condition: 'Begagnad', price: 30, qty: 0, images: [pimg('lucia')],
        delivery: { ship: true, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p4', marketplaceId: 'mA', sellerId: 's1', tableId: 't1', name: 'Lampglas', category: 'Belysning', keywords: ['lampa', 'glas', 'lampskärm'],
        description: 'Ljusblått lampglas i munblåst glas. Det sista exemplaret.', condition: 'Fint skick', price: 30, qty: 1, images: [pimg('lampglas')],
        delivery: { ship: true, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p5', marketplaceId: 'mA', sellerId: 's2', tableId: 't2', name: 'Tomte, retro', category: 'Jul', keywords: ['tomte', 'julpynt', 'retro'],
        description: 'Tomte från 70-talet.', condition: 'Begagnad', price: 120, qty: 1, images: [pimg('tomte')],
        delivery: { ship: true, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p6', marketplaceId: 'mA', sellerId: 's2', tableId: 't2', name: 'Vinkelslip', category: 'Verktyg', keywords: ['slipmaskin', 'verktyg'],
        description: 'Vinkelslip 125 mm, fungerar fint.', condition: 'Begagnad', price: 90, qty: 1, images: [pimg('vinkelslip')],
        delivery: { ship: true, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p7', marketplaceId: 'mB', sellerId: 's3', tableId: 't3', name: 'Palm i kruka', category: 'Växter', keywords: ['växt', 'krukväxt', 'palmer'],
        description: 'Stor palm, ca 80 cm, med kruka.', condition: 'Frisk', price: 190, qty: 1, images: [pimg('palm')],
        delivery: { ship: false, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p8', marketplaceId: 'mB', sellerId: 's3', tableId: 't3', name: 'Tomte med skägg', category: 'Jul', keywords: ['tomte', 'julpynt'],
        description: 'Tomte med riktigt ullskägg.', condition: 'Fint skick', price: 60, qty: 2, images: [pimg('tomte')],
        delivery: { ship: true, pickup: true }, status: 'published', updatedAt: t0 },
      { id: 'p9', marketplaceId: 'mB', sellerId: 's3', tableId: 't3', name: 'Vinkelslip Bosch', category: 'Verktyg', keywords: ['slipmaskin', 'verktyg'],
        description: 'Vinkelslip med extra rondeller.', condition: 'Begagnad', price: 90, qty: 1, images: [pimg('vinkelslip')],
        delivery: { ship: true, pickup: true }, status: 'published', updatedAt: t0 },
    ],
    orders: [],
    users: [
      { id: 'u_platform', name: 'Plattformsägare', email: 'drift@instantview.example', roles: [{ role: 'platform_admin' }] },
      { id: 'u_adminA', name: 'Anna (admin Örebro Loppis)', email: 'anna@orebroloppis.example', roles: [{ role: 'mp_admin', marketplaceId: 'mA' }] },
      { id: 'u_adminB', name: 'Bertil (admin Bergslagen)', email: 'bertil@bergslagen.example', roles: [{ role: 'mp_admin', marketplaceId: 'mB' }] },
      { id: 'u_s1', name: 'Maja (privatsäljare)', email: 'maja@example.com', roles: [{ role: 'seller', marketplaceId: 'mA', sellerId: 's1' }, { role: 'buyer' }] },
      { id: 'u_s2', name: 'Kiruna Retro', email: 'butik@kirunaretro.example', roles: [{ role: 'seller', marketplaceId: 'mA', sellerId: 's2' }] },
      { id: 'u_s3', name: 'Kumla Återbruk', email: 'butik@kumla.example', roles: [{ role: 'seller', marketplaceId: 'mB', sellerId: 's3' }] },
      { id: 'u_karin', name: 'Karin (köpare)', email: 'karin@example.com', roles: [{ role: 'buyer' }] },
      { id: 'u_olle', name: 'Olle (köpare)', email: 'olle@example.com', roles: [{ role: 'buyer' }] },
    ],
    audit: [],
    favorites: [],
  };
}
