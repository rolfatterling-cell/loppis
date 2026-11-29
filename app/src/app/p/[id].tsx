// Produktkort (LIVE-04, BILD-02). Pris och status uppdateras i realtid (LIVE-05).
import React, { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useData } from '../../api/hooks';
import { formatWhen } from '../../core/hours';
import { Badge, Button, C, Card, ErrorText, H1, Loading, ModeBadge, P, Row, Screen, SellerTypeBadge, Thumb, imgSource, kr } from '../../ui/kit';

export default function ProductPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading } = useData<any>(() => api.call('getProduct', id), [id],
    (e) => (e.type === 'product' && e.productId === id) || e.type === 'table' || e.type === 'marketplace');
  const [imgIdx, setImgIdx] = useState(0);
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText><Button kind="secondary" title="Till sökningen" onPress={() => router.push('/')} /></Screen>;
  const { product: p, seller, marketplace: m, table, open, shipping } = data;
  const sold = p.qty <= 0;
  const reserved = !sold && p.available <= 0;
  const closed = !open.open;
  const img = p.images[imgIdx] ?? p.images[0];
  const shipWhy = !p.delivery.ship ? 'Säljaren skickar inte den här varan, den kan bara hämtas.'
    : !m.shippingEnabled ? 'Marknadsplatsen erbjuder inte frakt.' : null;
  const pickupWhy = !p.delivery.pickup ? 'Varan kan inte hämtas, bara skickas.' : null;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
        <View style={{ flexBasis: 340, flexGrow: 1, gap: 8 }}>
          {img ? <Image source={imgSource(img)} accessibilityLabel={p.name} style={{ width: '100%', aspectRatio: img.width / img.height, borderRadius: 12, backgroundColor: '#eee' }} /> : null}
          {p.images.length > 1 && (
            <Row wrap>{p.images.map((im: any, i: number) => (
              <Text key={i} onPress={() => setImgIdx(i)} accessibilityRole="button" accessibilityLabel={`Bild ${i + 1}`}><Thumb image={im} size={56} style={{ borderWidth: 2, borderColor: i === imgIdx ? C.brand : 'transparent' }} /></Text>
            ))}</Row>
          )}
        </View>
        <View style={{ flexBasis: 320, flexGrow: 1, gap: 10 }}>
          <H1>{p.name}</H1>
          <Row wrap>
            <Text style={{ fontSize: 26, fontWeight: '900', color: C.accent }}>{kr(p.price)}</Text>
            {sold ? <Badge text="Såld" color={C.danger} solid /> : reserved ? <Badge text="Reserverad just nu" color={C.warn} solid /> : <Badge text={`${p.available} i lager`} color={C.ok} />}
          </Row>
          <Row wrap style={{ gap: 6 }}>
            <SellerTypeBadge type={seller.type} />
            <ModeBadge mode={table.mode === 'showcase' ? 'showcase' : data.mode} closed={closed} />
            <Badge text={p.condition} />
            <Badge text={p.category} />
          </Row>
          {p.description ? <P>{p.description}</P> : null}
          <Card style={{ gap: 4 }}>
            <P><Text style={{ fontWeight: '700' }}>{seller.name}</Text>, {seller.city} · {m.name}</P>
            <P muted style={{ fontSize: 13 }}>Hämtning: {p.delivery.pickup ? seller.pickupHours + ' (exakt adress visas efter bekräftad beställning)' : 'nej'}</P>
            <P muted style={{ fontSize: 13 }}>Frakt: {shipping.enabled ? `${kr(shipping.price)}${shipping.shipsTo === 'all' ? ' i hela Sverige' : ' inom säljarens område'}` : 'nej'}</P>
          </Card>
          {closed && <P style={{ color: C.sub }}>Stängt just nu.{open.next ? ` Öppnar ${formatWhen(open.next.at, open.tz)}.` : ''}</P>}
          <Row wrap>
            <Button title="Köp med frakt" disabled={sold || reserved || closed || !!shipWhy} onPress={() => router.push({ pathname: '/checkout/[id]', params: { id: p.id, delivery: 'ship' } })} />
            <Button title="Hämta själv" disabled={sold || reserved || closed || !!pickupWhy} onPress={() => router.push({ pathname: '/checkout/[id]', params: { id: p.id, delivery: 'pickup' } })} />
          </Row>
          {shipWhy && <P muted style={{ fontSize: 13 }}>{shipWhy}</P>}
          {pickupWhy && <P muted style={{ fontSize: 13 }}>{pickupWhy}</P>}
          <Button kind="ghost" title="Visa var den står på bordet ›" onPress={() => router.push(`/t/${table.id}`)} style={{ alignSelf: 'flex-start' }} />
        </View>
      </View>
    </Screen>
  );
}
