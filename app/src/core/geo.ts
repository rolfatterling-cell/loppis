// Enkel ortstabell för piloten. I produktion ersätts den av en
// geokodningstjänst för ort och postnummer (SÖK-01).
export interface Place { name: string; lat: number; lng: number; postcodes: string[] }

export const PLACES: Place[] = [
  { name: 'Stockholm', lat: 59.33, lng: 18.07, postcodes: ['10', '11', '12', '13', '14', '15', '16', '17', '18', '19'] },
  { name: 'Uppsala', lat: 59.86, lng: 17.64, postcodes: ['75'] },
  { name: 'Örebro', lat: 59.274, lng: 15.207, postcodes: ['70'] },
  { name: 'Kumla', lat: 59.128, lng: 15.143, postcodes: ['692'] },
  { name: 'Hallsberg', lat: 59.066, lng: 15.11, postcodes: ['694'] },
  { name: 'Askersund', lat: 58.879, lng: 14.903, postcodes: ['696'] },
  { name: 'Lindesberg', lat: 59.594, lng: 15.23, postcodes: ['711'] },
  { name: 'Nora', lat: 59.519, lng: 15.039, postcodes: ['713'] },
  { name: 'Västerås', lat: 59.61, lng: 16.55, postcodes: ['72'] },
  { name: 'Eskilstuna', lat: 59.37, lng: 16.51, postcodes: ['63'] },
  { name: 'Karlstad', lat: 59.4, lng: 13.51, postcodes: ['65'] },
  { name: 'Göteborg', lat: 57.71, lng: 11.97, postcodes: ['40', '41', '42', '43'] },
  { name: 'Borås', lat: 57.72, lng: 12.94, postcodes: ['50'] },
  { name: 'Malmö', lat: 55.6, lng: 13.0, postcodes: ['20', '21'] },
  { name: 'Lund', lat: 55.7, lng: 13.19, postcodes: ['22'] },
  { name: 'Halmstad', lat: 56.67, lng: 12.86, postcodes: ['30'] },
  { name: 'Linköping', lat: 58.41, lng: 15.62, postcodes: ['58'] },
  { name: 'Norrköping', lat: 58.59, lng: 16.19, postcodes: ['60'] },
  { name: 'Jönköping', lat: 57.78, lng: 14.16, postcodes: ['55'] },
  { name: 'Växjö', lat: 56.88, lng: 14.81, postcodes: ['35'] },
  { name: 'Kalmar', lat: 56.66, lng: 16.36, postcodes: ['39'] },
  { name: 'Karlskrona', lat: 56.16, lng: 15.59, postcodes: ['37'] },
  { name: 'Visby', lat: 57.64, lng: 18.29, postcodes: ['62'] },
  { name: 'Gävle', lat: 60.67, lng: 17.14, postcodes: ['80'] },
  { name: 'Falun', lat: 60.61, lng: 15.63, postcodes: ['79'] },
  { name: 'Sundsvall', lat: 62.39, lng: 17.31, postcodes: ['85'] },
  { name: 'Östersund', lat: 63.18, lng: 14.64, postcodes: ['83'] },
  { name: 'Umeå', lat: 63.83, lng: 20.26, postcodes: ['90'] },
  { name: 'Luleå', lat: 65.58, lng: 22.15, postcodes: ['97'] },
  { name: 'Kiruna', lat: 67.856, lng: 20.225, postcodes: ['981'] },
];

export const normalizePostcode = (s: string) => s.replace(/\D/g, '');
export const isValidPostcode = (s: string) => /^\d{5}$/.test(normalizePostcode(s));

export function findPlace(input: string): Place | null {
  const s = input.trim();
  if (!s) return null;
  const pc = normalizePostcode(s);
  if (/^\d{3,5}$/.test(pc)) {
    return (
      PLACES.find((p) => p.postcodes.some((x) => x.length === 3 && pc.startsWith(x))) ??
      PLACES.find((p) => p.postcodes.some((x) => x.length === 2 && pc.startsWith(x))) ??
      null
    );
  }
  const lower = s.toLocaleLowerCase('sv');
  return PLACES.find((p) => p.name.toLocaleLowerCase('sv') === lower)
    ?? PLACES.find((p) => p.name.toLocaleLowerCase('sv').startsWith(lower)) ?? null;
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function shipsToPostcode(shipsTo: 'all' | string[], postcode: string): boolean {
  if (shipsTo === 'all') return true;
  const pc = normalizePostcode(postcode);
  return shipsTo.some((p) => pc.startsWith(p));
}
