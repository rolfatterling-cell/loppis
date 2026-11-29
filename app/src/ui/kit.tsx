import React from 'react';
import {
  ActivityIndicator, Image, ImageStyle, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput,
  TextStyle, View, ViewStyle,
} from 'react-native';
import type { DisplayMode, ImageRef } from '../core/types';

export const C = {
  bg: '#f6f3ee', card: '#ffffff', ink: '#1f2a24', sub: '#5c6660', line: '#e3ddd3',
  brand: '#2f6f4f', brandInk: '#ffffff', accent: '#c4572a', danger: '#b3261e', ok: '#2e7d32', warn: '#9a6700',
  live: '#d32f2f', showcase: '#1565c0', offline: '#616161',
};

const SEED: Record<string, any> = {
  'table-julbordet': require('../../assets/seed/table-julbordet.jpg'),
  'table-kiruna': require('../../assets/seed/table-kiruna.jpg'),
  'table-kumla': require('../../assets/seed/table-kumla.jpg'),
  'p-tomte': require('../../assets/seed/p-tomte.jpg'),
  'p-angel': require('../../assets/seed/p-angel.jpg'),
  'p-lucia': require('../../assets/seed/p-lucia.jpg'),
  'p-lampglas': require('../../assets/seed/p-lampglas.jpg'),
  'p-vinkelslip': require('../../assets/seed/p-vinkelslip.jpg'),
  'p-palm': require('../../assets/seed/p-palm.jpg'),
};
export function imgSource(ref?: { uri: string } | null) {
  if (!ref) return undefined;
  if (ref.uri.startsWith('seed:')) return SEED[ref.uri.slice(5)];
  return { uri: ref.uri };
}
/** Webbadress för seed-bilder (används som "kamerabild" i demoläget). */
export function seedUri(key: string): string | null {
  const src = SEED[key];
  if (!src) return null;
  const r = Image.resolveAssetSource?.(src);
  return r?.uri ?? (typeof src === 'string' ? src : src?.uri ?? null);
}

export const kr = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')} kr`;

export function Screen({ children, scroll = true, style }: { children: React.ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  const inner = <View style={[s.inner, style]}>{children}</View>;
  if (!scroll) return <View style={s.screen}>{inner}</View>;
  return <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">{inner}</ScrollView>;
}

export function H1({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text accessibilityRole="header" style={[s.h1, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text accessibilityRole="header" style={[s.h2, style]}>{children}</Text>;
}
export function P({ children, style, muted, numberOfLines }: { children: React.ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[s.p, muted && { color: C.sub }, style]}>{children}</Text>;
}

export function Card({ children, style, onPress, label }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) {
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        style={({ pressed, hovered }: any) => [s.card, (pressed || hovered) && { borderColor: C.brand }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function Row({ children, style, wrap }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>;
}

type BtnKind = 'primary' | 'secondary' | 'danger' | 'ghost';
export function Button({ title, onPress, kind = 'primary', disabled, busy, style, small, label }: {
  title: string; onPress?: () => void; kind?: BtnKind; disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>; small?: boolean; label?: string;
}) {
  const bg = kind === 'primary' ? C.brand : kind === 'danger' ? C.danger : kind === 'secondary' ? '#fff' : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? '#fff' : C.brand;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ disabled: !!disabled || !!busy }}
      disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [
        s.btn, small && s.btnSmall, { backgroundColor: bg, borderColor: kind === 'ghost' ? 'transparent' : kind === 'secondary' ? C.brand : bg },
        (disabled || busy) && { opacity: 0.45 }, pressed && { opacity: 0.8 }, style,
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, placeholder, keyboardType, multiline, style, secure, autoFocus }: {
  label: string; value: string; onChangeText: (s: string) => void; placeholder?: string; keyboardType?: any; multiline?: boolean; style?: StyleProp<ViewStyle>; secure?: boolean; autoFocus?: boolean;
}) {
  return (
    <View style={[{ gap: 4, flexGrow: 1 }, style]}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#999"
        keyboardType={keyboardType} multiline={multiline} secureTextEntry={secure} autoFocus={autoFocus}
        style={[s.input, multiline && { minHeight: 80, textAlignVertical: 'top' }]} />
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
            style={[s.segItem, on && { backgroundColor: C.brand }]}>
            <Text style={{ color: on ? '#fff' : C.ink, fontWeight: '600', fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ text, color = C.sub, solid }: { text: string; color?: string; solid?: boolean }) {
  return (
    <View style={[s.badge, { borderColor: color, backgroundColor: solid ? color : 'transparent' }]}>
      <Text style={{ color: solid ? '#fff' : color, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

export function ModeBadge({ mode, closed }: { mode: DisplayMode; closed?: boolean }) {
  if (closed) return <Badge text="Stängt" color={C.offline} solid />;
  if (mode === 'live') return <Badge text="● Live" color={C.live} solid />;
  if (mode === 'showcase') return <Badge text="Skyltfönster" color={C.showcase} solid />;
  if (mode === 'paused') return <Badge text="Bild tillfälligt pausad" color={C.warn} solid />;
  return <Badge text="Sändning offline" color={C.offline} solid />;
}

export function SellerTypeBadge({ type }: { type: 'private' | 'business' }) {
  return <Badge text={type === 'private' ? 'Privatsäljare' : 'Företag'} color={type === 'private' ? C.accent : C.brand} />;
}

export function Thumb({ image, size = 72, style }: { image?: ImageRef | null; size?: number; style?: StyleProp<ImageStyle> }) {
  const src = imgSource(image);
  if (!src) return <View style={[{ width: size, height: size, borderRadius: 8, backgroundColor: '#eee' }, style as any]} />;
  return <Image accessibilityIgnoresInvertColors source={src} style={[{ width: size, height: size, borderRadius: 8, backgroundColor: '#eee' }, style]} />;
}

export function ErrorText({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <Text accessibilityRole="alert" style={{ color: C.danger, fontWeight: '600', marginVertical: 6 }}>{children}</Text>;
}

export function Loading() {
  return <View style={{ padding: 40, alignItems: 'center' }}><ActivityIndicator color={C.brand} /></View>;
}

export function Divider() { return <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />; }

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  inner: { width: '100%', maxWidth: 1100, alignSelf: 'center', padding: 16, gap: 12 },
  h1: { fontSize: 26, fontWeight: '800', color: C.ink },
  h2: { fontSize: 19, fontWeight: '700', color: C.ink, marginTop: 4 },
  p: { fontSize: 15, color: C.ink, lineHeight: 21 },
  card: { backgroundColor: C.card, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 14, gap: 8 },
  btn: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, minHeight: 46 },
  btnSmall: { paddingVertical: 7, paddingHorizontal: 12, minHeight: 36 },
  btnText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: C.sub },
  input: { borderWidth: 1, borderColor: '#cfc8bc', borderRadius: 10, paddingHorizontal: 12, paddingVertical: Platform.OS === 'web' ? 10 : 8, fontSize: 16, backgroundColor: '#fff', color: C.ink },
  seg: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', padding: 3, gap: 3, alignSelf: 'flex-start' },
  segItem: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8 },
  badge: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
});
