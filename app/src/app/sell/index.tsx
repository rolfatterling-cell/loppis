// Säljarens arbetsyta: bord, varor, order, avräkning och inställningar.
import React, { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useAction, useActorId, useData, useMe } from '../../api/hooks';
import { formatWhen } from '../../core/hours';
import { Badge, Button, C, Card, Divider, ErrorText, Field, H1, H2, Loading, ModeBadge, P, Row, Screen, Segmented, Thumb, kr } from '../../ui/kit';
import { StatusBadge } from '../../ui/orderStatus';
import { SoldHereButton } from '../../ui/SoldHereButton';

export default function SellHome() {
  const actor = useActorId();
  const me = useMe();
  const { join } = useLocalSearchParams<{ join?: string }>();
  const sellerRoles = (me?.roles ?? []).filter((r) => r.role === 'seller') as { sellerId: string; marketplaceId: string }[];
  const [sellerId, setSellerId] = useState<string | null>(null);
  useEffect(() => { if (!sellerId && sellerRoles.length) setSellerId(sellerRoles[0].sellerId); }, [sellerRoles.length]); // eslint-disable-line

  if (!actor) return <Screen><H1>Sälj</H1><P>Logga in för att sälja.</P><Button title="Logga in" onPress={() => router.push({ pathname: '/login', params: { next: '/sell' } })} /></Screen>;
  if (!me) return <Screen><Loading /></Screen>;
  if (!sellerRoles.length || join) return <JoinForm preselect={join} />;
  if (!sellerId) return <Screen><Loading /></Screen>;
  return <Dashboard sellerId={sellerId} />;
}

function JoinForm({ preselect }: { preselect?: string }) {
  const mps = useData<any[]>(() => api.call('listMarketplaces'), []);
  const [mp, setMp] = useState(preselect ?? '');
  const [name, setName] = useState('');
  const [city, setCity] = useState('Örebro');
  const [type, setType] = useState<'private' | 'business'>('private');
  const [addr, setAddr] = useState('');
  const act = useAction();
  useEffect(() => { if (!mp && mps.data?.length) setMp(mps.data[0].id); }, [mps.data]); // eslint-disable-line
  return (
    <Screen>
      <H1>Börja sälja</H1>
      <P muted>Privatpersoner behöver inget företagsnamn eller organisationsnummer.</P>
      <Card style={{ gap: 10 }}>
        <Segmented label="Marknadsplats" value={mp} onChange={setMp} options={(mps.data ?? []).map((m) => ({ value: m.id, label: m.name }))} />
        <Segmented label="Säljartyp" value={type} onChange={setType} options={[{ value: 'private', label: 'Privatperson' }, { value: 'business', label: 'Företag' }]} />
        <Field label="Namn som visas för köpare" value={name} onChangeText={setName} placeholder="t.ex. Lisas loppis" />
        <Field label="Ort" value={city} onChangeText={setCity} />
        <Field label="Hämtadress (visas bara för köpare efter beställning)" value={addr} onChangeText={setAddr} />
        <ErrorText>{act.error}</ErrorText>
        <Button title="Skapa mitt säljkonto" busy={act.busy} disabled={!name.trim() || !mp} onPress={() => act.run(async () => {
          await api.call('joinAsSeller', mp, { name, city, type, pickupAddress: addr });
          router.replace('/sell');
        })} />
      </Card>
    </Screen>
  );
}

function Dashboard({ sellerId }: { sellerId: string }) {
  const { data, error, loading } = useData<any>(() => api.call('sellerDashboard', sellerId), [sellerId]);
  const [tab, setTab] = useState<'tables' | 'orders' | 'money' | 'settings'>('tables');
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const todo = data.orders.filter((o: any) => ['paid', 'ready_for_pickup'].includes(o.status) || (o.returnCase && !o.returnCase.decision)).length;
  return (
    <Screen>
      <Row wrap style={{ justifyContent: 'space-between' }}>
        <View>
          <H1>{data.seller.name}</H1>
          <P muted>{data.marketplace.name} · {data.seller.type === 'private' ? 'Privatsäljare' : 'Företag'} · {data.seller.city}</P>
        </View>
      </Row>
      <Segmented value={tab} onChange={setTab} label="Flikar" options={[
        { value: 'tables', label: 'Bord och varor' }, { value: 'orders', label: `Order${todo ? ` (${todo})` : ''}` },
        { value: 'money', label: 'Avräkning' }, { value: 'settings', label: 'Inställningar' },
      ]} />
      {tab === 'tables' && <Tables data={data} sellerId={sellerId} />}
      {tab === 'orders' && <Orders orders={data.orders} />}
      {tab === 'money' && <Money data={data} />}
      {tab === 'settings' && <Settings data={data} />}
    </Screen>
  );
}

