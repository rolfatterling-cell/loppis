// Säljarens loppisbord: live eller skyltfönster, plus en textbaserad
// produktlista som fungerar med tangentbord och skärmläsare (APP-01).
import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api, getActor } from '../../api/client';
import { useData } from '../../api/hooks';
import { formatWhen } from '../../core/hours';
import { SceneView, SceneProduct } from '../../ui/SceneView';
import { Badge, Button, C, Card, ErrorText, H1, H2, Loading, ModeBadge, P, Row, Screen, SellerTypeBadge, Thumb, imgSource, kr } from '../../ui/kit';

export default function TablePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading } = useData<any>(() => api.call('getTable', id), [id],
    (e) => (e.type === 'table' && e.tableId === id) || (e.type === 'product' && e.tableId === id) || e.type === 'marketplace');
  const [frame, setFrame] = useState<string | null>(null);
  const [fav, setFav] = useState<boolean | null>(null);

  const isLiveTable = data?.table.mode === 'live';
  useEffect(() => {
    if (!isLiveTable) return;
    return api.watchFrames(id, setFrame);
  }, [id, isLiveTable]);
  useEffect(() => { if (data?.mode !== 'live') setFrame(null); }, [data?.mode]);
  useEffect(() => {
    if (!getActor() || !data) return;
    api.call<string[]>('myFavorites').then((f) => setFav(f.includes(data.seller.id))).catch(() => {});
  }, [data?.seller.id]);

  const products: Record<string, SceneProduct> = useMemo(() => {
    const r: Record<string, SceneProduct> = {};
    for (const p of data?.products ?? []) r[p.id] = p;
    return r;
  }, [data]);

  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;

  const { table, seller, marketplace: m, open } = data;
  const closed = !open.open;
  const nextTxt = open.next ? `${open.next.opens ? 'Öppnar' : 'Stänger'} ${formatWhen(open.next.at, open.tz)}` : '';
  const go = (pid: string, delivery?: 'ship' | 'pickup') =>
    delivery ? router.push({ pathname: '/checkout/[id]', params: { id: pid, delivery } }) : router.push(`/p/${pid}`);

  let source: any = null, aspect = 1.5, hotspots = [] as any[], overlay: { title: string; text?: string } | null = null, label = '';
  if (data.closedMessage) {
    overlay = { title: data.closedMessage, text: nextTxt };
    if (table.showcase) { source = imgSource(table.showcase.image); aspect = table.showcase.image.width / table.showcase.image.height; }
  } else if (table.mode === 'live' && !closed) {
    aspect = table.live.aspect || 1.5;
    if (data.mode === 'live') {
      source = frame ? { uri: frame } : null;
      hotspots = table.live.hotspots;
      if (!frame) overlay = { title: 'Ansluter till sändningen…' };
      else if (!table.live.hotspotsConfirmed) label = 'Säljaren bekräftar markeringarna. Använd produktlistan under tiden.';
    } else if (data.mode === 'paused') {
      overlay = { title: 'Bild tillfälligt pausad', text: 'Bilden visas igen så snart ansiktsmaskningen fungerar.' };
    } else {
      overlay = { title: 'Sändning offline', text: 'Varorna kan fortfarande köpas via listan nedan.' };
      if (table.showcase) { source = imgSource(table.showcase.image); aspect = table.showcase.image.width / table.showcase.image.height; }
    }
  } else if (table.showcase) {
    source = imgSource(table.showcase.image);
    aspect = table.showcase.image.width / table.showcase.image.height;
    hotspots = table.showcase.hotspots;
  } else {
    overlay = { title: 'Säljaren har inte publicerat någon bild ännu' };
  }

  return (
    <Screen>
      <Row wrap style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
          <H1>{table.name}</H1>
          <Row wrap style={{ gap: 6 }}>
            <P muted>{seller.name} · {seller.city} · </P>
            <Text accessibilityRole="link" onPress={() => router.push(`/m/${m.slug}`)} style={{ color: m.color, fontWeight: '700' }}>{m.name}</Text>
            <SellerTypeBadge type={seller.type} />
          </Row>
        </View>
        <Row wrap>
          <ModeBadge mode={table.mode === 'showcase' || closed ? 'showcase' : data.mode} closed={closed} />
          {fav !== null && (
            <Button small kind="secondary" title={fav ? '★ Följer' : '☆ Följ säljaren'} onPress={async () => setFav(await api.call('toggleFavorite', seller.id))} />
          )}
        </Row>
      </Row>
      {(table.mode === 'showcase' || closed) && table.showcase && !data.closedMessage && (
        <P muted style={{ fontSize: 13 }}>Skyltfönster, bilden uppdaterad {new Date(table.showcase.publishedAt).toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' })}</P>
      )}
      {closed && !data.closedMessage && <Card style={{ backgroundColor: '#f2f2f2' }}><P>Stängt just nu. {nextTxt}. Du kan titta men inte köpa förrän det öppnar.</P></Card>}
      <SceneView source={source} aspect={aspect} hotspots={hotspots} products={products} overlay={overlay}
        shippingEnabled={m.shippingEnabled} disabledReason={closed ? 'Stängt just nu' : null}
        onInfo={(pid) => go(pid)} onBuy={(pid) => go(pid, 'ship')} onPickup={(pid) => go(pid, 'pickup')} />
      {label ? <P muted>{label}</P> : <P muted style={{ fontSize: 13 }}>Peka på en vara för namn och pris, eller tryck för Info, Köp och Hämta.</P>}

      <H2>Varor på bordet</H2>
      <View style={{ gap: 8 }} accessibilityRole="list">
        {(data.products as any[]).map((p) => {
          const sold = p.qty <= 0;
          const reserved = !sold && p.available <= 0;
          return (
            <Card key={p.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Thumb image={p.images[0]} size={64} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '800', fontSize: 16 }}>{p.name}</Text>
                <Row wrap style={{ gap: 6 }}>
                  <Text style={{ fontWeight: '800', color: C.accent }}>{kr(p.price)}</Text>
                  {sold ? <Badge text="Såld" color={C.danger} solid /> : reserved ? <Badge text="Reserverad" color={C.warn} solid /> : <P muted style={{ fontSize: 13 }}>{p.available} st</P>}
                </Row>
              </View>
              <Row wrap style={{ gap: 6, justifyContent: 'flex-end', maxWidth: 260 }}>
                <Button small kind="secondary" title="Info" label={`Info om ${p.name}`} onPress={() => go(p.id)} />
                <Button small title="Köp" label={`Köp ${p.name} med hemleverans`} disabled={sold || reserved || closed || !p.delivery.ship || !m.shippingEnabled} onPress={() => go(p.id, 'ship')} />
                <Button small title="Hämta" label={`Hämta ${p.name} själv`} disabled={sold || reserved || closed || !p.delivery.pickup} onPress={() => go(p.id, 'pickup')} />
              </Row>
            </Card>
          );
        })}
        {data.products.length === 0 && <P muted>Inga varor att visa.</P>}
      </View>
    </Screen>
  );
}
