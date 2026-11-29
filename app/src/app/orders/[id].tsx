// Köparens order: kvitto, utlämningskod, spårning och retur (ORD-04..06).
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useAction, useData } from '../../api/hooks';
import { Button, C, Card, Divider, ErrorText, Field, H1, H2, Loading, P, Row, Screen, kr } from '../../ui/kit';
import { StatusBadge } from '../../ui/orderStatus';

export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading } = useData<any>(() => api.call('getOrder', id), [id], (e) => e.type === 'order' && e.orderId === id);
  const [reason, setReason] = useState('');
  const act = useAction();
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const o = data.order;
  const flow = o.delivery === 'pickup' ? ['paid', 'ready_for_pickup', 'picked_up'] : ['paid', 'shipped'];
  const flowText: Record<string, string> = { paid: 'Betald', ready_for_pickup: 'Klar att hämta', picked_up: 'Hämtad', shipped: 'Skickad' };
  const step = flow.indexOf(o.status);

  return (
    <Screen>
      <Row wrap style={{ justifyContent: 'space-between' }}>
        <H1>Order {o.number}</H1>
        <StatusBadge status={o.status} />
      </Row>
      {o.status === 'awaiting_payment' && (
        <Row wrap>
          <Button title="Fortsätt till betalning" onPress={() => router.push(`/pay/${o.id}`)} />
          <Button kind="secondary" title="Avbryt köpet" onPress={() => act.run(() => api.call('cancelOrder', o.id))} />
        </Row>
      )}
      {step >= 0 && (
        <Row wrap style={{ gap: 4 }}>
          {flow.map((f, i) => (
            <View key={f} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: i <= step ? C.ok : '#e6e6e6' }}>
              <Text style={{ color: i <= step ? '#fff' : '#666', fontWeight: '700', fontSize: 13 }}>{i + 1}. {flowText[f]}</Text>
            </View>
          ))}
        </Row>
      )}
      {o.status === 'ready_for_pickup' && data.pickupCode && (
        <Card style={{ borderColor: C.ok, borderWidth: 2, alignItems: 'center' }}>
          <P>Visa koden vid utlämningen</P>
          <Text accessibilityLabel={`Utlämningskod ${data.pickupCode.split('').join(' ')}`} style={{ fontSize: 40, fontWeight: '900', letterSpacing: 8 }}>{data.pickupCode}</Text>
        </Card>
      )}
      {data.pickupAddress && (
        <Card>
          <P><Text style={{ fontWeight: '700' }}>Hämtas hos:</Text> {data.seller.name}, {data.pickupAddress}</P>
          <P muted>Öppettider för hämtning: {data.pickupHours}</P>
        </Card>
      )}
      {o.tracking && <Card><P><Text style={{ fontWeight: '700' }}>Spårning:</Text> {o.carrier} {o.tracking}</P></Card>}

      <Card style={{ gap: 4 }}>
        <H2>Kvitto</H2>
        <P muted style={{ fontSize: 13 }}>Avsändare: {data.marketplace.name} · Säljare: {data.seller.name}</P>
        {o.lines.map((l: any) => <Row key={l.productId} style={{ justifyContent: 'space-between' }}><P>{l.qty} × {l.name}</P><P>{kr(l.price * l.qty)}</P></Row>)}
        <Row style={{ justifyContent: 'space-between' }}><P>Frakt</P><P>{kr(o.shippingCost)}</P></Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '900' }}>Totalt</Text><Text style={{ fontWeight: '900' }}>{kr(o.total)}</Text></Row>
        {o.refundedAmount > 0 && <Row style={{ justifyContent: 'space-between' }}><P style={{ color: C.warn }}>Återbetalt</P><P style={{ color: C.warn }}>−{kr(o.refundedAmount)}</P></Row>}
        <P muted style={{ fontSize: 12 }}>Köpvillkor version {o.termsVersion}</P>
      </Card>

      <H2>Händelser</H2>
      {o.history.slice().reverse().map((h: any, i: number) => (
        <P key={i} style={{ fontSize: 14 }}><Text style={{ color: C.sub }}>{new Date(h.at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}</Text>  {h.text}</P>
      ))}

      {['paid', 'picked_up', 'shipped', 'ready_for_pickup'].includes(o.status) && !o.returnCase && (
        <Card style={{ gap: 8 }}>
          <H2>Retur eller reklamation</H2>
          <Field label="Beskriv vad som är fel" value={reason} onChangeText={setReason} multiline />
          <Button kind="secondary" title="Öppna ärende" busy={act.busy} onPress={() => act.run(() => api.call('openReturn', o.id, reason))} />
        </Card>
      )}
      {o.returnCase && (
        <Card>
          <P><Text style={{ fontWeight: '700' }}>Returärende:</Text> {o.returnCase.reason}</P>
          <P muted>{o.returnCase.decision ? (o.returnCase.decision === 'approved' ? `Godkänt, ${kr(o.returnCase.amount)} återbetalas.` : 'Avslaget.') : 'Väntar på beslut från säljaren.'}</P>
        </Card>
      )}
      <ErrorText>{act.error}</ErrorText>
    </Screen>
  );
}
