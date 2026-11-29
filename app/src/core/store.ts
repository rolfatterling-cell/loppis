// Affärslogiken för InstantView Shop. Körs både i servern (server/) och i
// webbläsarens demoläge. Alla skyddade anrop tar aktörens användar-ID först
// och servern kontrollerar marknadsplats, roll och butik vid varje åtgärd (ISO-01).
import type {
  DB, DisplayMode, Hotspot, ImageRef, Marketplace, MarketplaceStatus, Order, Product, Schedule,
  SearchHit, SearchQuery, SearchResult, Seller, StoreEvent, Table, User,
} from './types';
import { effectiveOpen, nextChange, ALWAYS } from './hours';
import { distanceKm, findPlace, isValidPostcode, normalizePostcode, shipsToPostcode } from './geo';
import { matches } from './search';

export const RESERVATION_MS = 10 * 60_000;
export const LIVE_TIMEOUT_MS = 8_000;
export const PAIRING_MS = 10 * 60_000;
export const TERMS_VERSION = '2026-11-01';

export class ApiError extends Error {
  constructor(public code: string, message: string) { super(message); }
}
const fail = (code: string, msg: string): never => { throw new ApiError(code, msg); };

export type PublicSeller = Omit<Seller, 'pickupAddress'>;
export type PublicTable = Omit<Table, 'live' | 'draft'> & {
  live: Pick<Table['live'], 'hotspots' | 'hotspotsConfirmed' | 'aspect' | 'lastFrameAt' | 'paused'> & { connected: boolean; cameraLabel?: string | null };
};

export interface OpenInfo { open: boolean; next?: { at: number; opens: boolean } | null; tz: string }

export class Store {
  db: DB;
  private listeners = new Set<(e: StoreEvent) => void>();
  now: () => number = () => Date.now();
  onChange?: () => void;

  constructor(db: DB) { this.db = db; }

