// iOS/Android: i piloten körs kameraläget i telefonens webbläsare, där
// ansiktsmaskningen finns. Inbyggt kameraläge i appen återstår.
import React from 'react';
import { View } from 'react-native';
import { P } from '../ui/kit';

export function CameraStreamer(_: { token: string; onStopped?: (reason?: string) => void; compact?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <P>Kameraläget körs i piloten i telefonens webbläsare (Safari eller Chrome), där bilden ansiktsmaskas innan den sänds.</P>
      <P muted>Öppna webbadressen /camera i telefonens webbläsare och ange parningskoden.</P>
    </View>
  );
}
