// Säljarens bordsredigerare: skyltfönster (BILD-01..03) och live (LIVE-01..03).
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../../api/client';
import { useAction, useData } from '../../../api/hooks';
import type { Hotspot } from '../../../core/types';
import { CameraStreamer } from '../../../media/CameraStreamer';
import { maskImageUri } from '../../../media/faceMask';
import { HotspotEditor, Rect } from '../../../ui/HotspotEditor';
import { ProductForm } from '../../../ui/ProductForm';
import { Badge, Button, C, Card, ErrorText, H1, H2, Loading, ModeBadge, P, Row, Screen, Segmented, Thumb, imgSource, kr } from '../../../ui/kit';
import { SoldHereButton } from '../../../ui/SoldHereButton';

export default function TableEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: dash, error, loading } = useData<any>(async () => {
    const tables = await api.call<any>('me');
    const sellerRole = tables.roles.find((r: any) => r.role === 'seller');
    if (!sellerRole) throw Object.assign(new Error('Du är inte säljare.'), { code: 'forbidden' });
    // Hitta säljaren som äger bordet
    for (const r of tables.roles.filter((x: any) => x.role === 'seller')) {
      const d = await api.call<any>('sellerDashboard', r.sellerId);
      if (d.tables.some((t: any) => t.id === id)) return d;
    }
    throw Object.assign(new Error('Bordet hittades inte bland dina bord.'), { code: 'not_found' });
  }, [id]);
  if (loading && !dash) return <Screen><Loading /></Screen>;
  if (error || !dash) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const table = dash.tables.find((t: any) => t.id === id);
  const products = dash.products.filter((p: any) => p.tableId === id);
  return <Editor table={table} products={products} />;
}

function Editor({ table, products }: { table: any; products: any[] }) {
  const act = useAction();
  const names = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p.name])), [products]);
  const [pending, setPending] = useState<{ rect: Rect; target: 'showcase' | 'live' } | null>(null);
  const [maskMode, setMaskMode] = useState(false);

  const setMode = (mode: 'live' | 'showcase') => act.run(() => api.call('updateTable', table.id, { mode }));

  return (
    <Screen>
      <Row wrap style={{ justifyContent: 'space-between' }}>
        <View style={{ gap: 4 }}>
          <H1>{table.name}</H1>
          <Row wrap><ModeBadge mode={table.displayMode} closed={!table.open.open} /><Button small kind="ghost" title="Visa som köpare ›" onPress={() => router.push(`/t/${table.id}`)} /></Row>
        </View>
        <Segmented label="Visningsläge" value={table.mode} onChange={setMode} options={[{ value: 'live', label: 'Sänd live' }, { value: 'showcase', label: 'Skyltfönster (bild)' }]} />
      </Row>
      <ErrorText>{act.error}</ErrorText>

      {table.mode === 'showcase' ? (
        <ShowcaseSection table={table} names={names} maskMode={maskMode} setMaskMode={setMaskMode} onDrawn={(rect) => setPending({ rect, target: 'showcase' })} />
      ) : (
        <LiveSection table={table} names={names} onDrawn={(rect) => setPending({ rect, target: 'live' })} />
      )}

      {pending && (
        <LinkProductCard table={table} products={products} rect={pending.rect} target={pending.target} onDone={() => setPending(null)} />
      )}

      <H2>Varor på bordet</H2>
      {products.map((p) => (
        <Card key={p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Thumb image={p.images[0]} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700' }}>{p.name}</Text>
            <P muted style={{ fontSize: 13 }}>{kr(p.price)} · {p.qty} i lager · {p.delivery.pickup ? 'Hämta' : ''}{p.delivery.pickup && p.delivery.ship ? ' + ' : ''}{p.delivery.ship ? 'Frakt' : ''}</P>
          </View>
          <Button small kind="secondary" title="Ändra" onPress={() => router.push(`/sell/product/${p.id}`)} />
          <SoldHereButton product={p} />
        </Card>
      ))}
      {products.length === 0 && <P muted>Rita en ruta runt en vara i bilden för att lägga upp den.</P>}
    </Screen>
  );
}

