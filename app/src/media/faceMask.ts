// Inbyggd app (iOS/Android): ansiktsmaskning på enheten är inte byggd ännu.
// Enligt MASK-03 publiceras därför inga bilder från appen förrän maskning finns
// (planerat: serverbaserad maskning eller ML Kit/Vision på enheten).
export interface MaskRect { x: number; y: number; w: number; h: number }
export const maskingSupported = false;
export async function loadDetector(): Promise<never> { throw new Error('Ansiktsmaskning finns ännu inte i mobilappen. Använd webbläsaren.'); }
export async function maskCanvas(_c: unknown, _extra: MaskRect[] = []): Promise<{ faces: number }> { throw new Error('Ej tillgängligt i mobilappen.'); }
export async function maskImageUri(_uri: string, _extra: MaskRect[] = [], _maxSide = 1400): Promise<{ uri: string; width: number; height: number; faces: number }> {
  throw new Error('Ansiktsmaskning finns ännu inte i mobilappen. Bilden förblir opublicerad. Ladda upp via webben.');
}
