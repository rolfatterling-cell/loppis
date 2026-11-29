// Loppisbordet: skyltfönsterfoto eller livebild med klickbara markeringar.
// Markeringarna anges i andelar av bilden och följer därför videons
// proportioner på både mobil och webb (LIVE-03). Hover visar namn och pris
// på dator, tryck väljer varan på mobil (LIVE-04).
import React, { useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import type { Hotspot } from '../core/types';
import { C, kr } from './kit';

export interface SceneProduct { id: string; name: string; price: number; available: number; qty: number; delivery: { ship: boolean; pickup: boolean } }

export function SceneView({ source, aspect, hotspots, products, overlay, onInfo, onBuy, onPickup, shippingEnabled = true, disabledReason }: {
  source: any;
  aspect: number;
  hotspots: Hotspot[];
  products: Record<string, SceneProduct>;
  overlay?: { title: string; text?: string } | null;
  onInfo: (id: string) => void;
  onBuy: (id: string) => void;
  onPickup: (id: string) => void;
  shippingEnabled?: boolean;
  disabledReason?: string | null;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [boxW, setBoxW] = useState(600);
  const sel = selected ? products[selected] : null;
  const selSpot = selected ? hotspots.find((h) => h.productId === selected) : null;

  return (
    <View onLayout={(e) => setBoxW(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: aspect, backgroundColor: '#222', borderRadius: 12, overflow: 'hidden' }}>
      {source ? (
        <Image source={source} resizeMode="stretch" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
          accessibilityLabel="Bild av säljarens bord" />
      ) : null}
      <Pressable accessible={false} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} onPress={() => setSelected(null)} />
      {!overlay && hotspots.map((h) => {
        const p = products[h.productId];
        if (!p) return null;
        const sold = p.qty <= 0;
        const reserved = !sold && p.available <= 0;
        const active = hover === h.productId || selected === h.productId;
        return (
          <Pressable key={h.productId}
            accessibilityRole="button"
            accessibilityLabel={`${p.name}, ${kr(p.price)}${sold ? ', såld' : reserved ? ', reserverad' : ''}`}
            onHoverIn={() => setHover(h.productId)} onHoverOut={() => setHover((x) => (x === h.productId ? null : x))}
            onPress={() => setSelected((x) => (x === h.productId ? null : h.productId))}
            style={{
              position: 'absolute', left: `${h.x * 100}%`, top: `${h.y * 100}%`, width: `${h.w * 100}%`, height: `${h.h * 100}%`,
              borderWidth: 2.5, borderRadius: 10, borderStyle: active ? 'solid' : 'dashed',
              borderColor: sold ? '#ffffffaa' : active ? '#fff' : '#ffffffcc',
              backgroundColor: active ? '#ffffff22' : 'transparent',
              ...(Platform.OS === 'web' ? ({ cursor: 'pointer', boxShadow: active ? '0 0 0 3px rgba(0,0,0,.25)' : undefined } as any) : null),
            }}>
            {(sold || reserved) && (
              <View style={{ position: 'absolute', top: '40%', alignSelf: 'center', backgroundColor: sold ? C.danger : C.warn, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, transform: [{ rotate: '-12deg' }] }}>
                <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13 }}>{sold ? 'SÅLD' : 'RESERVERAD'}</Text>
              </View>
            )}
            {hover === h.productId && selected !== h.productId && (
              <View pointerEvents="none" style={{ position: 'absolute', bottom: '100%', alignSelf: 'center', marginBottom: 4, backgroundColor: '#000c', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }} numberOfLines={1}>{p.name} {kr(p.price)}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
      {sel && selSpot && !overlay && (
        <View style={{
          position: 'absolute', left: Math.min(Math.max((selSpot.x + selSpot.w / 2) * boxW, 110), boxW - 110),
          top: selSpot.y > 0.45 ? undefined : `${(selSpot.y + selSpot.h) * 100}%`,
          bottom: selSpot.y > 0.45 ? `${(1 - selSpot.y) * 100}%` : undefined,
          width: 210, marginLeft: -105, marginVertical: 6, backgroundColor: '#fff', borderRadius: 10, padding: 10, gap: 6,
          ...(Platform.OS === 'web' ? ({ boxShadow: '0 6px 18px rgba(0,0,0,.3)' } as any) : { elevation: 6 }),
        }}>
          <Text style={{ fontWeight: '800', fontSize: 15 }} numberOfLines={1}>{sel.name} {kr(sel.price)}</Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <MiniBtn title="Info" onPress={() => onInfo(sel.id)} />
            <MiniBtn title="Köp" disabled={!sel.delivery.ship || !shippingEnabled || sel.available <= 0 || !!disabledReason} onPress={() => onBuy(sel.id)} />
            <MiniBtn title="Hämta" disabled={!sel.delivery.pickup || sel.available <= 0 || !!disabledReason} onPress={() => onPickup(sel.id)} />
          </View>
          {sel.qty <= 0 ? <Text style={{ color: C.danger, fontSize: 12, fontWeight: '700' }}>Såld</Text>
            : sel.available <= 0 ? <Text style={{ color: C.warn, fontSize: 12, fontWeight: '700' }}>Reserverad av en annan köpare</Text>
            : disabledReason ? <Text style={{ color: C.sub, fontSize: 12 }}>{disabledReason}</Text>
            : !sel.delivery.ship || !shippingEnabled ? <Text style={{ color: C.sub, fontSize: 12 }}>Kan inte skickas, bara hämtas.</Text>
            : !sel.delivery.pickup ? <Text style={{ color: C.sub, fontSize: 12 }}>Kan inte hämtas, bara skickas.</Text> : null}
        </View>
      )}
      {overlay && (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18, textAlign: 'center' }}>{overlay.title}</Text>
          {overlay.text ? <Text style={{ color: '#fff', marginTop: 6, textAlign: 'center' }}>{overlay.text}</Text> : null}
        </View>
      )}
    </View>
  );
}

function MiniBtn({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={{ flex: 1, paddingVertical: 7, borderRadius: 7, backgroundColor: disabled ? '#ddd' : C.brand, alignItems: 'center' }}>
      <Text style={{ color: disabled ? '#888' : '#fff', fontWeight: '800', fontSize: 14 }}>{title}</Text>
    </Pressable>
  );
}
