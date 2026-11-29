// Säljaren ramar in varor i bilden genom att dra en rektangel (LIVE-02, BILD-01).
// Fungerar med mus på webben och med fingret i appen.
import React, { useRef, useState } from 'react';
import { GestureResponderEvent, Image, Pressable, Text, View } from 'react-native';
import type { Hotspot } from '../core/types';


export interface Rect { x: number; y: number; w: number; h: number }

export function HotspotEditor({ source, aspect, hotspots, names, onDrawn, onRemove, drawColor = '#ffeb3b', emptyText }: {
  source: any; aspect: number; hotspots: Hotspot[]; names: Record<string, string>;
  onDrawn: (r: Rect) => void; onRemove?: (productId: string) => void; drawColor?: string; emptyText?: string;
}) {
  const box = useRef<any>(null);
  const origin = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [cur, setCur] = useState<{ x: number; y: number } | null>(null);

  const rel = (e: GestureResponderEvent) => {
    const o = origin.current;
    return {
      x: Math.min(1, Math.max(0, (e.nativeEvent.pageX - o.x) / o.w)),
      y: Math.min(1, Math.max(0, (e.nativeEvent.pageY - o.y) / o.h)),
    };
  };
  const measure = (cb: () => void) => {
    box.current?.measure((_x: number, _y: number, w: number, h: number, px: number, py: number) => { origin.current = { x: px, y: py, w, h }; cb(); });
  };

  const rect = start && cur ? {
    x: Math.min(start.x, cur.x), y: Math.min(start.y, cur.y), w: Math.abs(cur.x - start.x), h: Math.abs(cur.y - start.y),
  } : null;

  return (
    <View ref={box}
      style={{ width: '100%', aspectRatio: aspect, backgroundColor: '#222', borderRadius: 12, overflow: 'hidden', userSelect: 'none' } as any}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => { const ev = { nativeEvent: { pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY } } as any; measure(() => { const p = rel(ev); setStart(p); setCur(p); }); }}
      onResponderMove={(e) => { if (start) setCur(rel(e)); }}
      onResponderRelease={() => {
        if (rect) {
          // Ett tryck utan dragning ger en standardruta runt punkten (smidigt på mobil)
          const r = rect.w < 0.03 || rect.h < 0.03
            ? { x: Math.max(0, rect.x - 0.08), y: Math.max(0, rect.y - 0.1), w: 0.16, h: 0.2 }
            : rect;
          onDrawn(r);
        }
        setStart(null); setCur(null);
      }}>
      {source ? <Image source={source} resizeMode="stretch" style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }} /> : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff' }}>{emptyText ?? 'Ingen bild'}</Text></View>
      )}
      {hotspots.map((h) => (
        <View key={h.productId} pointerEvents="box-none" style={{ position: 'absolute', left: `${h.x * 100}%`, top: `${h.y * 100}%`, width: `${h.w * 100}%`, height: `${h.h * 100}%`, borderWidth: 2.5, borderColor: '#4caf50', borderRadius: 8 }}>
          <View style={{ position: 'absolute', top: -2, left: -2, backgroundColor: '#4caf50', paddingHorizontal: 6, paddingVertical: 2, borderBottomRightRadius: 6, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }} numberOfLines={1}>{names[h.productId] ?? 'Vara'}</Text>
            {onRemove && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Ta bort markering ${names[h.productId] ?? ''}`} onPress={() => onRemove(h.productId)}>
                <Text style={{ color: '#fff', fontWeight: '900' }}>✕</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
      {rect && (
        <View pointerEvents="none" style={{ position: 'absolute', left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%`, borderWidth: 2.5, borderColor: drawColor, borderStyle: 'dashed', backgroundColor: drawColor + '33' }} />
      )}
      <View pointerEvents="none" style={{ position: 'absolute', bottom: 6, right: 8, backgroundColor: '#0009', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
        <Text style={{ color: '#fff', fontSize: 11, fontWeight: '600' }}>Dra en ruta runt en vara</Text>
      </View>
    </View>
  );
}

