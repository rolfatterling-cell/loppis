// Datamodell för InstantView Shop (se systemspecifikationen avsnitt 5).
// Ren TypeScript utan beroenden så att samma kod körs i app, webb och server.

export type Interval = [string, string]; // ["10:00","18:00"], slut < start betyder över midnatt

export interface Schedule {
  mode: 'always' | 'weekly';
  /** 0 = söndag … 6 = lördag */
  week: Record<number, Interval[]>;
  /** Datumundantag ersätter veckoschemat för datumet. Tom lista = stängt. */
  exceptions: { date: string; intervals: Interval[]; note?: string }[];
  /** Tillfällig stängning: epoch ms eller 'manual' (tills den öppnas manuellt). */
  tempClosedUntil?: number | 'manual' | null;
}

export type MarketplaceStatus = 'draft' | 'trial' | 'active' | 'paused' | 'ended';

export interface Marketplace {
  id: string;
  slug: string;
  name: string;
  tenantName: string;
  contactEmail: string;
  color: string;
  logo: string; // emoji/bokstav som logotyp i piloten
  status: MarketplaceStatus;
  template: 'blank' | 'secondhand';
  shippingEnabled: boolean;
  feePercent: number; // avgift på genomförda köp
  monthlyRent: number;
  limits: { tables: number; cameras: number };
  tz: string;
  hours: Schedule;
  afterClose: 'message' | 'showcase';
  closedMessage: string;
  createdAt: number;
}

export interface Seller {
  id: string;
  marketplaceId: string;
  name: string; // offentligt säljarnamn
  type: 'private' | 'business';
  city: string;
  lat: number;
  lng: number;
  pickupAddress: string; // visas först efter bekräftad beställning (SÖK-04)
  pickupHours: string;
  /** 'all' = hela Sverige, annars postnummerprefix (t.ex. ["70","71"]) */
  shipsTo: 'all' | string[];
  shippingPrice: number;
  hours?: Schedule;
}

export interface Hotspot {
  productId: string;
  x: number; y: number; w: number; h: number; // andelar 0..1 av bilden
}

export interface ImageRef {
  uri: string; // data-URL eller http-URL (alltid den maskade versionen)
  width: number;
  height: number;
}

export interface Showcase {
  image: ImageRef;
  hotspots: Hotspot[];
  version: number;
  publishedAt: number;
}

export interface Table {
  id: string;
  marketplaceId: string;
  sellerId: string;
  name: string;
  department: string;
  mode: 'live' | 'showcase';
  showcase?: Showcase;
  /** Utkast för bildbyte: bild + markeringar publiceras samtidigt (BILD-03) */
  draft?: { image?: ImageRef; hotspots: Hotspot[]; maskStatus: 'ok' | 'failed' | 'pending' };
  live: {
    pairingCode?: string | null;
    pairingExpiresAt?: number | null;
    cameraToken?: string | null;
    cameraLabel?: string | null;
    lastFrameAt?: number | null;
    paused?: boolean; // maskning ur funktion => "Bild tillfälligt pausad"
    hotspots: Hotspot[];
    hotspotsConfirmed: boolean; // döljs efter vinkeländring/återanslutning tills bekräftat
    aspect: number;
  };
  hours?: Schedule;
}

export type ProductStatus = 'draft' | 'published' | 'unpublished';

export interface Product {
  id: string;
  marketplaceId: string;
  sellerId: string;
  tableId: string;
  name: string;
  category: string;
  keywords: string[];
  description: string;
  condition: string;
  price: number;
  qty: number; // kvar i lager (exklusive sålda)
  images: ImageRef[];
  delivery: { ship: boolean; pickup: boolean };
  status: ProductStatus;
  createdBy?: string;
  updatedAt: number;
}

export type OrderStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'ready_for_pickup'
  | 'picked_up'
  | 'shipped'
  | 'cancelled'
  | 'needs_review'
  | 'refunded';

export interface Order {
  id: string;
  number: string;
  marketplaceId: string;
  sellerId: string;
  buyerId: string;
  buyerName: string;
  lines: { productId: string; name: string; price: number; qty: number }[];
  delivery: 'ship' | 'pickup';
  postcode?: string;
  address?: string;
  shippingCost: number;
  subtotal: number;
  total: number;
  fee: number;
  status: OrderStatus;
  reservationExpiresAt: number;
  paymentId?: string;
  paymentEventIds: string[];
  pickupCode?: string;
  pickupCodeUsed?: boolean;
  carrier?: string;
  tracking?: string;
  termsVersion: string;
  returnCase?: { reason: string; openedAt: number; decision?: 'approved' | 'rejected'; amount?: number; note?: string; relist?: boolean };
  refundedAmount: number;
  history: { at: number; text: string }[];
  createdAt: number;
}

export type Role =
  | { role: 'platform_admin' }
  | { role: 'mp_admin'; marketplaceId: string }
  | { role: 'seller'; marketplaceId: string; sellerId: string }
  | { role: 'buyer' };

export interface User {
  id: string;
  name: string;
  email: string;
  roles: Role[];
}

export interface AuditEntry { at: number; actor: string; marketplaceId?: string; action: string }

export interface DB {
  version: number;
  marketplaces: Marketplace[];
  sellers: Seller[];
  tables: Table[];
  products: Product[];
  orders: Order[];
  users: User[];
  audit: AuditEntry[];
  favorites: { userId: string; sellerId: string }[];
  seq: number;
}

export type DisplayMode = 'live' | 'showcase' | 'offline' | 'paused';

export interface SearchQuery {
  q: string;
  scope: 'marketplace' | 'near' | 'sweden';
  marketplaceId?: string;
  place?: string; // ort eller postnummer
  radiusKm?: number;
  postcode?: string; // leveranspostnummer för frakt
  delivery?: 'all' | 'ship' | 'pickup';
}

export interface SearchHit {
  productId: string;
  name: string;
  price: number;
  image?: ImageRef;
  city: string;
  marketplaceId: string;
  marketplaceName: string;
  sellerName: string;
  sellerType: 'private' | 'business';
  delivery: { ship: boolean; pickup: boolean };
  mode: DisplayMode;
  closed: boolean;
  distanceKm?: number;
  tableId: string;
}

export interface SearchResult {
  hits: SearchHit[];
  needsPostcode?: boolean;
  placeUnknown?: boolean;
}

export type StoreEvent =
  | { type: 'product'; productId: string; tableId: string; product: (Product & { available: number }) | null }
  | { type: 'table'; tableId: string; table: unknown; mode: DisplayMode }
  | { type: 'order'; orderId: string; marketplaceId: string }
  | { type: 'marketplace'; marketplace: Marketplace }
  | { type: 'changed' }
  | { type: 'reset' };