  subscribe(fn: (e: StoreEvent) => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private emit(e: StoreEvent) { for (const l of this.listeners) l(e); }
  private changed() { this.onChange?.(); this.emit({ type: 'changed' }); }

  // ---------- hjälpfunktioner ----------
  private id(prefix: string) { this.db.seq += 1; return prefix + this.db.seq.toString(36); }
  private user(actorId: string | null | undefined): User {
    const u = this.db.users.find((x) => x.id === actorId);
    return u ?? fail('auth', 'Du behöver logga in.');
  }
  private mp(id: string) { return this.db.marketplaces.find((m) => m.id === id) ?? fail('not_found', 'Marknadsplatsen finns inte.'); }
  private seller(id: string) { return this.db.sellers.find((s) => s.id === id) ?? fail('not_found', 'Säljaren finns inte.'); }
  private table(id: string) { return this.db.tables.find((t) => t.id === id) ?? fail('not_found', 'Bordet finns inte.'); }
  private product(id: string) { return this.db.products.find((p) => p.id === id) ?? fail('not_found', 'Varan finns inte.'); }
  private order(id: string) { return this.db.orders.find((o) => o.id === id) ?? fail('not_found', 'Ordern finns inte.'); }

  private isPlatform(u: User) { return u.roles.some((r) => r.role === 'platform_admin'); }
  private isMpAdmin(u: User, mpId: string) { return u.roles.some((r) => r.role === 'mp_admin' && r.marketplaceId === mpId); }
  private isSeller(u: User, sellerId: string) { return u.roles.some((r) => r.role === 'seller' && r.sellerId === sellerId); }
  private requirePlatform(actorId: string) { const u = this.user(actorId); if (!this.isPlatform(u)) fail('forbidden', 'Kräver plattformsadministratör.'); return u; }
  private requireMpAdmin(actorId: string, mpId: string) { const u = this.user(actorId); if (!this.isMpAdmin(u, mpId)) fail('forbidden', 'Du har inte behörighet för den här marknadsplatsen.'); return u; }
  private requireSellerAccess(actorId: string, sellerId: string) {
    const u = this.user(actorId);
    const s = this.seller(sellerId);
    if (!this.isSeller(u, sellerId) && !this.isMpAdmin(u, s.marketplaceId)) fail('forbidden', 'Du har inte behörighet för den här säljaren.');
    return u;
  }
  private audit(actor: string, action: string, marketplaceId?: string) {
    this.db.audit.push({ at: this.now(), actor, action, marketplaceId });
    if (this.db.audit.length > 2000) this.db.audit.splice(0, this.db.audit.length - 2000);
  }

  private reservedQty(productId: string, exceptOrder?: string) {
    const now = this.now();
    let n = 0;
    for (const o of this.db.orders) {
      if (o.id === exceptOrder || o.status !== 'awaiting_payment' || o.reservationExpiresAt <= now) continue;
      for (const l of o.lines) if (l.productId === productId) n += l.qty;
    }
    return n;
  }
  available(p: Product) { return Math.max(0, p.qty - this.reservedQty(p.id)); }

  private mpLive(m: Marketplace) { return m.status === 'active' || m.status === 'trial'; }

  openInfo(tableOrSeller: { marketplaceId: string; sellerId?: string; id?: string }, tableId?: string): OpenInfo {
    const m = this.mp(tableOrSeller.marketplaceId);
    const chain: (Schedule | undefined)[] = [m.hours];
    const sellerId = tableOrSeller.sellerId;
    if (sellerId) chain.push(this.seller(sellerId).hours);
    if (tableId) chain.push(this.table(tableId).hours);
    const at = this.now();
    return { open: effectiveOpen(chain, at, m.tz), next: nextChange(chain, at, m.tz), tz: m.tz };
  }

  displayMode(t: Table): DisplayMode {
    if (t.mode === 'showcase') return 'showcase';
    const connected = !!t.live.cameraToken && !!t.live.lastFrameAt && this.now() - t.live.lastFrameAt < LIVE_TIMEOUT_MS;
    if (!connected) return 'offline';
    if (t.live.paused) return 'paused';
    return 'live';
  }

  private publicSeller(s: Seller): PublicSeller { const { pickupAddress: _omit, ...rest } = s; return rest; }
  private publicTable(t: Table): PublicTable {
    const { live, draft: _d, ...rest } = t;
    const mode = this.displayMode(t);
    return {
      ...rest,
      live: {
        hotspots: live.hotspotsConfirmed ? live.hotspots : [],
        hotspotsConfirmed: live.hotspotsConfirmed,
        aspect: live.aspect, lastFrameAt: live.lastFrameAt, paused: live.paused,
        connected: mode === 'live' || mode === 'paused', cameraLabel: live.cameraLabel,
      },
    };
  }
  /** Får livebild distribueras just nu? Stoppas vid stängt (TID-03) och pausad marknadsplats (BO-05). */
  canBroadcast(tableId: string) {
    const t = this.table(tableId);
    const m = this.mp(t.marketplaceId);
    return this.mpLive(m) && this.openInfo(t, t.id).open && t.mode === 'live';
  }

  // Händelser till klienter innehåller bara offentliga uppgifter (ISO-02):
  // inga sändningsnycklar, parningskoder eller orderinnehåll.
  private touchProduct(p: Product) {
    p.updatedAt = this.now();
    this.emit({ type: 'product', productId: p.id, tableId: p.tableId, product: p.status === 'published' ? { ...p, available: this.available(p) } : null });
  }
  private touchTable(t: Table) { this.emit({ type: 'table', tableId: t.id, table: this.publicTable(t), mode: this.displayMode(t) }); }
  emitTable(t: Table) { this.touchTable(t); }
  private touchOrder(o: Order) { this.emit({ type: 'order', orderId: o.id, marketplaceId: o.marketplaceId }); }

  /** Släpp utgångna reservationer (ORD-02). */
  sweep() {
    const now = this.now();
    let any = false;
    for (const o of this.db.orders) {
      if (o.status === 'awaiting_payment' && o.reservationExpiresAt <= now) {
        o.status = 'cancelled';
        o.history.push({ at: now, text: 'Reservationen gick ut och varan släpptes.' });
        this.touchOrder(o);
        for (const l of o.lines) { const p = this.db.products.find((x) => x.id === l.productId); if (p) this.touchProduct(p); }
        any = true;
      }
    }
    if (any) this.changed();
  }

  // ================= Publikt =================
  listUsers() { return this.db.users.map((u) => ({ id: u.id, name: u.name, email: u.email, roles: u.roles })); }
  me(actorId: string) { return this.user(actorId); }

  listMarketplaces() {
    return this.db.marketplaces.filter((m) => this.mpLive(m)).map((m) => ({
      ...m, openNow: effectiveOpen([m.hours], this.now(), m.tz),
      sellerCount: this.db.sellers.filter((s) => s.marketplaceId === m.id).length,
    }));
  }

  getMarketplace(slugOrId: string) {
    const m = this.db.marketplaces.find((x) => x.slug === slugOrId || x.id === slugOrId) ?? fail('not_found', 'Marknadsplatsen finns inte.');
    if (!this.mpLive(m)) fail('unavailable', m.status === 'paused' ? 'Marknadsplatsen är tillfälligt pausad.' : 'Marknadsplatsen är inte öppen för besökare.');
    const tables = this.db.tables.filter((t) => t.marketplaceId === m.id).map((t) => ({
      ...this.publicTable(t), displayMode: this.displayMode(t), open: this.openInfo(t, t.id),
      sellerName: this.seller(t.sellerId).name, sellerType: this.seller(t.sellerId).type, city: this.seller(t.sellerId).city,
      productCount: this.db.products.filter((p) => p.tableId === t.id && p.status === 'published' && p.qty > 0).length,
    }));
    return { marketplace: m, open: { open: effectiveOpen([m.hours], this.now(), m.tz), next: nextChange([m.hours], this.now(), m.tz), tz: m.tz }, tables };
  }

  getTable(tableId: string) {
    this.sweep();
    const t = this.table(tableId);
    const m = this.mp(t.marketplaceId);
    if (!this.mpLive(m)) fail('unavailable', 'Marknadsplatsen är pausad.');
    const s = this.seller(t.sellerId);
    const open = this.openInfo(t, t.id);
    const hideAll = !open.open && m.afterClose === 'message';
    const products = hideAll ? [] : this.db.products
      .filter((p) => p.tableId === t.id && p.status === 'published')
      .map((p) => ({ ...p, available: this.available(p) }));
    return {
      table: this.publicTable(t), mode: this.displayMode(t), seller: this.publicSeller(s), marketplace: m,
      open, closedMessage: hideAll ? m.closedMessage : null, products,
    };
  }

  getProduct(productId: string) {
    this.sweep();
    const p = this.product(productId);
    if (p.status !== 'published') fail('not_found', 'Varan är inte publicerad.');
    const t = this.table(p.tableId);
    const m = this.mp(p.marketplaceId);
    if (!this.mpLive(m)) fail('unavailable', 'Marknadsplatsen är pausad.');
    const s = this.seller(p.sellerId);
    return {
      product: { ...p, available: this.available(p) },
      seller: this.publicSeller(s), marketplace: m, table: this.publicTable(t), mode: this.displayMode(t),
      open: this.openInfo(t, t.id),
      shipping: { enabled: m.shippingEnabled && p.delivery.ship, price: s.shippingPrice, shipsTo: s.shipsTo },
    };
  }

  /** Gemensam sökning över marknadsplatser (avsnitt 7). */
  search(q: SearchQuery): SearchResult {
    this.sweep();
    const delivery = q.delivery ?? 'all';
    let origin: { lat: number; lng: number } | null = null;
    if (q.scope === 'near') {
      const place = findPlace(q.place ?? '');
      if (!place) return { hits: [], placeUnknown: true };
      origin = place;
    }
    const postcode = q.postcode ? normalizePostcode(q.postcode) : '';
    if (q.scope === 'sweden') {
      // Vid begränsade fraktområden efterfrågas postnummer före resultatvisning (SÖK-03)
      const restricted = this.db.sellers.some((s) => s.shipsTo !== 'all');
      if (restricted && !isValidPostcode(postcode)) return { hits: [], needsPostcode: true };
    }
    const hits: SearchHit[] = [];
    for (const p of this.db.products) {
      if (p.status !== 'published' || p.qty <= 0) continue;
      const m = this.db.marketplaces.find((x) => x.id === p.marketplaceId);
      if (!m || !this.mpLive(m)) continue;
      if (q.scope === 'marketplace' && p.marketplaceId !== q.marketplaceId) continue;
      if (!matches(q.q, [p.name, p.category, ...p.keywords])) continue;
      const s = this.db.sellers.find((x) => x.id === p.sellerId)!;
      const t = this.db.tables.find((x) => x.id === p.tableId)!;
      const shipOk = m.shippingEnabled && p.delivery.ship;
      let distance: number | undefined;
      if (q.scope === 'sweden') {
        if (!shipOk) continue;
        if (postcode && !shipsToPostcode(s.shipsTo, postcode)) continue;
      } else {
        if (delivery === 'ship' && !shipOk) continue;
        if (delivery === 'pickup' && !p.delivery.pickup) continue;
        if (delivery === 'ship' && postcode && !shipsToPostcode(s.shipsTo, postcode)) continue;
      }
      if (origin) {
        distance = distanceKm(origin, s);
        if (distance > (q.radiusKm ?? 25)) continue;
      }
      const open = this.openInfo(t, t.id);
      if (!open.open && m.afterClose === 'message') continue; // TID-03: döljs ur sökningen
      hits.push({
        productId: p.id, name: p.name, price: p.price, image: p.images[0], city: s.city,
        marketplaceId: m.id, marketplaceName: m.name, sellerName: s.name, sellerType: s.type,
        delivery: { ship: shipOk, pickup: p.delivery.pickup }, mode: this.displayMode(t), closed: !open.open,
        distanceKm: distance, tableId: t.id,
      });
    }
    hits.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0) || a.price - b.price);
    return { hits };
  }

  // ================= Köp (avsnitt 4) =================
  checkout(actorId: string, input: { productId: string; qty?: number; delivery: 'ship' | 'pickup'; postcode?: string; address?: string }) {
    this.sweep();
    const u = this.user(actorId);
    const p = this.product(input.productId);
    const m = this.mp(p.marketplaceId);
    const s = this.seller(p.sellerId);
    const t = this.table(p.tableId);
    const qty = Math.max(1, Math.floor(input.qty ?? 1));
    if (!this.mpLive(m)) fail('unavailable', 'Marknadsplatsen är pausad och tar inte emot nya köp.');
    if (p.status !== 'published') fail('unavailable', 'Varan är inte till salu.');
    if (!this.openInfo(t, t.id).open) fail('closed', 'Säljaren har stängt just nu. Köp kan göras vid nästa öppning.');
    if (input.delivery === 'pickup' && !p.delivery.pickup) fail('delivery', 'Varan kan inte hämtas, bara skickas.');
    let shippingCost = 0;
    if (input.delivery === 'ship') {
      if (!m.shippingEnabled || !p.delivery.ship) fail('delivery', 'Varan kan inte skickas, bara hämtas.');
      if (!input.postcode || !isValidPostcode(input.postcode)) fail('postcode', 'Ange ett giltigt postnummer (5 siffror).');
      if (!shipsToPostcode(s.shipsTo, input.postcode!)) fail('postcode', 'Säljaren skickar inte till det postnumret.');
      if (!input.address || input.address.trim().length < 5) fail('address', 'Ange leveransadress.');
      shippingCost = s.shippingPrice;
    }
    // Ett enda lagersteg: kontroll och reservation sker i samma synkrona block (ORD-01)
    if (this.available(p) < qty) fail('sold_out', 'Varan är tyvärr redan reserverad eller såld.');
    const subtotal = p.price * qty;
    const now = this.now();
    const o: Order = {
      id: this.id('o'), number: String(10000 + this.db.orders.length + 1), marketplaceId: m.id, sellerId: s.id,
      buyerId: u.id, buyerName: u.name,
      lines: [{ productId: p.id, name: p.name, price: p.price, qty }],
      delivery: input.delivery, postcode: input.postcode ? normalizePostcode(input.postcode) : undefined,
      address: input.address?.trim(), shippingCost, subtotal, total: subtotal + shippingCost,
      fee: Math.round(subtotal * m.feePercent) / 100, status: 'awaiting_payment',
      reservationExpiresAt: now + RESERVATION_MS, paymentEventIds: [], termsVersion: TERMS_VERSION,
      refundedAmount: 0, history: [{ at: now, text: `Reserverad i ${RESERVATION_MS / 60000} minuter.` }], createdAt: now,
    };
    this.db.orders.push(o);
    this.touchOrder(o); this.touchProduct(p); this.changed();
    return o;
  }

  /** Startar betalning hos (simulerad) betalpartner. Kortuppgifter hanteras aldrig här (DR-01). */
  startPayment(actorId: string, orderId: string) {
    const o = this.order(orderId);
    if (o.buyerId !== actorId) fail('forbidden', 'Inte din order.');
    if (o.status !== 'awaiting_payment') fail('state', 'Ordern väntar inte på betalning.');
    if (!o.paymentId) { o.paymentId = this.id('pay'); this.changed(); }
    return { paymentId: o.paymentId, amount: o.total, expiresAt: o.reservationExpiresAt };
  }

  /** Bekräftelse från betalpartnern. Idempotent per händelse-ID (ORD-02, ORD-03). */
  paymentWebhook(evt: { eventId: string; paymentId: string; result: 'success' | 'failed' }) {
    this.sweep();
    const o = this.db.orders.find((x) => x.paymentId === evt.paymentId) ?? fail('not_found', 'Okänd betalning.');
    if (o.paymentEventIds.includes(evt.eventId)) return o; // dubbelt besked
    o.paymentEventIds.push(evt.eventId);
    const now = this.now();
    if (evt.result === 'failed') {
      if (o.status === 'awaiting_payment') {
        o.status = 'cancelled';
        o.history.push({ at: now, text: 'Betalningen avbröts. Reservationen släpptes.' });
      }
      this.touchOrder(o); this.changed(); return o;
    }
    if (o.status !== 'awaiting_payment' && o.status !== 'cancelled') return o; // redan betald
    const lateCancelled = o.status === 'cancelled';
    for (const l of o.lines) {
      const p = this.product(l.productId);
      const free = p.qty - this.reservedQty(p.id, o.id);
      if (free < l.qty) {
        // Sent betalbesked för vara som redan tilldelats någon annan
        o.status = 'refunded';
        o.refundedAmount = o.total;
        o.history.push({ at: now, text: 'Betalningen kom för sent och varan hade redan sålts. Leverans stoppad och hela beloppet återbetalas.' });
        this.audit('system', `Automatisk återbetalning order ${o.number}`, o.marketplaceId);
        this.touchOrder(o); this.changed(); return o;
      }
    }
    for (const l of o.lines) {
      const p = this.product(l.productId);
      p.qty -= l.qty;
      this.touchProduct(p);
    }
    o.status = 'paid';
    o.history.push({ at: now, text: lateCancelled ? 'Sen betalning bekräftad, varan fanns kvar.' : 'Betalningen bekräftad av betalpartnern. Kvitto skickat.' });
    this.touchOrder(o); this.changed();
    return o;
  }

  cancelOrder(actorId: string, orderId: string) {
    const o = this.order(orderId);
    if (o.buyerId !== actorId) fail('forbidden', 'Inte din order.');
    if (o.status !== 'awaiting_payment') fail('state', 'Ordern kan inte avbrytas.');
    o.status = 'cancelled';
    o.history.push({ at: this.now(), text: 'Köpet avbröts av köparen.' });
    this.touchOrder(o);
    for (const l of o.lines) this.touchProduct(this.product(l.productId));
    this.changed();
    return o;
  }

  myOrders(actorId: string) {
    this.sweep();
    this.user(actorId);
    return this.db.orders.filter((o) => o.buyerId === actorId).sort((a, b) => b.createdAt - a.createdAt)
      .map((o) => ({ ...o, marketplaceName: this.mp(o.marketplaceId).name, sellerName: this.seller(o.sellerId).name }));
  }

  getOrder(actorId: string, orderId: string) {
    this.sweep();
    const u = this.user(actorId);
    const o = this.order(orderId);
    const isBuyer = o.buyerId === u.id;
    if (!isBuyer && !this.isSeller(u, o.sellerId) && !this.isMpAdmin(u, o.marketplaceId)) fail('forbidden', 'Du har inte behörighet till ordern.');
    const s = this.seller(o.sellerId);
    const confirmed = ['paid', 'ready_for_pickup', 'picked_up'].includes(o.status);
    return {
      order: o, marketplace: this.mp(o.marketplaceId), seller: this.publicSeller(s),
      // Exakt hämtadress visas först efter bekräftad beställning (SÖK-04)
      pickupAddress: o.delivery === 'pickup' && confirmed ? s.pickupAddress : null,
      pickupHours: s.pickupHours,
      pickupCode: isBuyer ? o.pickupCode : undefined,
    };
  }

  openReturn(actorId: string, orderId: string, reason: string) {
    const o = this.order(orderId);
    if (o.buyerId !== actorId) fail('forbidden', 'Inte din order.');
    if (!['paid', 'picked_up', 'shipped', 'ready_for_pickup'].includes(o.status)) fail('state', 'Ordern kan inte returneras.');
    if (o.returnCase) fail('state', 'Ett ärende finns redan.');
    if (reason.trim().length < 3) fail('reason', 'Beskriv orsaken.');
    o.returnCase = { reason: reason.trim(), openedAt: this.now() };
    o.history.push({ at: this.now(), text: 'Retur- eller reklamationsärende öppnat.' });
    this.touchOrder(o); this.changed();
    return o;
  }

  toggleFavorite(actorId: string, sellerId: string) {
    this.user(actorId); this.seller(sellerId);
    const i = this.db.favorites.findIndex((f) => f.userId === actorId && f.sellerId === sellerId);
    if (i >= 0) this.db.favorites.splice(i, 1); else this.db.favorites.push({ userId: actorId, sellerId });
    this.changed();
    return i < 0;
  }
  myFavorites(actorId: string) { return this.db.favorites.filter((f) => f.userId === actorId).map((f) => f.sellerId); }

  // ================= Säljare =================
  sellerDashboard(actorId: string, sellerId: string) {
    this.sweep();
    this.requireSellerAccess(actorId, sellerId);
    const s = this.seller(sellerId);
    const m = this.mp(s.marketplaceId);
    const tables = this.db.tables.filter((t) => t.sellerId === s.id).map((t) => ({ ...t, displayMode: this.displayMode(t), open: this.openInfo(t, t.id) }));
    const products = this.db.products.filter((p) => p.sellerId === s.id).map((p) => ({ ...p, available: this.available(p) }));
    const orders = this.db.orders.filter((o) => o.sellerId === s.id).sort((a, b) => b.createdAt - a.createdAt);
    return { seller: s, marketplace: m, tables, products, orders, settlement: this.settlement(orders) };
  }

  private settlement(orders: Order[]) {
    let sales = 0, shipping = 0, fees = 0, refunds = 0, count = 0;
    for (const o of orders) {
      if (['awaiting_payment', 'cancelled'].includes(o.status)) continue;
      if (o.status === 'refunded' && o.refundedAmount >= o.total && !o.returnCase) { continue; } // aldrig levererad
      count++; sales += o.subtotal; shipping += o.shippingCost; fees += o.fee; refunds += o.refundedAmount;
    }
    return { count, sales, shipping, fees, refunds, payout: Math.round((sales + shipping - fees - refunds) * 100) / 100 };
  }

  createTable(actorId: string, sellerId: string, input: { name: string; department?: string; mode: 'live' | 'showcase' }) {
    this.requireSellerAccess(actorId, sellerId);
    const s = this.seller(sellerId);
    const m = this.mp(s.marketplaceId);
    if (this.db.tables.filter((t) => t.marketplaceId === m.id).length >= m.limits.tables) fail('limit', 'Avtalets gräns för antal bord är nådd.');
    const t: Table = {
      id: this.id('t'), marketplaceId: m.id, sellerId: s.id, name: input.name.trim() || 'Mitt bord',
      department: input.department?.trim() || 'Blandat', mode: input.mode,
      live: { hotspots: [], hotspotsConfirmed: false, aspect: 16 / 9 },
    };
    this.db.tables.push(t); this.touchTable(t); this.changed();
    return t;
  }

  updateTable(actorId: string, tableId: string, patch: Partial<Pick<Table, 'name' | 'department' | 'mode' | 'hours'>>) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    // Byte mellan live och skyltfönster bevarar produkt-ID, lager och order (BILD-03)
    Object.assign(t, patch);
    this.touchTable(t); this.changed();
    return t;
  }

  setDraftImage(actorId: string, tableId: string, image: ImageRef, maskStatus: 'ok' | 'failed') {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    const keep = t.draft?.hotspots ?? t.showcase?.hotspots ?? [];
    t.draft = { image, hotspots: keep, maskStatus };
    this.changed();
    return t;
  }
  setDraftHotspots(actorId: string, tableId: string, hotspots: Hotspot[]) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    const img = t.draft?.image ?? t.showcase?.image;
    t.draft = { image: img, hotspots, maskStatus: t.draft?.maskStatus ?? 'ok' };
    this.changed();
    return t;
  }
  /** Bild och markeringar publiceras samtidigt. Ej maskad bild publiceras aldrig (MASK-03). */
  publishShowcase(actorId: string, tableId: string) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    const d = t.draft;
    if (!d || !d.image) fail('state', 'Ladda upp en bild först.');
    if (d!.maskStatus !== 'ok') fail('mask', 'Ansiktsmaskningen blev inte klar. Bilden förblir opublicerad.');
    t.showcase = { image: d!.image!, hotspots: d!.hotspots, version: (t.showcase?.version ?? 0) + 1, publishedAt: this.now() };
    t.draft = undefined;
    t.mode = 'showcase';
    this.touchTable(t); this.changed();
    return t;
  }

  createProduct(actorId: string, tableId: string, input: Partial<Product>) {
    const t = this.table(tableId);
    const u = this.requireSellerAccess(actorId, t.sellerId);
    const s = this.seller(t.sellerId);
    const p: Product = {
      id: this.id('p'), marketplaceId: t.marketplaceId, sellerId: s.id, tableId: t.id,
      name: (input.name ?? '').trim() || 'Ny vara', category: input.category ?? 'Övrigt', keywords: input.keywords ?? [],
      description: input.description ?? '', condition: input.condition ?? 'Begagnad', price: Number(input.price) || 0,
      qty: Math.max(0, Math.floor(Number(input.qty ?? 1))), images: input.images ?? [],
      delivery: input.delivery ?? { ship: false, pickup: true }, status: input.status ?? 'published',
      createdBy: u.id, updatedAt: this.now(),
    };
    this.db.products.push(p); this.touchProduct(p); this.changed();
    return p;
  }

  updateProduct(actorId: string, productId: string, patch: Partial<Product>) {
    const p = this.product(productId);
    const u = this.requireSellerAccess(actorId, p.sellerId);
    const allowed: (keyof Product)[] = ['name', 'category', 'keywords', 'description', 'condition', 'price', 'qty', 'images', 'delivery', 'status'];
    if (patch.price !== undefined && patch.price !== p.price) this.audit(u.id, `Pris ${p.name}: ${p.price} → ${patch.price}`, p.marketplaceId);
    for (const k of allowed) if (patch[k] !== undefined) (p as any)[k] = patch[k];
    p.price = Number(p.price) || 0;
    p.qty = Math.max(0, Math.floor(Number(p.qty)));
    this.touchProduct(p); this.changed();
    return p;
  }

  /** Försäljning på plats: samma lagerkontroll som online. */
  sellOnSite(actorId: string, productId: string, qty = 1) {
    this.sweep();
    const p = this.product(productId);
    this.requireSellerAccess(actorId, p.sellerId);
    if (this.available(p) < qty) fail('sold_out', 'Varan är reserverad av en köpare online eller redan såld.');
    p.qty -= qty;
    this.audit(actorId, `Sålt på plats: ${p.name}`, p.marketplaceId);
    this.touchProduct(p); this.changed();
    return { ...p, available: this.available(p) };
  }

  // ---------- Livekamera (LIVE-01, LIVE-03) ----------
  createPairingCode(actorId: string, tableId: string) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    const m = this.mp(t.marketplaceId);
    const active = this.db.tables.filter((x) => x.marketplaceId === m.id && x.id !== t.id && this.displayMode(x) !== 'offline' && x.mode === 'live').length;
    if (active >= m.limits.cameras) fail('limit', 'Avtalets gräns för samtidiga kameror är nådd.');
    t.live.pairingCode = String(Math.floor(100000 + Math.random() * 900000));
    t.live.pairingExpiresAt = this.now() + PAIRING_MS;
    this.changed();
    return { code: t.live.pairingCode, expiresAt: t.live.pairingExpiresAt };
  }

  /** Kameraläget får enbart rätt att sända för det parade bordet. */
  pairCamera(code: string, label: string) {
    const c = code.replace(/\D/g, '');
    const t = this.db.tables.find((x) => x.live.pairingCode === c && (x.live.pairingExpiresAt ?? 0) > this.now());
    if (!t) fail('pairing', 'Koden är fel eller har gått ut.');
    t!.live.cameraToken = 'cam_' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    t!.live.cameraLabel = label || 'Kamera';
    t!.live.pairingCode = null; t!.live.pairingExpiresAt = null;
    t!.live.hotspotsConfirmed = false; // markeringar verifieras före fortsatt visning
    t!.mode = 'live';
    this.touchTable(t!); this.changed();
    return { tableId: t!.id, token: t!.live.cameraToken!, tableName: t!.name };
  }

  /** Säljarens egen webbkamera på bordet (samma mekanism, utan kod). */
  connectOwnCamera(actorId: string, tableId: string, label: string) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    const { code } = this.createPairingCode(actorId, tableId);
    return this.pairCamera(code, label);
  }

  /** Anropas för varje bildruta från kameran. Returnerar om bilden får distribueras. */
  cameraFrame(token: string, info: { paused: boolean; aspect?: number }) {
    const t = this.db.tables.find((x) => x.live.cameraToken === token && !!token);
    if (!t) fail('camera', 'Kameran är bortkopplad.');
    const wasMode = this.displayMode(t!);
    t!.live.lastFrameAt = this.now();
    t!.live.paused = info.paused;
    if (info.aspect && Math.abs(info.aspect - t!.live.aspect) > 0.01) t!.live.aspect = info.aspect;
    if (this.displayMode(t!) !== wasMode) this.touchTable(t!);
    return { tableId: t!.id, broadcast: !info.paused && this.canBroadcast(t!.id) };
  }

  disconnectCamera(actorId: string, tableId: string) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    t.live.cameraToken = null; t.live.lastFrameAt = null; t.live.cameraLabel = null;
    this.touchTable(t); this.changed();
    return t;
  }

  setLiveHotspots(actorId: string, tableId: string, hotspots: Hotspot[], confirmed = true) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    t.live.hotspots = hotspots; t.live.hotspotsConfirmed = confirmed;
    this.touchTable(t); this.changed();
    return t;
  }
  /** Ändrad kameravinkel: berörda markeringar döljs tills de bekräftats igen. */
  invalidateLiveHotspots(actorId: string, tableId: string) {
    const t = this.table(tableId);
    this.requireSellerAccess(actorId, t.sellerId);
    t.live.hotspotsConfirmed = false;
    this.touchTable(t); this.changed();
    return t;
  }

  // ---------- Order hos säljaren ----------
  private sellerOrder(actorId: string, orderId: string) {
    const o = this.order(orderId);
    this.requireSellerAccess(actorId, o.sellerId);
    return o;
  }
  markReady(actorId: string, orderId: string) {
    const o = this.sellerOrder(actorId, orderId);
    if (o.delivery !== 'pickup' || o.status !== 'paid') fail('state', 'Ordern kan inte markeras klar.');
    o.pickupCode = String(Math.floor(1000 + Math.random() * 9000));
    o.status = 'ready_for_pickup';
    o.history.push({ at: this.now(), text: 'Klar att hämta. Utlämningskod skickad till köparen.' });
    this.touchOrder(o); this.changed();
    return o;
  }
  handOver(actorId: string, orderId: string, code: string) {
    const o = this.sellerOrder(actorId, orderId);
    if (o.pickupCodeUsed) fail('state', 'Utlämningskoden är redan kvitterad.');
    if (o.status !== 'ready_for_pickup') fail('state', 'Ordern är inte klar för utlämning.');
    if (code.trim() !== o.pickupCode) fail('code', 'Fel utlämningskod.');
    o.pickupCodeUsed = true; o.status = 'picked_up';
    o.history.push({ at: this.now(), text: 'Utlämnad till köparen.' });
    this.touchOrder(o); this.changed();
    return o;
  }
  ship(actorId: string, orderId: string, carrier: string, tracking: string) {
    const o = this.sellerOrder(actorId, orderId);
    if (o.delivery !== 'ship' || o.status !== 'paid') fail('state', 'Ordern kan inte skickas.');
    if (!carrier.trim() || !tracking.trim()) fail('input', 'Ange transportör och spårningsnummer.');
    o.carrier = carrier.trim(); o.tracking = tracking.trim(); o.status = 'shipped';
    o.history.push({ at: this.now(), text: `Skickad med ${o.carrier}, spårning ${o.tracking}.` });
    this.touchOrder(o); this.changed();
    return o;
  }
  decideReturn(actorId: string, orderId: string, approve: boolean, amount: number, relist: boolean, note = '') {
    const o = this.sellerOrder(actorId, orderId);
    if (!o.returnCase || o.returnCase.decision) fail('state', 'Inget öppet ärende.');
    const amt = Math.min(o.total - o.refundedAmount, Math.max(0, Number(amount) || 0));
    o.returnCase!.decision = approve ? 'approved' : 'rejected';
    o.returnCase!.note = note; o.returnCase!.amount = approve ? amt : 0; o.returnCase!.relist = approve && relist;
    if (approve) {
      o.refundedAmount += amt;
      o.status = 'refunded';
      o.history.push({ at: this.now(), text: `Återbetalning ${amt} kr till ursprunglig betalning.` });
      this.audit(actorId, `Återbetalning ${amt} kr order ${o.number}`, o.marketplaceId);
      if (relist) for (const l of o.lines) { const p = this.product(l.productId); p.qty += l.qty; this.touchProduct(p); }
    } else {
      o.history.push({ at: this.now(), text: 'Returärendet avslogs.' });
    }
    this.touchOrder(o); this.changed();
    return o;
  }

  // ================= Marknadsplatsadministratör =================
  adminDashboard(actorId: string, mpId: string) {
    this.sweep();
    this.requireMpAdmin(actorId, mpId);
    const m = this.mp(mpId);
    const sellers = this.db.sellers.filter((s) => s.marketplaceId === mpId);
    const orders = this.db.orders.filter((o) => o.marketplaceId === mpId);
    const perSeller = sellers.map((s) => ({ seller: s, ...this.settlement(orders.filter((o) => o.sellerId === s.id)) }));
    const done = orders.filter((o) => !['awaiting_payment', 'cancelled'].includes(o.status));
    return {
      marketplace: m, sellers, orders: orders.sort((a, b) => b.createdAt - a.createdAt).slice(0, 50), perSeller,
      pickupShare: done.length ? done.filter((o) => o.delivery === 'pickup').length / done.length : 0,
      open: { open: effectiveOpen([m.hours], this.now(), m.tz), next: nextChange([m.hours], this.now(), m.tz), tz: m.tz },
      audit: this.db.audit.filter((a) => a.marketplaceId === mpId).slice(-30).reverse(),
    };
  }
  updateMarketplace(actorId: string, mpId: string, patch: Partial<Pick<Marketplace, 'name' | 'color' | 'logo' | 'hours' | 'afterClose' | 'closedMessage' | 'shippingEnabled'>>) {
    const u = this.requireMpAdmin(actorId, mpId);
    const m = this.mp(mpId);
    Object.assign(m, patch);
    this.audit(u.id, `Inställningar ändrade: ${Object.keys(patch).join(', ')}`, mpId);
    this.emit({ type: 'marketplace', marketplace: m }); this.changed();
    return m;
  }
  updateSeller(actorId: string, sellerId: string, patch: Partial<Pick<Seller, 'name' | 'city' | 'pickupAddress' | 'pickupHours' | 'shipsTo' | 'shippingPrice' | 'hours'>>) {
    this.requireSellerAccess(actorId, sellerId);
    const s = this.seller(sellerId);
    if (patch.city) { const pl = findPlace(patch.city); if (pl) { s.lat = pl.lat; s.lng = pl.lng; patch.city = pl.name; } }
    Object.assign(s, patch); this.changed();
    return s;
  }
  /** Privatperson ansluter sig som säljare, utan krav på organisationsnummer. */
  joinAsSeller(actorId: string, mpId: string, input: { name: string; city: string; type: 'private' | 'business'; pickupAddress: string }) {
    const u = this.user(actorId);
    const m = this.mp(mpId);
    if (!this.mpLive(m)) fail('unavailable', 'Marknadsplatsen tar inte emot nya säljare.');
    if (u.roles.some((r) => r.role === 'seller' && r.marketplaceId === mpId)) fail('state', 'Du är redan säljare här.');
    const pl = findPlace(input.city) ?? fail('place', 'Okänd ort.');
    const s: Seller = {
      id: this.id('s'), marketplaceId: mpId, name: input.name.trim() || u.name, type: input.type, city: pl.name,
      lat: pl.lat, lng: pl.lng, pickupAddress: input.pickupAddress.trim(), pickupHours: 'Enligt överenskommelse',
      shipsTo: 'all', shippingPrice: 79,
    };
    this.db.sellers.push(s);
    u.roles.push({ role: 'seller', marketplaceId: mpId, sellerId: s.id });
    this.audit(u.id, `Ny säljare ${s.name} (${s.type === 'private' ? 'privat' : 'företag'})`, mpId);
    this.changed();
    return s;
  }

  // ================= Centralt backoffice =================
  backoffice(actorId: string) {
    this.requirePlatform(actorId);
    return this.db.marketplaces.map((m) => {
      const orders = this.db.orders.filter((o) => o.marketplaceId === m.id);
      return {
        marketplace: m,
        sellers: this.db.sellers.filter((s) => s.marketplaceId === m.id).length,
        tables: this.db.tables.filter((t) => t.marketplaceId === m.id).length,
        liveNow: this.db.tables.filter((t) => t.marketplaceId === m.id && this.displayMode(t) === 'live').length,
        orders: orders.length,
        billing: this.billingBasis(m, new Date(this.now()).toISOString().slice(0, 7)),
      };
    });
  }
  /** Samma period ger alltid samma underlag (BO-07). */
  billingBasis(m: Marketplace, period: string) {
    const orders = this.db.orders.filter((o) => new Date(o.createdAt).toISOString().slice(0, 7) === period && !['awaiting_payment', 'cancelled'].includes(o.status));
    const transactionFees = Math.round(orders.reduce((a, o) => a + o.fee, 0) * 100) / 100;
    const refunds = orders.reduce((a, o) => a + o.refundedAmount, 0);
    return { period, rent: m.status === 'trial' ? 0 : m.monthlyRent, transactionFees, transactions: orders.length, refunds, total: (m.status === 'trial' ? 0 : m.monthlyRent) + transactionFees };
  }
  createMarketplace(actorId: string, input: { name: string; slug: string; tenantName: string; contactEmail: string; color?: string; template?: 'blank' | 'secondhand'; monthlyRent?: number; feePercent?: number; adminEmail?: string }) {
    const u = this.requirePlatform(actorId);
    const slug = input.slug.toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!slug || slug.length < 3) fail('slug', 'Webbadressen måste vara minst 3 tecken (a–z, 0–9, -).');
    // Ett avbrutet skapande kan återupptas utan dubbla miljöer (BO-04)
    const existing = this.db.marketplaces.find((m) => m.slug === slug);
    if (existing) {
      if (existing.status === 'draft' && existing.tenantName === input.tenantName) return existing;
      fail('slug', 'Webbadressen är upptagen.');
    }
    const m: Marketplace = {
      id: this.id('m'), slug, name: input.name.trim(), tenantName: input.tenantName.trim(), contactEmail: input.contactEmail.trim(),
      color: input.color || '#2f6f4f', logo: (input.name.trim()[0] || 'M').toUpperCase(), status: 'draft',
      template: input.template ?? 'secondhand', shippingEnabled: true, feePercent: input.feePercent ?? 5,
      monthlyRent: input.monthlyRent ?? 990, limits: { tables: 50, cameras: 2 }, tz: 'Europe/Stockholm',
      hours: { ...ALWAYS }, afterClose: 'showcase', closedMessage: 'Vi har stängt just nu. Välkommen åter!', createdAt: this.now(),
    };
    this.db.marketplaces.push(m);
    if (input.adminEmail) {
      let admin = this.db.users.find((x) => x.email === input.adminEmail);
      if (!admin) { admin = { id: this.id('u'), name: input.adminEmail.split('@')[0], email: input.adminEmail, roles: [] }; this.db.users.push(admin); }
      admin.roles.push({ role: 'mp_admin', marketplaceId: m.id });
    }
    this.audit(u.id, `Marknadsplats skapad: ${m.name}`, m.id);
    this.changed();
    return m;
  }
  /** Förhandskontroll innan publicering (BO-04). */
  launchChecklist(actorId: string, mpId: string) {
    this.requirePlatform(actorId);
    const m = this.mp(mpId);
    const checks = [
      { label: 'Namn och logotyp', ok: !!m.name && !!m.logo },
      { label: 'Kontakt för avtal', ok: /@/.test(m.contactEmail) },
      { label: 'Lokal administratör inbjuden', ok: this.db.users.some((u) => this.isMpAdmin(u, m.id)) },
      { label: 'Minst en säljare', ok: this.db.sellers.some((s) => s.marketplaceId === m.id) },
      { label: 'Betalningsmottagare (simulerad i piloten)', ok: true },
    ];
    return { checks, ready: checks.every((c) => c.ok) };
  }
  setMarketplaceStatus(actorId: string, mpId: string, status: MarketplaceStatus) {
    const u = this.requirePlatform(actorId);
    const m = this.mp(mpId);
    if ((status === 'active' || status === 'trial') && m.status === 'draft' && !this.launchChecklist(actorId, mpId).ready) {
      fail('checklist', 'Förhandskontrollen är inte godkänd.');
    }
    const prev = m.status;
    m.status = status;
    if (status === 'paused' || status === 'ended') {
      for (const t of this.db.tables.filter((x) => x.marketplaceId === m.id)) { t.live.cameraToken = null; t.live.lastFrameAt = null; this.touchTable(t); }
    }
    this.audit(u.id, `Status ${prev} → ${status}`, m.id);
    this.emit({ type: 'marketplace', marketplace: m }); this.changed();
    return m;
  }
  exportMarketplace(actorId: string, mpId: string) {
    this.requirePlatform(actorId);
    const m = this.mp(mpId);
    const sellers = this.db.sellers.filter((s) => s.marketplaceId === mpId);
    return {
      marketplace: m, sellers, tables: this.db.tables.filter((t) => t.marketplaceId === mpId),
      products: this.db.products.filter((p) => p.marketplaceId === mpId), orders: this.db.orders.filter((o) => o.marketplaceId === mpId),
      exportedAt: this.now(),
    };
  }
}

/** Metoder som får anropas utifrån (RPC). Första argumentet är aktörens ID där det behövs. */
export const PUBLIC_METHODS = [
  'listUsers', 'listMarketplaces', 'getMarketplace', 'getTable', 'getProduct', 'search', 'paymentWebhook', 'pairCamera', 'cameraFrame',
] as const;
export const ACTOR_METHODS = [
  'me', 'checkout', 'startPayment', 'cancelOrder', 'myOrders', 'getOrder', 'openReturn', 'toggleFavorite', 'myFavorites',
  'sellerDashboard', 'createTable', 'updateTable', 'setDraftImage', 'setDraftHotspots', 'publishShowcase', 'createProduct',
  'updateProduct', 'sellOnSite', 'createPairingCode', 'connectOwnCamera', 'disconnectCamera', 'setLiveHotspots',
  'invalidateLiveHotspots', 'markReady', 'handOver', 'ship', 'decideReturn', 'adminDashboard', 'updateMarketplace',
  'updateSeller', 'joinAsSeller', 'backoffice', 'createMarketplace', 'launchChecklist', 'setMarketplaceStatus', 'exportMarketplace',
] as const;
