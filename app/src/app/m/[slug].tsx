// En enskild marknadsplats: profil, öppettider och dess loppisbord.
import React from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useData } from '../../api/hooks';
import { formatWhen } from '../../core/hours';
import { imgSource, Button, C, Card, ErrorText, H1, H2, Loading, ModeBadge, P, Row, Screen, SellerTypeBadge } from '../../ui/kit';
import { Image } from 'react-native';

export default function MarketplacePage() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { data, error, loading } = useData<any>(() => api.call('getMarketplace', slug), [slug]);
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const m = data.marketplace;
  return (
    <Screen>
      <Row style={{ gap: 14 }}>
        <View style={{ width: 60, height: 60, borderRadius: 14, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 28 }}>{m.logo}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <H1>{m.name}</H1>
          <P muted>
            {data.open.open ? 'Digitalt öppet nu' : 'Digitalt stängt'}
            {data.open.next ? ` · ${data.open.next.opens ? 'Öppnar' : 'Stänger'} ${formatWhen(data.open.next.at, data.open.tz)}` : ''}
          </P>
        </View>
      </Row>
      <Row wrap>
        <Button small kind="secondary" title={`Sök på ${m.name}`} onPress={() => router.push({ pathname: '/', params: { q: '', scope: 'marketplace', mp: m.id } })} />
        <Button small kind="secondary" title="Bli säljare här" onPress={() => router.push({ pathname: '/sell', params: { join: m.id } })} />
      </Row>
      <H2>Loppisbord</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {data.tables.map((t: any) => (
          <Card key={t.id} onPress={() => router.push(`/t/${t.id}`)} label={`${t.name} hos ${t.sellerName}`} style={{ width: 320, flexGrow: 1, maxWidth: 520 }}>
            {t.showcase ? (
              <Image source={imgSource(t.showcase.image)} style={{ width: '100%', aspectRatio: t.showcase.image.width / t.showcase.image.height, borderRadius: 8 }} />
            ) : <View style={{ width: '100%', aspectRatio: 1.5, borderRadius: 8, backgroundColor: '#333', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff' }}>Livebord</Text></View>}
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '800', fontSize: 16, flex: 1 }}>{t.name}</Text>
              <ModeBadge mode={t.displayMode} closed={!t.open.open} />
            </Row>
            <Row wrap style={{ gap: 6 }}>
              <P muted style={{ fontSize: 13 }}>{t.sellerName} · {t.city} · {t.department} · {t.productCount} varor</P>
              <SellerTypeBadge type={t.sellerType} />
            </Row>
          </Card>
        ))}
        {data.tables.length === 0 && <P muted>Inga bord ännu.</P>}
      </View>
      <P muted style={{ fontSize: 12, color: C.sub }}>Drivs av {m.tenantName}.</P>
    </Screen>
  );
}
