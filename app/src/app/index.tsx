// Gemensam söksida (avsnitt 7) och ingångar till enskilda marknadsplatser (WEB-01).
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../api/client';
import { useData } from '../api/hooks';
import type { SearchQuery, SearchResult } from '../core/types';
import { Badge, Button, C, Card, ErrorText, Field, H1, H2, Loading, ModeBadge, P, Row, Screen, Segmented, SellerTypeBadge, Thumb, kr } from '../ui/kit';

type Scope = SearchQuery['scope'];

export default function Home() {
  const params = useLocalSearchParams<{ q?: string; scope?: Scope; mp?: string; place?: string; r?: string; pc?: string; d?: 'all' | 'ship' | 'pickup' }>();
  const [q, setQ] = useState(params.q ?? '');
  const [scope, setScope] = useState<Scope>(params.scope ?? 'sweden');
  const [mp, setMp] = useState(params.mp ?? '');
  const [place, setPlace] = useState(params.place ?? 'Örebro');
  const [radius, setRadius] = useState(params.r ?? '25');
  const [postcode, setPostcode] = useState(params.pc ?? '');
  const [delivery, setDelivery] = useState<'all' | 'ship' | 'pickup'>(params.d ?? 'all');
  const { width } = useWindowDimensions();
  const cols = width > 900 ? 3 : width > 560 ? 2 : 1;

  const mps = useData(() => api.call<any[]>('listMarketplaces'), []);
  useEffect(() => { if (!mp && mps.data?.length) setMp(mps.data[0].id); }, [mps.data, mp]);

  const searched = params.q !== undefined;
  const query: SearchQuery = {
    q: params.q ?? '', scope: params.scope ?? 'sweden', marketplaceId: params.mp, place: params.place,
    radiusKm: Number(params.r ?? 25), postcode: params.pc, delivery: params.d ?? 'all',
  };
  const res = useData<SearchResult | null>(() => (searched ? api.call('search', query) : Promise.resolve(null)), [JSON.stringify(query), searched],
    (e) => e.type === 'product' || e.type === 'table' || e.type === 'marketplace');

  const submit = () => {
    router.setParams({ q, scope, mp, place, r: radius, pc: postcode, d: delivery } as any);
  };

  return (
    <Screen>
      <View style={{ gap: 6, paddingVertical: 8 }}>
        <H1>Hitta fynden på loppisar i hela Sverige</H1>
        <P muted>Sök bland varor på digitala loppisbord. Se dem live eller i skyltfönstret, köp med frakt eller hämta själv.</P>
      </View>
      <Card style={{ gap: 12 }}>
        <Row wrap style={{ alignItems: 'flex-end' }}>
          <Field label="Vad letar du efter?" value={q} onChangeText={setQ} placeholder="t.ex. tomte, lampglas, vinkelslip" style={{ minWidth: 220 }} />
          <Button title="Sök" onPress={submit} style={{ minWidth: 110 }} />
        </Row>
        <Segmented label="Sökområde" value={scope} onChange={setScope} options={[
          { value: 'marketplace', label: 'Denna marknadsplats' }, { value: 'near', label: 'Nära en ort' }, { value: 'sweden', label: 'Hela Sverige' },
        ]} />
        {scope === 'marketplace' && (
          <Row wrap>
            {(mps.data ?? []).map((m) => (
              <Pressable key={m.id} onPress={() => setMp(m.id)} accessibilityRole="radio" accessibilityState={{ selected: mp === m.id }}
                style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1.5, borderColor: mp === m.id ? m.color : C.line, backgroundColor: mp === m.id ? m.color + '18' : '#fff' }}>
                <Text style={{ fontWeight: '700', color: m.color }}>{m.name}</Text>
              </Pressable>
            ))}
          </Row>
        )}
        {scope === 'near' && (
          <Row wrap style={{ alignItems: 'flex-end' }}>
            <Field label="Ort eller postnummer" value={place} onChangeText={setPlace} style={{ minWidth: 180 }} />
            <Field label="Radie (km)" value={radius} onChangeText={setRadius} keyboardType="numeric" style={{ maxWidth: 120, minWidth: 100 }} />
          </Row>
        )}
        {scope === 'sweden' && (
          <View style={{ gap: 4 }}>
            <Field label="Ditt postnummer för leverans" value={postcode} onChangeText={setPostcode} keyboardType="numeric" placeholder="t.ex. 70212" style={{ maxWidth: 260 }} />
            <P muted style={{ fontSize: 13 }}>Hela Sverige visar varor som kan skickas till dig.</P>
          </View>
        )}
        {scope !== 'sweden' && (
          <Segmented label="Leveranssätt" value={delivery} onChange={setDelivery} options={[
            { value: 'all', label: 'Frakt och hämtning' }, { value: 'ship', label: 'Frakt' }, { value: 'pickup', label: 'Hämtning' },
          ]} />
        )}
      </Card>

      {searched && (
        <View style={{ gap: 10 }}>
          {res.loading && !res.data ? <Loading /> : null}
          <ErrorText>{res.error?.message}</ErrorText>
          {res.data?.needsPostcode && <Card><P>Ange ditt postnummer så visar vi varor som kan skickas just till dig.</P></Card>}
          {res.data?.placeUnknown && <Card><P>Vi hittar inte orten. Prova en större ort eller ett postnummer.</P></Card>}
          {res.data && !res.data.needsPostcode && !res.data.placeUnknown && (
            <>
              <H2>{res.data.hits.length} {res.data.hits.length === 1 ? 'träff' : 'träffar'}{params.q ? ` för ”${params.q}”` : ''}</H2>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {res.data.hits.map((h) => (
                  <Card key={h.productId} onPress={() => router.push(`/p/${h.productId}`)} label={`${h.name}, ${kr(h.price)}, ${h.city}`}
                    style={{ width: cols === 1 ? '100%' : `${100 / cols - 1.5}%` as any, flexDirection: 'row', gap: 12 }}>
                    <Thumb image={h.image} size={88} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={{ fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{h.name}</Text>
                      <Text style={{ fontWeight: '800', fontSize: 16, color: C.accent }}>{kr(h.price)}</Text>
                      <P muted style={{ fontSize: 13 }} numberOfLines={1}>{h.city}{h.distanceKm !== undefined ? ` · ${Math.round(h.distanceKm)} km` : ''} · {h.marketplaceName}</P>
                      <Row wrap style={{ gap: 4 }}>
                        <ModeBadge mode={h.mode} closed={h.closed} />
                        {h.delivery.ship && <Badge text="Frakt" color={C.brand} />}
                        {h.delivery.pickup && <Badge text="Hämta" color={C.brand} />}
                        <SellerTypeBadge type={h.sellerType} />
                      </Row>
                    </View>
                  </Card>
                ))}
              </View>
              {res.data.hits.length === 0 && <P muted>Inga varor matchade. Prova ett annat ord eller ett större område.</P>}
            </>
          )}
        </View>
      )}

      <H2 style={{ marginTop: 12 }}>Marknadsplatser</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {(mps.data ?? []).map((m) => (
          <Card key={m.id} onPress={() => router.push(`/m/${m.slug}`)} label={m.name} style={{ minWidth: 260, flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '900', fontSize: 22 }}>{m.logo}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>{m.name}</Text>
              <P muted style={{ fontSize: 13 }}>{m.sellerCount} säljare · {m.openNow ? 'Öppet nu' : 'Stängt just nu'}</P>
            </View>
          </Card>
        ))}
      </View>
      <Row wrap style={{ marginTop: 8 }}>
        <Button kind="secondary" small title="Använd den här telefonen som kamera" onPress={() => router.push('/camera')} />
      </Row>
    </Screen>
  );
}
