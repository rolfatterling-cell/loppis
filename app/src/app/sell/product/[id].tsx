// Ändra en vara: pris, lager, leveranssätt, extra bilder och publicering.
import React from 'react';
import { Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { api } from '../../../api/client';
import { useAction, useData } from '../../../api/hooks';
import { maskImageUri } from '../../../media/faceMask';
import { ProductForm } from '../../../ui/ProductForm';
import { SoldHereButton } from '../../../ui/SoldHereButton';
import { Button, Card, ErrorText, H1, H2, Loading, P, Row, Screen, Thumb } from '../../../ui/kit';

export default function ProductEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading } = useData<any>(async () => {
    const me = await api.call<any>('me');
    for (const r of me.roles.filter((x: any) => x.role === 'seller')) {
      const d = await api.call<any>('sellerDashboard', r.sellerId);
      const p = d.products.find((x: any) => x.id === id);
      if (p) return p;
    }
    throw Object.assign(new Error('Varan hittades inte bland dina varor.'), { code: 'not_found' });
  }, [id]);
  const act = useAction();
  if (loading && !data) return <Screen><Loading /></Screen>;
  if (error || !data) return <Screen><ErrorText>{error?.message}</ErrorText></Screen>;
  const p = data;

  const addImage = () => act.run(async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    if (r.canceled || !r.assets?.[0]) return;
    const m = await maskImageUri(r.assets[0].uri, [], 900); // även produktbilder maskas (MASK-02)
    await api.call('updateProduct', p.id, { images: [...p.images, { uri: m.uri, width: m.width, height: m.height }] });
  });

  return (
    <Screen>
      <H1>{p.name}</H1>
      <Row wrap>
        <SoldHereButton product={p} />
        <Button small kind="secondary" title={p.status === 'published' ? 'Avpublicera' : 'Publicera'} onPress={() => act.run(() => api.call('updateProduct', p.id, { status: p.status === 'published' ? 'unpublished' : 'published' }))} />
        <Button small kind="ghost" title="Visa produktkortet ›" onPress={() => router.push(`/p/${p.id}`)} />
      </Row>
      <Card>
        <ProductForm key={p.updatedAt} initial={p} submitLabel="Spara ändringar" busy={act.busy}
          onSubmit={(input) => act.run(() => api.call('updateProduct', p.id, input))} />
      </Card>
      <Card style={{ gap: 8 }}>
        <H2>Bilder</H2>
        <Row wrap>
          {p.images.map((im: any, i: number) => (
            <View key={i} style={{ alignItems: 'center', gap: 4 }}>
              <Thumb image={im} size={90} />
              <Text onPress={() => act.run(() => api.call('updateProduct', p.id, { images: p.images.filter((_: any, j: number) => j !== i) }))} style={{ fontSize: 12, color: '#b3261e' }}>Ta bort</Text>
            </View>
          ))}
        </Row>
        <Button small kind="secondary" title="Lägg till bild" onPress={addImage} style={{ alignSelf: 'flex-start' }} />
        <P muted style={{ fontSize: 12 }}>Bilder ansiktsmaskas innan de sparas.</P>
      </Card>
      <ErrorText>{act.error}</ErrorText>
    </Screen>
  );
}
