// Simulerad betalpartner. I produktion ersätts sidan av partnerns kassa
// (t.ex. Swish/kort via betalleverantör) och bekräftelsen kommer via webhook.
import React from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useAction, useData, useNow } from '../../api/hooks';
import { Button, C, Card, ErrorText, H1, Loading, P, Row, Screen, kr } from '../../ui/kit';

export default function PayPage() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { data, error, loading } = useData<any>(() => api.call('getOrder', orderId), [orderId], (e) => e.type === 'order' && e.orderId === orderId);
  const now = useNow();
  const act = useAction();
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const o = data.order;
  const left = Math.max(0, o.reservationExpiresAt - now);
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);

  const send = (result: 'success' | 'failed', twice = false) => act.run(async () => {
    const eventId = 'evt_' + Math.random().toString(36).slice(2);
    await api.call('paymentWebhook', { eventId, paymentId: o.paymentId, result });
    if (twice) await api.call('paymentWebhook', { eventId: eventId + 'b', paymentId: o.paymentId, result });
    router.replace(`/orders/${o.id}`);
  });

  if (o.status !== 'awaiting_payment') {
    return <Screen><H1>Betalningen är avslutad</H1><Button title="Visa ordern" onPress={() => router.replace(`/orders/${o.id}`)} /></Screen>;
  }
  return (
    <Screen>
      <View style={{ maxWidth: 460, width: '100%', alignSelf: 'center', gap: 12 }}>
        <Card style={{ gap: 12, borderColor: '#7a5af8', borderWidth: 2 }}>
          <Text style={{ fontWeight: '900', color: '#7a5af8' }}>TESTBETALNING · simulerad betalpartner</Text>
          <H1>{kr(o.total)}</H1>
          <P>till {data.marketplace.name} för order {o.number}</P>
          <P muted>Reservationen gäller i {mm}:{String(ss).padStart(2, '0')}</P>
          <ErrorText>{act.error}</ErrorText>
          <Button title="Godkänn betalning" busy={act.busy} disabled={left <= 0} onPress={() => send('success')} />
          <Button kind="secondary" title="Avbryt betalningen" disabled={act.busy} onPress={() => send('failed')} />
          <Row wrap>
            <Button small kind="ghost" title="Test: dubbelt betalbesked" onPress={() => send('success', true)} />
          </Row>
        </Card>
        <P muted style={{ fontSize: 12, color: C.sub }}>Inga kortuppgifter hanteras av InstantView. Ordern blir betald först när betalpartnern bekräftat.</P>
      </View>
    </Screen>
  );
}
