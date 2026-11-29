// Hyreskundens administration: öppettider (TID-01..03), profil, säljare och rapporter.
import React, { useMemo, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { api } from '../../api/client';
import { useAction, useData } from '../../api/hooks';
import { DAY_NAMES, formatWhen, nextChange, effectiveOpen } from '../../core/hours';
import type { Interval, Schedule } from '../../core/types';
import { Badge, Button, C, Card, ErrorText, Field, H1, H2, Loading, P, Row, Screen, Segmented, kr } from '../../ui/kit';
import { StatusBadge } from '../../ui/orderStatus';

const ivToText = (iv: Interval[] = []) => iv.map(([a, b]) => `${a}-${b}`).join(', ');
const textToIv = (s: string): Interval[] | null => {
  if (!s.trim()) return [];
  const out: Interval[] = [];
  for (const part of s.split(',')) {
    const m = part.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?$/);
    if (!m) return null;
    const f = (h: string, mm?: string) => `${h.padStart(2, '0')}:${mm ?? '00'}`;
    out.push([f(m[1], m[2]), f(m[3], m[4])]);
  }
  return out;
};

export default function AdminPage() {
  const { mpId } = useLocalSearchParams<{ mpId: string }>();
  const { data, error, loading } = useData<any>(() => api.call('adminDashboard', mpId), [mpId]);
  const [tab, setTab] = useState<'hours' | 'profile' | 'sellers' | 'orders'>('hours');
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const m = data.marketplace;
  return (
    <Screen>
      <Row wrap style={{ justifyContent: 'space-between' }}>
        <View>
          <H1>{m.name}</H1>
          <P muted>{data.open.open ? 'Digitalt öppet nu' : 'Digitalt stängt'}{data.open.next ? ` · ${data.open.next.opens ? 'öppnar' : 'stänger'} ${formatWhen(data.open.next.at, m.tz)}` : ''}</P>
        </View>
        <Badge text={({ draft: 'Utkast', trial: 'Provdrift', active: 'Aktiv', paused: 'Pausad', ended: 'Avslutad' } as Record<string, string>)[m.status]} color={m.status === 'active' ? C.ok : C.warn} solid />
      </Row>
      <Segmented value={tab} onChange={setTab} label="Flikar" options={[
        { value: 'hours', label: 'Öppettider' }, { value: 'profile', label: 'Profil' }, { value: 'sellers', label: 'Säljare och rapport' }, { value: 'orders', label: 'Order och logg' },
      ]} />
      {tab === 'hours' && <HoursEditor m={m} />}
      {tab === 'profile' && <Profile m={m} />}
      {tab === 'sellers' && <Sellers data={data} />}
      {tab === 'orders' && <OrdersLog data={data} />}
    </Screen>
  );
}