// ---------------- Skyltfönster ----------------
function ShowcaseSection({ table, names, onDrawn, maskMode, setMaskMode }: { table: any; names: Record<string, string>; onDrawn: (r: Rect) => void; maskMode: boolean; setMaskMode: (b: boolean) => void }) {
  const act = useAction();
  const [status, setStatus] = useState<string | null>(null);
  const draft = table.draft;
  const image = draft?.image ?? table.showcase?.image;
  const hotspots: Hotspot[] = draft ? draft.hotspots : table.showcase?.hotspots ?? [];
  const dirty = !!draft;

  const pick = () => act.run(async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled || !r.assets?.[0]) return;
    setStatus('Maskar ansikten…');
    try {
      const m = await maskImageUri(r.assets[0].uri);
      await api.call('setDraftImage', table.id, { uri: m.uri, width: m.width, height: m.height }, 'ok');
      setStatus(m.faces ? `${m.faces} ansikte${m.faces > 1 ? 'n' : ''} maskerades. Kontrollera förhandsvisningen.` : 'Inga ansikten hittades. Kontrollera förhandsvisningen och lägg till extra mask vid behov.');
    } catch (e: any) {
      setStatus(null);
      throw new Error((e?.message ?? 'Maskningen misslyckades.') + ' Bilden förblir opublicerad.');
    }
  });

  const addMask = (r: Rect) => act.run(async () => {
    if (!image) return;
    const src = imgSource(image);
    const uri = typeof src === 'object' && src?.uri ? src.uri : null;
    if (!uri) throw new Error('Extra mask kan bara läggas på uppladdade bilder.');
    const m = await maskImageUri(uri, [r]);
    await api.call('setDraftImage', table.id, { uri: m.uri, width: m.width, height: m.height }, 'ok');
    setMaskMode(false);
  });

  const remove = (pid: string) => act.run(() => api.call('setDraftHotspots', table.id, hotspots.filter((h) => h.productId !== pid)));

  return (
    <Card style={{ gap: 10 }}>
      <Row wrap style={{ justifyContent: 'space-between' }}>
        <H2>Skyltfönster</H2>
        {table.showcase && <P muted style={{ fontSize: 13 }}>Publicerad version {table.showcase.version}, {new Date(table.showcase.publishedAt).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}</P>}
      </Row>
      <P muted style={{ fontSize: 13 }}>Fotografera bordet eller hyllan. Bilden ansiktsmaskas automatiskt innan den sparas. Ingen kamera eller kamerabehörighet behövs.</P>
      <Row wrap>
        <Button title={image ? 'Byt bild' : 'Ladda upp bild'} busy={act.busy} onPress={pick} />
        {image && <Button kind={maskMode ? 'primary' : 'secondary'} title={maskMode ? 'Rita masken i bilden…' : 'Lägg till extra mask'} onPress={() => setMaskMode(!maskMode)} />}
      </Row>
      {status && <P style={{ color: C.ok }}>{status}</P>}
      {image ? (
        <HotspotEditor source={imgSource(image)} aspect={image.width / image.height} hotspots={maskMode ? [] : hotspots} names={names}
          drawColor={maskMode ? '#9e9e9e' : '#ffeb3b'} onDrawn={maskMode ? addMask : onDrawn} onRemove={remove} />
      ) : null}
      {dirty && (
        <View style={{ gap: 6, backgroundColor: '#fff8e1', padding: 10, borderRadius: 8 }}>
          <P><Text style={{ fontWeight: '700' }}>Förhandsvisning, ej publicerad.</Text> Bild och markeringar publiceras samtidigt.</P>
          <Row wrap>
            <Button title="Publicera skyltfönstret" busy={act.busy} disabled={draft.maskStatus !== 'ok'} onPress={() => act.run(() => api.call('publishShowcase', table.id))} />
          </Row>
          {draft.maskStatus !== 'ok' && <ErrorText>Maskningen misslyckades. Ladda upp bilden igen.</ErrorText>}
        </View>
      )}
      {Platform.OS !== 'web' && <P muted style={{ fontSize: 12 }}>I mobilappen kan bilder ännu inte maskas. Använd webben för att publicera skyltfönster.</P>}
      <ErrorText>{act.error}</ErrorText>
    </Card>
  );
}