function Tables({ data, sellerId }: { data: any; sellerId: string }) {
  const [name, setName] = useState('');
  const act = useAction();
  const create = (mode: 'live' | 'showcase') => act.run(async () => {
    const t = await api.call('createTable', sellerId, { name: name || 'Mitt bord', mode });
    router.push(`/sell/table/${t.id}`);
  });
  return (
    <View style={{ gap: 10 }}>
      {data.tables.map((t: any) => (
        <Card key={t.id} onPress={() => router.push(`/sell/table/${t.id}`)} label={`Redigera ${t.name}`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Thumb image={t.showcase?.image} size={72} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>{t.name}</Text>
            <Row wrap style={{ gap: 6 }}>
              <ModeBadge mode={t.displayMode} closed={!t.open.open} />
              <P muted style={{ fontSize: 13 }}>{data.products.filter((p: any) => p.tableId === t.id).length} varor</P>
            </Row>
          </View>
          <Text style={{ fontSize: 22, color: C.sub }}>›</Text>
        </Card>
      ))}
      <Card style={{ gap: 10 }}>
        <H2>Nytt bord</H2>
        <Field label="Namn på bordet" value={name} onChangeText={setName} placeholder="t.ex. Reahyllan" />
        <P muted style={{ fontSize: 13 }}>Hur ska bordet visas? Du kan byta senare utan att varor eller order påverkas.</P>
        <Row wrap>
          <Button title="Sänd live" busy={act.busy} onPress={() => create('live')} />
          <Button kind="secondary" title="Ladda upp bild" busy={act.busy} onPress={() => create('showcase')} />
        </Row>
        <ErrorText>{act.error}</ErrorText>
      </Card>
      <H2>Alla varor</H2>
      {data.products.map((p: any) => (
        <Card key={p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <Thumb image={p.images[0]} size={48} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '700' }}>{p.name}</Text>
            <P muted style={{ fontSize: 13 }}>{kr(p.price)} · {p.qty} i lager{p.available < p.qty ? ` (${p.qty - p.available} reserverad)` : ''} · {p.status === 'published' ? 'Publicerad' : p.status === 'draft' ? 'Utkast' : 'Avpublicerad'}</P>
          </View>
          <Button small kind="secondary" title="Ändra" onPress={() => router.push(`/sell/product/${p.id}`)} />
          <SoldHereButton product={p} />
        </Card>
      ))}
    </View>
  );
}

function Orders({ orders }: { orders: any[] }) {
  if (!orders.length) return <P muted>Inga order ännu.</P>;
  return <View style={{ gap: 10 }}>{orders.map((o) => <SellerOrder key={o.id} o={o} />)}</View>;
}

function SellerOrder({ o }: { o: any }) {
  const [code, setCode] = useState('');
  const [carrier, setCarrier] = useState('PostNord');
  const [tracking, setTracking] = useState('');
  const [amount, setAmount] = useState(String(o.total - o.refundedAmount));
  const [relist, setRelist] = useState(true);
  const act = useAction();
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontWeight: '800', flex: 1 }}>#{o.number} · {o.lines.map((l: any) => l.name).join(', ')}</Text>
        <StatusBadge status={o.status} />
      </Row>
      <P muted style={{ fontSize: 13 }}>
        {o.buyerName} · {o.delivery === 'pickup' ? 'Hämtas' : `Skickas till ${o.postcode} ${o.address ?? ''}`} · {kr(o.total)} · {new Date(o.createdAt).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}
      </P>
      {o.status === 'paid' && o.delivery === 'pickup' && (
        <Button small title="Plockad, skicka klarbesked" busy={act.busy} onPress={() => act.run(() => api.call('markReady', o.id))} style={{ alignSelf: 'flex-start' }} />
      )}
      {o.status === 'ready_for_pickup' && (
        <Row wrap style={{ alignItems: 'flex-end' }}>
          <Field label="Köparens utlämningskod" value={code} onChangeText={setCode} keyboardType="numeric" style={{ maxWidth: 200 }} />
          <Button small title="Lämna ut" busy={act.busy} onPress={() => act.run(() => api.call('handOver', o.id, code))} />
        </Row>
      )}
      {o.status === 'paid' && o.delivery === 'ship' && (
        <Row wrap style={{ alignItems: 'flex-end' }}>
          <Field label="Transportör" value={carrier} onChangeText={setCarrier} style={{ maxWidth: 160 }} />
          <Field label="Spårningsnummer" value={tracking} onChangeText={setTracking} style={{ maxWidth: 220 }} />
          <Button small title="Registrera försändelse" busy={act.busy} onPress={() => act.run(() => api.call('ship', o.id, carrier, tracking))} />
        </Row>
      )}
      {o.returnCase && !o.returnCase.decision && (
        <View style={{ gap: 6, backgroundColor: '#fff8e1', padding: 10, borderRadius: 8 }}>
          <P><Text style={{ fontWeight: '700' }}>Returärende:</Text> {o.returnCase.reason}</P>
          <Row wrap style={{ alignItems: 'flex-end' }}>
            <Field label="Belopp att återbetala" value={amount} onChangeText={setAmount} keyboardType="numeric" style={{ maxWidth: 160 }} />
            <Row><Switch value={relist} onValueChange={setRelist} /><Text>Får säljas igen</Text></Row>
          </Row>
          <Row wrap>
            <Button small title="Godkänn och återbetala" busy={act.busy} onPress={() => act.run(() => api.call('decideReturn', o.id, true, Number(amount), relist))} />
            <Button small kind="secondary" title="Avslå" onPress={() => act.run(() => api.call('decideReturn', o.id, false, 0, false))} />
          </Row>
        </View>
      )}
      <ErrorText>{act.error}</ErrorText>
    </Card>
  );
}

