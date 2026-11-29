import React from 'react';
import type { OrderStatus } from '../core/types';
import { Badge, C } from './kit';

export const STATUS_TEXT: Record<OrderStatus, string> = {
  awaiting_payment: 'Väntar på betalning',
  paid: 'Betald',
  ready_for_pickup: 'Klar att hämta',
  picked_up: 'Hämtad',
  shipped: 'Skickad',
  cancelled: 'Avbruten',
  needs_review: 'Avstämning pågår',
  refunded: 'Återbetald',
};

export function StatusBadge({ status }: { status: OrderStatus; delivery?: 'ship' | 'pickup' }) {
  const color = status === 'cancelled' ? C.offline : status === 'refunded' || status === 'needs_review' ? C.warn
    : status === 'awaiting_payment' ? C.accent : C.ok;
  return <Badge text={STATUS_TEXT[status]} color={color} solid />;
}
