import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { api } from '../../api/client';
import { useActorId, useData } from '../../api/hooks';
import { Button, Card, H1, Loading, P, Row, Screen, kr } from '../../ui/kit';
import { StatusBadge } from '../../ui/orderStatus';

export default function MyOrders() {
  const actor = useActorId();
  const { data, loading } = useData<any[]>(() => (actor ? api.call('myOrders') : Promise.resolve([])), [actor], (e) => e.type === 'order');
  if (!actor) return <Screen><H1>Mina köp</H1><Button title="Logga in" onPress={() => router.push('/login')} /></Screen>;
  return (
    <Screen>
      <H1>Mina köp</H1>
      {loading && !data ? <Loading /> : null}
      {(data ?? []).map((o) => (
        <Card key={o.id} onPress={() => router.push(`/orders/${o.id}`)} label={`Order ${o.number}`}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '800', fontSize: 16, flex: 1 }}>{o.lines.map((l: any) => l.name).join(', ')}</Text>
            <StatusBadge status={o.status} delivery={o.delivery} />
          </Row>
          <P muted style={{ fontSize: 13 }}>Order {o.number} · {o.sellerName} · {o.marketplaceName} · {kr(o.total)} · {new Date(o.createdAt).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}</P>
        </Card>
      ))}
      {data && data.length === 0 && <View><P muted>Du har inga köp ännu.</P></View>}
    </Screen>
  );
}
