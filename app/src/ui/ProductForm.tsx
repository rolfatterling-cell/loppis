import React, { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import type { Product } from '../core/types';
import { Button, Field, Row } from './kit';

export type ProductInput = Pick<Product, 'name' | 'price' | 'qty' | 'category' | 'keywords' | 'description' | 'condition' | 'delivery'>;

export function ProductForm({ initial, onSubmit, submitLabel, busy, onCancel }: {
  initial?: Partial<Product>; onSubmit: (p: ProductInput) => void; submitLabel: string; busy?: boolean; onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(String(initial?.price ?? ''));
  const [qty, setQty] = useState(String(initial?.qty ?? 1));
  const [category, setCategory] = useState(initial?.category ?? '');
  const [keywords, setKeywords] = useState((initial?.keywords ?? []).join(', '));
  const [description, setDescription] = useState(initial?.description ?? '');
  const [condition, setCondition] = useState(initial?.condition ?? 'Begagnad');
  const [ship, setShip] = useState(initial?.delivery?.ship ?? true);
  const [pickup, setPickup] = useState(initial?.delivery?.pickup ?? true);
  const ok = name.trim().length > 1 && Number(price.replace(',', '.')) >= 0 && price !== '' && (ship || pickup);
  return (
    <View style={{ gap: 10 }}>
      <Row wrap>
        <Field label="Produktnamn" value={name} onChangeText={setName} style={{ minWidth: 200 }} />
        <Field label="Pris (kr)" value={price} onChangeText={setPrice} keyboardType="numeric" style={{ maxWidth: 120, minWidth: 100 }} />
        <Field label="Antal" value={qty} onChangeText={setQty} keyboardType="numeric" style={{ maxWidth: 90, minWidth: 80 }} />
      </Row>
      <Row wrap>
        <Field label="Kategori" value={category} onChangeText={setCategory} placeholder="t.ex. Jul, Verktyg" style={{ minWidth: 160 }} />
        <Field label="Skick" value={condition} onChangeText={setCondition} style={{ minWidth: 140 }} />
      </Row>
      <Field label="Sökord (komma mellan)" value={keywords} onChangeText={setKeywords} placeholder="tomte, julpynt" />
      <Field label="Beskrivning" value={description} onChangeText={setDescription} multiline />
      <Row wrap style={{ gap: 18 }}>
        <Row><Switch value={pickup} onValueChange={setPickup} accessibilityLabel="Kan hämtas" /><Text>Kan hämtas</Text></Row>
        <Row><Switch value={ship} onValueChange={setShip} accessibilityLabel="Kan skickas" /><Text>Kan skickas</Text></Row>
      </Row>
      <Row wrap>
        <Button title={submitLabel} busy={busy} disabled={!ok} onPress={() => onSubmit({
          name: name.trim(), price: Number(price.replace(',', '.')), qty: Math.max(0, parseInt(qty || '0', 10)), category: category.trim() || 'Övrigt',
          keywords: keywords.split(',').map((s) => s.trim()).filter(Boolean), description: description.trim(), condition: condition.trim(), delivery: { ship, pickup },
        })} />
        {onCancel && <Button kind="secondary" title="Avbryt" onPress={onCancel} />}
      </Row>
    </View>
  );
}