// ---------------- Live ----------------
function LiveSection({ table, names, onDrawn }: { table: any; names: Record<string, string>; onDrawn: (r: Rect) => void }) {
  const act = useAction();
  const [pairing, setPairing] = useState<{ code: string; expiresAt: number } | null>(null);
  const [ownToken, setOwnToken] = useState<string | null>(null);
  const [frame, setFrame] = useState<string | null>(null);
  useEffect(() => api.watchFrames(table.id, setFrame), [table.id]);
  const connected = table.displayMode === 'live' || table.displayMode === 'paused';
  const hs: Hotspot[] = table.live.hotspots;
  const origin = typeof window !== 'undefined' && Platform.OS === 'web' ? window.location.origin : '';

  return (
    <Card style={{ gap: 10 }}>
      <H2>Livesändning</H2>
      <Row wrap style={{ gap: 6 }}>
        {connected ? <Badge text={`Kamera ansluten: ${table.live.cameraLabel ?? ''}`} color={C.ok} solid /> : <Badge text="Ingen kamera sänder" color={C.offline} solid />}
        {!table.open.open && <Badge text="Stängt: ingen bild visas för besökare" color={C.danger} />}
      </Row>
      {!ownToken && (
        <Row wrap>
          {Platform.OS === 'web' && <Button title="Använd den här datorns webbkamera" busy={act.busy} onPress={() => act.run(async () => {
            const r = await api.call('connectOwnCamera', table.id, 'Webbkamera');
            setOwnToken(r.token);
          })} />}
          <Button kind="secondary" title="Para en mobilkamera" busy={act.busy} onPress={() => act.run(async () => setPairing(await api.call('createPairingCode', table.id)))} />
          {connected && <Button kind="danger" title="Koppla bort kameran" onPress={() => act.run(async () => { await api.call('disconnectCamera', table.id); setOwnToken(null); })} />}
        </Row>
      )}
      {pairing && !connected && (
        <View style={{ backgroundColor: '#eef6f1', padding: 12, borderRadius: 10, gap: 4 }}>
          <P>Öppna <Text style={{ fontWeight: '700' }}>{origin}/camera</Text> i telefonens webbläsare och ange koden:</P>
          <Text style={{ fontSize: 36, fontWeight: '900', letterSpacing: 6 }}>{pairing.code}</Text>
          <P muted style={{ fontSize: 12 }}>Koden gäller i 10 minuter och kan bara användas en gång. Telefonen får bara sända till det här bordet.</P>
        </View>
      )}
      {ownToken && (
        <View style={{ gap: 6 }}>
          <CameraStreamer token={ownToken} compact onStopped={() => setOwnToken(null)} />
          <Button small kind="danger" title="Stoppa och koppla bort" style={{ alignSelf: 'flex-start' }} onPress={() => act.run(async () => { await api.call('disconnectCamera', table.id); setOwnToken(null); })} />
        </View>
      )}

      <H2>Markeringar i livebilden</H2>
      {!table.live.hotspotsConfirmed && hs.length > 0 && (
        <View style={{ backgroundColor: '#fff8e1', padding: 10, borderRadius: 8, gap: 6 }}>
          <P>Markeringarna är dolda för köpare tills du bekräftar att de stämmer med kamerans vinkel.</P>
          <Button small title="Bekräfta markeringarna" onPress={() => act.run(() => api.call('setLiveHotspots', table.id, hs, true))} style={{ alignSelf: 'flex-start' }} />
        </View>
      )}
      <HotspotEditor source={frame ? { uri: frame } : null} aspect={table.live.aspect || 1.5} hotspots={hs} names={names}
        emptyText={connected ? 'Väntar på bild…' : 'Starta en kamera för att markera varor i livebilden'}
        onDrawn={onDrawn} onRemove={(pid) => act.run(() => api.call('setLiveHotspots', table.id, hs.filter((h) => h.productId !== pid), table.live.hotspotsConfirmed))} />
      <Row wrap>
        <Button small kind="secondary" title="Kameravinkeln har ändrats" onPress={() => act.run(() => api.call('invalidateLiveHotspots', table.id))} />
      </Row>
      <ErrorText>{act.error}</ErrorText>
    </Card>
  );
}

// ---------------- Koppla ruta till vara ----------------
function LinkProductCard({ table, products, rect, target, onDone }: { table: any; products: any[]; rect: Rect; target: 'showcase' | 'live'; onDone: () => void }) {
  const act = useAction();
  const current: Hotspot[] = target === 'showcase' ? (table.draft?.hotspots ?? table.showcase?.hotspots ?? []) : table.live.hotspots;
  const save = (productId: string) => {
    const next = [...current.filter((h) => h.productId !== productId), { productId, ...rect }];
    return target === 'showcase'
      ? api.call('setDraftHotspots', table.id, next)
      : api.call('setLiveHotspots', table.id, next, true);
  };
  return (
    <Card style={{ gap: 10, borderColor: '#f9a825', borderWidth: 2 }}>
      <H2>Vilken vara är det?</H2>
      <P muted style={{ fontSize: 13 }}>AI-förslag på namn och kategori kommer i nästa steg. Skriv in uppgifterna eller välj en befintlig vara.</P>
      {products.length > 0 && (
        <Row wrap>
          {products.map((p) => (
            <Button key={p.id} small kind="secondary" title={p.name} onPress={() => act.run(async () => { await save(p.id); onDone(); })} />
          ))}
        </Row>
      )}
      <ProductForm submitLabel="Skapa vara och markera" busy={act.busy} onCancel={onDone} onSubmit={(input) => act.run(async () => {
        const p = await api.call('createProduct', table.id, { ...input, status: 'published' });
        await save(p.id);
        onDone();
      })} />
      <ErrorText>{act.error}</ErrorText>
    </Card>
  );
}
