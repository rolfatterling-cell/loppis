// Demoinloggning: välj en roll. Ersätts av riktig inloggning (BankID/e-post + MFA för administratörer).
import React from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api, setActor, mode } from '../api/client';
import { useActorId, useData } from '../api/hooks';
import { Button, Card, H1, H2, P, Row, Screen } from '../ui/kit';

const ROLE_TEXT: Record<string, string> = { platform_admin: 'Plattformsägare', mp_admin: 'Marknadsplatsadmin', seller: 'Säljare', buyer: 'Köpare' };

export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const actor = useActorId();
  const { data } = useData<any[]>(() => api.call('listUsers'), []);
  const pick = (id: string | null) => {
    setActor(id);
    if (next) router.replace(next as any); else router.replace('/');
  };
  return (
    <Screen>
      <H1>Logga in</H1>
      <P muted>I piloten väljer du en testanvändare. Varje roll ser bara sin egen marknadsplats.</P>
      <View style={{ gap: 8 }}>
        {(data ?? []).map((u) => (
          <Card key={u.id} onPress={() => pick(u.id)} label={`Logga in som ${u.name}`} style={u.id === actor ? { borderColor: '#2f6f4f', borderWidth: 2 } : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '800', fontSize: 16 }}>{u.name}</Text>
              <P muted style={{ fontSize: 13 }}>{[...new Set(u.roles.map((r: any) => ROLE_TEXT[r.role]))].join(', ')}</P>
            </Row>
          </Card>
        ))}
      </View>
      {actor && <Button kind="secondary" title="Logga ut" onPress={() => pick(null)} />}
      {mode === 'local' && (
        <View style={{ marginTop: 20, gap: 8 }}>
          <H2>Demodata</H2>
          <Button kind="secondary" small title="Återställ demodata" onPress={() => api.call('resetDemo')} style={{ alignSelf: 'flex-start' }} />
        </View>
      )}
    </Screen>
  );
}
