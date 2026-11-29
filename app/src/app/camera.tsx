// Kameraläge för en stationär (gärna äldre) telefon eller dator. Paras med
// säljarens bord via engångskod och får bara sända för det bordet (LIVE-01).
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../api/client';
import { useAction } from '../api/hooks';
import { CameraStreamer } from '../media/CameraStreamer';
import { Button, C, ErrorText, Field, H1, P, Row, Screen } from '../ui/kit';

export default function CameraMode() {
  const { code: initial } = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(initial ?? '');
  const [cam, setCam] = useState<{ token: string; tableName: string } | null>(null);
  const act = useAction();
  const insets = useSafeAreaInsets();

  useEffect(() => { AsyncStorage.getItem('iv-camera').then((v) => v && setCam(JSON.parse(v))).catch(() => {}); }, []);

  const pair = () => act.run(async () => {
    const label = Platform.OS === 'web' ? (navigator.userAgent.match(/iPhone|Android|Mac|Windows|Linux/)?.[0] ?? 'Webbkamera') : Platform.OS;
    const r = await api.call('pairCamera', code, label);
    const c = { token: r.token, tableName: r.tableName };
    await AsyncStorage.setItem('iv-camera', JSON.stringify(c));
    setCam(c);
  });
  const unpair = async (reason?: string) => {
    await AsyncStorage.removeItem('iv-camera');
    setCam(null);
    if (reason) act.setError(reason);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <Screen>
        <Row style={{ justifyContent: 'space-between' }}>
          <H1>Kameraläge</H1>
          <Button small kind="ghost" title="Stäng" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </Row>
        {!cam ? (
          <View style={{ gap: 10, maxWidth: 480 }}>
            <P>Ställ telefonen stadigt med laddare och wifi, riktad mot bordet. Ange koden som visas hos säljaren under Sälj › bordet › Mobilkamera.</P>
            <Field label="Parningskod (6 siffror)" value={code} onChangeText={setCode} keyboardType="numeric" autoFocus />
            <ErrorText>{act.error}</ErrorText>
            <Button title="Para kameran" busy={act.busy} disabled={code.replace(/\D/g, '').length !== 6} onPress={pair} />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <P>Parad med bordet <Text style={{ fontWeight: '800' }}>{cam.tableName}</Text>. Säljaren kan stoppa kameran från en annan enhet.</P>
            <CameraStreamer token={cam.token} onStopped={(r) => unpair(r)} />
            <Button small kind="secondary" title="Koppla bort kameran" onPress={() => unpair()} style={{ alignSelf: 'flex-start' }} />
          </View>
        )}
      </Screen>
    </View>
  );
}