function HoursEditor({ m }: { m: any }) {
  const [mode, setMode] = useState<'always' | 'weekly'>(m.hours.mode);
  const [week, setWeek] = useState<Record<number, string>>(() => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, ivToText(m.hours.week?.[d])])));
  const [exceptions, setExceptions] = useState<{ date: string; intervals: Interval[] }[]>(m.hours.exceptions ?? []);
  const [exDate, setExDate] = useState('');
  const [exText, setExText] = useState('');
  const [afterClose, setAfterClose] = useState<'message' | 'showcase'>(m.afterClose);
  const [msg, setMsg] = useState(m.closedMessage);
  const act = useAction();

  const parsed = useMemo(() => {
    const w: Record<number, Interval[]> = {};
    for (const d of [0, 1, 2, 3, 4, 5, 6]) { const iv = textToIv(week[d] ?? ''); if (!iv) return null; w[d] = iv; }
    return w;
  }, [week]);
  const schedule: Schedule | null = parsed ? { mode, week: parsed, exceptions, tempClosedUntil: m.hours.tempClosedUntil ?? null } : null;
  const preview = schedule ? { open: effectiveOpen([schedule], Date.now(), m.tz), next: nextChange([schedule], Date.now(), m.tz) } : null;

  const save = (patch: any) => act.run(() => api.call('updateMarketplace', m.id, patch));
  const temp = m.hours.tempClosedUntil;

  return (
    <View style={{ gap: 10 }}>
      <Card style={{ gap: 10 }}>
        <H2>Digitala öppettider</H2>
        <P muted style={{ fontSize: 13 }}>Gäller den digitala marknadsplatsen. Butiker och bord ärver tiderna och kan bara begränsa dem. Tidszon {m.tz}, sommartid hanteras automatiskt.</P>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'always', label: 'Alltid öppet' }, { value: 'weekly', label: 'Veckoschema' }]} />
        {mode === 'weekly' && (
          <View style={{ gap: 6 }}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <Row key={d}>
                <Text style={{ width: 80, fontWeight: '700' }}>{DAY_NAMES[d]}</Text>
                <Field label="" value={week[d] ?? ''} onChangeText={(v) => setWeek({ ...week, [d]: v })} placeholder="stängt, eller t.ex. 10-18, 20-02" />
              </Row>
            ))}
            {!parsed && <ErrorText>Skriv tider som 10-18 eller 10:00-18:00, flera med komma.</ErrorText>}
          </View>
        )}
        <H2>Datumundantag</H2>
        {exceptions.map((e, i) => (
          <Row key={i}>
            <Text style={{ flex: 1 }}>{e.date}: {e.intervals.length ? ivToText(e.intervals) : 'stängt'}</Text>
            <Button small kind="ghost" title="Ta bort" onPress={() => setExceptions(exceptions.filter((_, j) => j !== i))} />
          </Row>
        ))}
        <Row wrap style={{ alignItems: 'flex-end' }}>
          <Field label="Datum (ÅÅÅÅ-MM-DD)" value={exDate} onChangeText={setExDate} placeholder="2026-12-24" style={{ maxWidth: 180 }} />
          <Field label="Tider (tomt = stängt)" value={exText} onChangeText={setExText} placeholder="10-14" style={{ maxWidth: 220 }} />
          <Button small kind="secondary" title="Lägg till" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(exDate) || !textToIv(exText)} onPress={() => { setExceptions([...exceptions.filter((e) => e.date !== exDate), { date: exDate, intervals: textToIv(exText)! }]); setExDate(''); setExText(''); }} />
        </Row>
        {preview && (
          <View style={{ backgroundColor: '#eef6f1', padding: 10, borderRadius: 8 }}>
            <P>Med detta schema är det {preview.open ? 'öppet' : 'stängt'} nu.{preview.next ? ` Nästa ${preview.next.opens ? 'öppning' : 'stängning'}: ${formatWhen(preview.next.at, m.tz)}.` : ''}</P>
          </View>
        )}
        <H2>Efter stängning</H2>
        <Segmented value={afterClose} onChange={setAfterClose} options={[{ value: 'showcase', label: 'Visa skyltfönster (märkt Stängt)' }, { value: 'message', label: 'Visa stängningsmeddelande' }]} />
        <P muted style={{ fontSize: 13 }}>{afterClose === 'showcase' ? 'Varorna förblir sökbara men kan inte köpas. Livevideo stoppas.' : 'Varorna döljs ur sökningen tills det öppnar.'}</P>
        {afterClose === 'message' && <Field label="Meddelande" value={msg} onChangeText={setMsg} />}
        <Button title="Spara öppettider" busy={act.busy} disabled={!schedule} style={{ alignSelf: 'flex-start' }} onPress={() => save({ hours: schedule, afterClose, closedMessage: msg })} />
      </Card>
      <Card style={{ gap: 8 }}>
        <H2>Stäng tillfälligt</H2>
        {temp ? <Badge text={temp === 'manual' ? 'Stängt tills det öppnas manuellt' : `Stängt till ${formatWhen(temp, m.tz)}`} color={C.danger} solid /> : <P muted>Inte tillfälligt stängt.</P>}
        <Row wrap>
          <Button small kind="secondary" title="Stäng 1 timme" onPress={() => save({ hours: { ...m.hours, tempClosedUntil: Date.now() + 3600_000 } })} />
          <Button small kind="secondary" title="Stäng tills vidare" onPress={() => save({ hours: { ...m.hours, tempClosedUntil: 'manual' } })} />
          {temp ? <Button small title="Öppna nu" onPress={() => save({ hours: { ...m.hours, tempClosedUntil: null } })} /> : null}
        </Row>
      </Card>
      <ErrorText>{act.error}</ErrorText>
    </View>
  );
}

