import React from 'react';
import { Text, View } from 'react-native';
import { api } from '../api/client';
import { useAction } from '../api/hooks';
import { Button, C } from './kit';

/** Försäljning på plats: samma lagerkontroll som online. */
export function SoldHereButton({ product }: { product: any }) {
  const act = useAction();
  return (
    <View>
      <Button small title="Sålt på plats" disabled={product.available <= 0} busy={act.busy} onPress={() => act.run(() => api.call('sellOnSite', product.id))} />
      {act.error ? <Text style={{ color: C.danger, fontSize: 12, maxWidth: 160 }}>{act.error}</Text> : null}
    </View>
  );
}