function Money({ data }: { data: any }) {
  const s = data.settlement;
  const rows: [string, number][] = [['Försäljning', s.sales], ['Frakt', s.shipping], ['Avgift till marknadsplatsen', -s.fees], ['Återbetalningar', -s.refunds]];
  return (
    <Card style={{ gap: 6 }}>
      <H2>Avräkning</H2>
      <P muted style={{ fontSize: 13 }}>{s.count} genomförda köp. Avgift {data.marketplace.feePercent} % på varupriset.</P>
      {rows.map(([k, v]) => <Row key={k} style={{ justifyContent: 'space-between' }}><P>{k}</P><P>{kr(v)}</P></Row>)}
      <Divider />
      <Row style={{ justifyContent: 'space-between' }}><Text style={{ fontWeight: '900', fontSize: 17 }}>Att betala ut till dig</Text><Text style={{ fontWeight: '900', fontSize: 17 }}>{kr(s.payout)}</Text></Row>
      <P muted style={{ fontSize: 12 }}>Varje post kan följas till sin order under fliken Order. Utbetalning sker via betalpartnern (simulerad i piloten).</P>
    </Card>
  );
}

function Settings({ data }: { data: any }) {
  const s = data.seller;
  const [addr, setAddr] = useState(s.pickupAddress);
  const [hours, setHours] = useState(s.pickupHours);
  const [price, setPrice] = useState(String(s.shippingPrice));
  const [areas, setAreas] = useState(s.shipsTo === 'all' ? '' : s.shipsTo.join(', '));
  const act = useAction();
  const closed = s.hours?.tempClosedUntil;
  const tz = data.marketplace.tz;
  return (
    <View style={{ gap: 10 }}>
      <Card style={{ gap: 10 }}>
        <H2>Hämtning och frakt</H2>
        <Field label="Hämtadress (visas efter bekräftad beställning)" value={addr} onChangeText={setAddr} />
        <Field label="Hämttider" value={hours} onChangeText={setHours} />
        <Row wrap>
          <Field label="Fraktpris (kr)" value={price} onChangeText={setPrice} keyboardType="numeric" style={{ maxWidth: 140 }} />
          <Field label="Skickar till postnummer som börjar på (tomt = hela Sverige)" value={areas} onChangeText={setAreas} placeholder="70, 71" style={{ minWidth: 260 }} />
        </Row>
        <Button title="Spara" busy={act.busy} style={{ alignSelf: 'flex-start' }} onPress={() => act.run(() => api.call('updateSeller', s.id, {
          pickupAddress: addr, pickupHours: hours, shippingPrice: Number(price) || 0,
          shipsTo: areas.trim() ? areas.split(',').map((x: string) => x.replace(/\D/g, '')).filter(Boolean) : 'all',
        }))} />
      </Card>
      <Card style={{ gap: 10 }}>
        <H2>Stäng tillfälligt</H2>
        <P muted>Dina bord ärver marknadsplatsens öppettider. Du kan stänga din del direkt.</P>
        {closed ? <Badge text={closed === 'manual' ? 'Stängt tills du öppnar' : `Stängt till ${formatWhen(closed, tz)}`} color={C.danger} solid /> : <Badge text="Följer marknadsplatsens tider" color={C.ok} />}
        <Row wrap>
          <Button small kind="secondary" title="Stäng i 2 timmar" onPress={() => act.run(() => api.call('updateSeller', s.id, { hours: { mode: 'always', week: {}, exceptions: [], tempClosedUntil: Date.now() + 2 * 3600_000 } }))} />
          <Button small kind="secondary" title="Stäng tills vidare" onPress={() => act.run(() => api.call('updateSeller', s.id, { hours: { mode: 'always', week: {}, exceptions: [], tempClosedUntil: 'manual' } }))} />
          {closed ? <Button small title="Öppna igen" onPress={() => act.run(() => api.call('updateSeller', s.id, { hours: { mode: 'always', week: {}, exceptions: [], tempClosedUntil: null } }))} /> : null}
        </Row>
      </Card>
      <ErrorText>{act.error}</ErrorText>
    </View>
  );
}
