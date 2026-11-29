import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppHeader } from '../ui/AppHeader';
import { C } from '../ui/kit';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ header: () => <AppHeader />, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="camera" options={{ headerShown: false }} />
      </Stack>
    </SafeAreaProvider>
  );
}