function Profile({ m }: { m: any }) {
  const [name, setName] = useState(m.name);
  const [color, setColor] = useState(m.color);
  const [logo, setLogo] = useState(m.logo);
  const [ship, setShip] = useState(m.shippingEnabled);
  const act = useAction();
  return (
    <Card style={{ gap: 10 }}>
      <H2>Profil</H2>
      <Row wrap>
        <Field label="Namn" value={name} onChangeText={setName} style={{ minWidth: 220 }} />
        <Field label="Logotyp (tecken)" value={logo} onChangeText={(v) => setLogo(v.slice(0, 2))} style={{ maxWidth: 140 }} />
        <Field label="Färg" value={color} onChangeText={setColor} style={{ maxWidth: 140 }} />
        <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: /^#[0-9a-f]{6}$/i.test(color) ? color : '#ccc', alignSelf: 'flex-end' }} />
      </Row>
      <Row><Switch value={ship} onValueChange={setShip} /><Text>Frakt aktiverad (varor syns i rikssökningen)</Text></Row>
      <P muted style={{ fontSize: 13 }}>Webbadress: /m/{m.slug} · Avgift {m.feePercent} % per köp</P>
      <Button title="Spara" busy={act.busy} style={{ alignSelf: 'flex-start' }} onPress={() => act.run(() => api.call('updateMarketplace', m.id, { name, color, logo, shippingEnabled: ship }))} />
      <ErrorText>{act.error}</ErrorText>
    </Card>
  );
}

function Sellers({ data }: { data: any }) {
  return (
    <View style={{ gap: 10 }}>
      <P>Andel hämtköp: <Text style={{ fontWeight: '800' }}>{Math.round(data.pickupShare * 100)} %</Text></P>
      {data.perSeller.map((r: any) => (
        <Card key={r.seller.id} style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>{r.seller.name}</Text>
            <Badge text={r.seller.type === 'private' ? 'Privat' : 'Företag'} />
          </Row>
          <P muted style={{ fontSize: 13 }}>{r.seller.city} · {r.count} köp · försäljning {kr(r.sales)} · avgifter {kr(r.fees)} · återbetalt {kr(r.refunds)} · utbetalning {kr(r.payout)}</P>
        </Card>
      ))}
    </View>
  );
}

function OrdersLog({ data }: { data: any }) {
  return (
    <View style={{ gap: 10 }}>
      <H2>Senaste order</H2>
      {data.orders.map((o: any) => (
        <Card key={o.id}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '700', flex: 1 }}>#{o.number} · {o.lines.map((l: any) => l.name).join(', ')} · {kr(o.total)}</Text>
            <StatusBadge status={o.status} />
          </Row>
        </Card>
      ))}
      {data.orders.length === 0 && <P muted>Inga order ännu.</P>}
      <H2>Ändringslogg</H2>
      {data.audit.map((a: any, i: number) => (
        <P key={i} style={{ fontSize: 13 }}><Text style={{ color: C.sub }}>{new Date(a.at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })} · {a.actor}</Text>  {a.action}</P>
      ))}
    </View>
  );
}
