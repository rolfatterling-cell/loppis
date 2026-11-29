// Centralt backoffice: skapa och hyra ut marknadsplatser, status, förbrukning och fakturaunderlag.
import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { api } from '../api/client';
import { useAction, useData } from '../api/hooks';
import type { MarketplaceStatus } from '../core/types';
import { Badge, Button, C, Card, ErrorText, Field, H1, H2, Loading, P, Row, Screen, Segmented, kr } from '../ui/kit';

const STATUS: Record<MarketplaceStatus, string> = { draft: 'Utkast', trial: 'Provdrift', active: 'Aktiv', paused: 'Pausad', ended: 'Avslutad' };

export default function Backoffice() {
  const { data, error, loading } = useData<any[]>(() => api.call('backoffice'), []);
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  return (
    <Screen>
      <H1>Backoffice</H1>
      <P muted>Hyresavtal, marknadsplatser, förbrukning och fakturaunderlag för innevarande månad.</P>
      {data.map((r) => <MpRow key={r.marketplace.id} r={r} />)}
      <NewMarketplace />
    </Screen>
  );
}

function MpRow({ r }: { r: any }) {
  const m = r.marketplace;
  const act = useAction();
  const [check, setCheck] = useState<any>(null);
  const b = r.billing;
  const exportData = () => act.run(async () => {
    const d = await api.call('exportMarketplace', m.id);
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `${m.slug}-export.json`; a.click(); URL.revokeObjectURL(url);
    }
  });
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row>
          <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '900' }}>{m.logo}</Text></View>
          <View>
            <Text style={{ fontWeight: '800', fontSize: 16 }}>{m.name}</Text>
            <P muted style={{ fontSize: 12 }}>{m.tenantName} · /m/{m.slug} · ID {m.id}</P>
          </View>
        </Row>
        <Badge text={STATUS[m.status as MarketplaceStatus]} color={m.status === 'active' ? C.ok : m.status === 'paused' ? C.warn : C.sub} solid />
      </Row>
      <P style={{ fontSize: 14 }}>
        {r.sellers} säljare · {r.tables}/{m.limits.tables} bord · {r.liveNow}/{m.limits.cameras} kameror live · {r.orders} order
      </P>
      {r.liveNow >= m.limits.cameras && <P style={{ color: C.warn }}>Kameragränsen i avtalet är nådd.</P>}
      <P muted style={{ fontSize: 13 }}>Underlag {b.period}: hyra {kr(b.rent)} + transaktionsavgifter {kr(b.transactionFees)} ({b.transactions} köp, återbetalt {kr(b.refunds)}) = <Text style={{ fontWeight: '800' }}>{kr(b.total)}</Text></P>
      <Row wrap>
        {(['trial', 'active', 'paused', 'ended'] as MarketplaceStatus[]).filter((s) => s !== m.status).map((s) => (
          <Button key={s} small kind={s === 'ended' ? 'danger' : 'secondary'} title={s === 'active' && m.status === 'paused' ? 'Återaktivera' : `Sätt ${STATUS[s].toLowerCase()}`}
            onPress={() => act.run(() => api.call('setMarketplaceStatus', m.id, s))} />
        ))}
        {m.status === 'draft' && <Button small title="Förhandskontroll" onPress={() => act.run(async () => setCheck(await api.call('launchChecklist', m.id)))} />}
        <Button small kind="ghost" title="Exportera data" onPress={exportData} />
      </Row>
      {check && (
        <View style={{ gap: 2 }}>
          {check.checks.map((c: any) => <P key={c.label} style={{ color: c.ok ? C.ok : C.danger }}>{c.ok ? '✓' : '✗'} {c.label}</P>)}
        </View>
      )}
      <ErrorText>{act.error}</ErrorText>
    </Card>
  );
}

function NewMarketplace() {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [tenant, setTenant] = useState('');
  const [email, setEmail] = useState('');
  const [admin, setAdmin] = useState('');
  const [template, setTemplate] = useState<'secondhand' | 'blank'>('secondhand');
  const [rent, setRent] = useState('990');
  const act = useAction();
  return (
    <Card style={{ gap: 10 }}>
      <H2>Ny marknadsplats</H2>
      <Row wrap>
        <Field label="Namn" value={name} onChangeText={(v) => { setName(v); if (!slug) setSlug(''); }} style={{ minWidth: 200 }} />
        <Field label="Webbadress (slug)" value={slug} onChangeText={setSlug} placeholder="min-loppis" style={{ minWidth: 160 }} />
      </Row>
      <Row wrap>
        <Field label="Hyreskund" value={tenant} onChangeText={setTenant} style={{ minWidth: 200 }} />
        <Field label="Avtalskontakt (e-post)" value={email} onChangeText={setEmail} style={{ minWidth: 200 }} />
      </Row>
      <Row wrap>
        <Field label="Första lokala admin (e-post)" value={admin} onChangeText={setAdmin} style={{ minWidth: 200 }} />
        <Field label="Månadshyra (kr)" value={rent} onChangeText={setRent} keyboardType="numeric" style={{ maxWidth: 140 }} />
      </Row>
      <Segmented value={template} onChange={setTemplate} options={[{ value: 'secondhand', label: 'Mall: secondhand' }, { value: 'blank', label: 'Tom mall' }]} />
      <Button title="Skapa som utkast" busy={act.busy} disabled={!name || !slug || !tenant} style={{ alignSelf: 'flex-start' }}
        onPress={() => act.run(() => api.call('createMarketplace', { name, slug, tenantName: tenant, contactEmail: email, template, monthlyRent: Number(rent) || 0, adminEmail: admin || undefined }))} />
      <P muted style={{ fontSize: 12 }}>Ett avbrutet skapande kan göras om med samma webbadress utan att det blir dubbletter.</P>
      <ErrorText>{act.error}</ErrorText>
    </Card>
  );
}
