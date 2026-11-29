// Kassa (ORD-01, ORD-04, ORD-05): allt visas innan betalning och varan reserveras.
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useAction, useActorId, useData } from '../../api/hooks';
import { isValidPostcode, shipsToPostcode } from '../../core/geo';
import { RESERVATION_MS, TERMS_VERSION } from '../../core/store';
import { Button, C, Card, Divider, ErrorText, Field, H1, Loading, P, Row, Screen, Segmented, Thumb, kr } from '../../ui/kit';

export default function Checkout() {
  const { id, delivery: d0 } = useLocalSearchParams<{ id: string; delivery?: 'ship' | 'pickup' }>();
  const actor = useActorId();
  const [delivery, setDelivery] = useState<'ship' | 'pickup'>(d0 === 'ship' ? 'ship' : 'pickup');
  const [postcode, setPostcode] = useState('');
  const [address, setAddress] = useState('');
  const { data, error, loading } = useData<any>(() => api.call('getProduct', id), [id], (e) => e.type === 'product' && e.productId === id);
  const act = useAction();

  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const { product: p, seller, marketplace: m, shipping } = data;

  if (!actor) {
    return (
      <Screen>
        <H1>Logga in för att handla</H1>
        <P>Du behöver ett konto för att betala och följa din order.</P>
        <Button title="Logga in" onPress={() => router.push({ pathname: '/login', params: { next: `/checkout/${id}?delivery=${delivery}` } })} />
      </Screen>
    );
  }

  const canShip = shipping.enabled;
  const shipCost = delivery === 'ship' ? shipping.price : 0;
  const pcOk = delivery !== 'ship' || (isValidPostcode(postcode) && shipsToPostcode(shipping.shipsTo, postcode));
  const total = p.price + shipCost;

  const pay = () => act.run(async () => {
    const o = await api.call('checkout', { productId: p.id, delivery, postcode, address });
    await api.call('startPayment', o.id);
    router.replace(`/pay/${o.id}`);
  });

  return (
    <Screen>
      <H1>Kassa</H1>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Thumb image={p.images[0]} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '800', fontSize: 16 }}>{p.name}</Text>
          <P muted style={{ fontSize: 13 }}>Säljare: {seller.name} ({seller.type === 'private' ? 'privatperson' : 'företag'}) · {m.name}</P>
        </View>
        <Text style={{ fontWeight: '800' }}>{kr(p.price)}</Text>
      </Card>
      <Segmented label="Leveranssätt" value={delivery} onChange={setDelivery} options={[
        ...(p.delivery.pickup ? [{ value: 'pickup' as const, label: 'Hämta själv' }] : []),
        ...(canShip ? [{ value: 'ship' as const, label: 'Hemleverans' }] : []),
      ]} />
      {delivery === 'pickup' ? (
        <Card>
          <P><Text style={{ fontWeight: '700' }}>Utlämning:</Text> {seller.name}, {seller.city}</P>
          <P muted>Hämttider: {seller.pickupHours}. Sista hämtdag 7 dagar efter klarbesked.</P>
          <P muted style={{ fontSize: 13 }}>Exakt adress och utlämningskod får du när säljaren har plockat varan.</P>
        </Card>
      ) : (
        <Card style={{ gap: 10 }}>
          <Row wrap>
            <Field label="Postnummer" value={postcode} onChangeText={setPostcode} keyboardType="numeric" placeholder="70212" style={{ maxWidth: 160 }} />
            <Field label="Leveransadress" value={address} onChangeText={setAddress} placeholder="Gata, nummer, ort" style={{ minWidth: 220 }} />
          </Row>
          {postcode.length >= 5 && !pcOk && <ErrorText>{isValidPostcode(postcode) ? 'Säljaren skickar inte till det postnumret.' : 'Ogiltigt postnummer.'}</ErrorText>}
        </Card>
      )}
      <Card style={{ gap: 4 }}>
        <Row style={{ justifyContent: 'space-between' }}><P>Vara</P><P>{kr(p.price)}</P></Row>
        <Row style={{ justifyContent: 'space-between' }}><P>Frakt</P><P>{kr(shipCost)}</P></Row>
        <Row style={{ justifyContent: 'space-between' }}><P>Rabatt</P><P>{kr(0)}</P></Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '900', fontSize: 18 }}>Totalt</Text><Text style={{ fontWeight: '900', fontSize: 18 }}>{kr(total)}</Text></Row>
      </Card>
      <P muted style={{ fontSize: 13 }}>Varan reserveras i {RESERVATION_MS / 60000} minuter medan du betalar. Genom att gå vidare godkänner du köpvillkoren (version {TERMS_VERSION}).</P>
      <ErrorText>{act.error}</ErrorText>
      <Button title={`Reservera och betala ${kr(total)}`} busy={act.busy} disabled={!pcOk || (delivery === 'ship' && address.trim().length < 5) || p.available <= 0} onPress={pay} />
      {p.available <= 0 && <P style={{ color: C.danger }}>Varan är inte tillgänglig just nu.</P>}
    </Screen>
  );
}
