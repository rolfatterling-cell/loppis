# InstantView Shop: MVP

Digitala loppisbord med livebild, skyltfönster och gemensam varusökning, byggt utifrån
*Systemspecifikation InstantView Shop v1.4* och presentationen *Innovativ e-handel* (bild 14–20).

En enda kodbas (Expo / React Native) ger **webbapp, iOS-app och Android-app**. Affärslogiken
ligger i `app/src/core/` och körs både i servern och i appens demoläge.

```
app/            Expo-appen (webb + iOS + Android)
  src/app/      skärmar (Expo Router, en fil per sida)
  src/core/     affärslogik: sök, öppettider, lager, order, betalning, avräkning
  src/media/    kameraläge och ansiktsmaskning
  public/       ansiktsdetektorn (MediaPipe) som laddas i webbläsaren
server/         Node-server: API, realtid och livebild över WebSocket
  test/         automatiska tester enligt godkännandeproven
```

## Kom igång

Kräver Node 20 eller senare.

**Demoläge (utan server, data sparas i webbläsaren):**

```bash
cd app
npm install
npx expo start --web
```

**Med server (flera användare och enheter, riktig realtid):**

```bash
cd app && npm install && npm run build:web:server
cd ../server && npm install && npm start      # http://localhost:8787
```

**Mobilappen:** `cd app && npx expo start` och skanna QR-koden med Expo Go, eller bygg med
EAS: `npx eas-cli build --platform all`. Sätt `EXPO_PUBLIC_API_URL` i `eas.json` till serverns adress.

**Tester:** `cd server && npm test` (9 tester, alla gröna).

Logga in genom att välja en testanvändare (köpare, säljare, admin för marknadsplats A eller B,
plattformsägare). Kameraläget nås via `/camera`; välj *Demobild* om datorn saknar kamera.

## Vad som är byggt

| Område | Spec | Status |
|---|---|---|
| Gemensam sökning: Denna marknadsplats / Nära en ort (radie) / Hela Sverige (bara frakt, postnummerkontroll), ”tomte” hittar ”tomtar”, filter frakt/hämtning | SÖK-01..05 | Klart, test T6 |
| Loppisbord med klickbara markeringar, hover visar namn och pris, tryck ger Info / Köp / Hämta, SÅLD och RESERVERAD i bilden, textbaserad produktlista | LIVE-03..05, BILD-02, APP-01 | Klart |
| Skyltfönster: ladda upp foto, automatisk ansiktsmaskning, extra manuell mask, rita rutor runt varor, bild och markeringar publiceras samtidigt | BILD-01..04, MASK-02 | Klart på webben |
| Livesändning från webbkamera eller parad mobil (engångskod), maskning av varje bildruta, ”Bild tillfälligt pausad” om maskningen inte fungerar, offline-läge, markeringar döljs efter vinkeländring tills de bekräftats | LIVE-01..03, MASK-01, MASK-03, T7 | Klart i webbläsaren (även mobilens) |
| Kassa med reservation i ett lagersteg, 10 min reservationstid, simulerad betalpartner, idempotenta betalbesked, sent besked för såld vara återbetalas | ORD-01..03 | Klart, test T3 |
| Hämtning med utlämningskod som bara kan kvitteras en gång, frakt med spårning, retur och återbetalning, försäljning på plats med samma lagerkontroll | ORD-04..06 | Klart, test T4 |
| Avräkning per säljare och fakturaunderlag per marknadsplats (hyra + transaktionsavgifter) | EKO-01, BO-07 | Klart |
| Öppettider: alltid öppet eller veckoschema, över midnatt, datumundantag, tillfällig stängning, arv marknadsplats → säljare → bord, skyltfönster eller meddelande efter stängning, köp spärras på servern | TID-01..05 | Klart, test T12/T13 |
| Backoffice: skapa marknadsplats (återupptagbart), förhandskontroll, status utkast/provdrift/aktiv/pausad/avslutad, avtalsgränser, export | BO-01..06, BO-08 | Grundversion |
| Kundseparering: roller per marknadsplats, kontroll vid varje skyddad åtgärd, realtidshändelser utan privata uppgifter | ISO-01, ISO-02 | Klart, test T1 |
| Privatsäljare utan organisationsnummer, säljartyp på produktkortet, följ säljare | Roller, APP-01 | Klart |

## Vad som återstår före pilot

1. **Riktig inloggning** (BankID eller e-post) med MFA för administratörer. Nu väljer man testanvändare.
2. **Betalpartner** (t.ex. Stripe Connect, Adyen eller Klarna) med Swish och kort, webhook-signering och utbetalning till säljare.
3. **Databas och drift:** Postgres med separat databas per marknadsplats (ISO-03), backup och återställning (T5), övervakning (DR-04).
4. **Videodistribution:** piloten skickar maskade JPEG-bilder ca 2 per sekund över WebSocket. För 100 tittare och flytande video behövs WebRTC/HLS via t.ex. LiveKit eller Mux.
5. **Ansiktsmaskning i produktionsklass:** MediaPipe körs nu i webbläsaren och söker i flera skalor. Den hittar små och halvprofil-ansikten men ger ibland falsklarm och är inte verifierad mot T10. Maskning i de inbyggda apparna saknas (där kan bilder inte publiceras ännu).
6. **AI-förslag** på produktnamn och kategori när säljaren ramar in en vara (LIVE-02).
7. **Inbyggt kameraläge i appen** (expo-camera). Nu sänder telefonen via sin webbläsare.
8. E-post och push-aviseringar, QR-kod för parning, egen domän med HTTPS-kontroll, villkor och GDPR-export per kund.

## Beslut som behövs (från specens ”Beslut inför offert”)

- Egen app per hyreskund i appbutikerna, eller en gemensam app (byggt så nu, ISO-04)?
- Vem är avtalspart mot köparen och tar emot betalningen, och vilken betalpartner?
- Var ska tjänsten driftas (svensk/EU-molnleverantör)?
