import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Link, router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMe } from '../api/hooks';
import { mode } from '../api/client';
import { C } from './kit';

const canBack = () => { try { return router.canGoBack(); } catch { return false; } };

export function AppHeader() {
  const me = useMe();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const roles = me?.roles ?? [];
  const isSeller = roles.some((r) => r.role === 'seller');
  const adminMp = roles.find((r) => r.role === 'mp_admin') as { marketplaceId: string } | undefined;
  const isPlatform = roles.some((r) => r.role === 'platform_admin');
  const links: { href: string; label: string }[] = [{ href: '/', label: 'Sök' }];
  if (me) links.push({ href: '/orders', label: 'Mina köp' });
  if (isSeller || (me && !adminMp && !isPlatform)) links.push({ href: '/sell', label: 'Sälj' });
  if (adminMp) links.push({ href: `/admin/${adminMp.marketplaceId}`, label: 'Administration' });
  if (isPlatform) links.push({ href: '/backoffice', label: 'Backoffice' });

  return (
    <View style={{ paddingTop: insets.top, backgroundColor: C.brand }}>
      <View style={{ maxWidth: 1100, width: '100%', alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {path !== '/' && canBack() ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Tillbaka" onPress={() => router.back()} style={{ paddingHorizontal: 8, paddingVertical: 4 }}>
            <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800' }}>‹</Text>
          </Pressable>
        ) : null}
        <Link href="/" accessibilityRole="link">
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '900', marginRight: 8 }}>InstantView<Text style={{ fontWeight: '400' }}> Shop</Text></Text>
        </Link>
        <View style={{ flexDirection: 'row', gap: 2, flexWrap: 'wrap', flexGrow: 1 }}>
          {links.map((l) => {
            const on = l.href === '/' ? path === '/' : path.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href as any} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: on ? '#ffffff2a' : 'transparent' }}>
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{l.label}</Text>
              </Link>
            );
          })}
        </View>
        <Link href="/login" style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#ffffff66' }}>
          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{me ? me.name : 'Logga in'}</Text>
        </Link>
      </View>
      {mode === 'local' && (
        <View style={{ backgroundColor: '#fff4d6', paddingVertical: 3 }}>
          <Text style={{ textAlign: 'center', fontSize: 12, color: '#6b5200' }}>Demoläge: data sparas i den här webbläsaren. Betalningar är simulerade.</Text>
        </View>
      )}
    </View>
  );
}
