# App dei rider

App iPhone e Android per chi porta le consegne del ristorante, costruita con Expo. Il rider vede le consegne libere delle
sue filiali e le sue, le prende, chiama il cliente, apre il navigatore, consegna e registra i contanti. Il server è il sito
(repository `ristorante`): dal suo tabellone ordini il ristorante assegna, passa, toglie e risponde ai problemi.

## Avvio in sviluppo

Prima il sito, su un database locale di prova, dalla **sua** cartella (serve la parte dei rider, `src/app/api/rider`):

```bash
npm run dev -- -p 3220
```

Poi l'app, da questa:

```bash
npm install
```

```bash
npm run ios
```

`.env.local` (non salvato in git) contiene l'indirizzo del sito:

```
EXPO_PUBLIC_API_URL=http://localhost:3220
```

Su un telefono vero `localhost` è il telefono: usare l'indirizzo del computer nella rete.
Per entrare serve un dipendente con accesso «Rider» e almeno una filiale di consegna (Risorse umane, Dipendenti).

`ios/` e `android/` sono generate da `npx expo prebuild` a partire da `app.config.ts`: non vanno modificate a mano.

## Com'è fatta

| Cartella | Contenuto |
| --- | --- |
| `src/app` | Le schermate (expo-router) |
| `src/ui` | Componenti e colori, gli stessi dell'app clienti |
| `src/state` | Richieste al server, accesso, elenco, coda delle azioni, memoria del telefono |
| `src/logic` | Regole pure |
| `src/texts` | Testi in italiano, inglese e arabo |
| `site` | Copie di moduli del sito: **non modificarle qui** |
| `test` | Prove, con un telefono e un server finti |

- `~/…` è `src/`, `@/…` è `site/`. Le copie dal sito (tipi e regole dei rider, denaro) sono elencate in `dev/site.mjs`:
  dopo una modifica al sito, `npm run site` le riallinea.
- **Mai un incasso perso né contato due volte.** «Ritirato», «consegnato» e «problema» sono salvati sul telefono prima di
  partire, con una chiave propria, e ripetuti finché il server non risponde (`src/state/work.ts`). Il server applica ogni
  chiave una volta. La coda sopravvive alla chiusura dell'app e all'accesso scaduto, e resta di chi l'ha creata.
- **«Prendi» e «lascia» non vanno in coda**: senza la risposta del server non valgono.
- **Dati dei clienti.** Decide il server chi vede cosa e fino a quando. Sul telefono resta solo l'ultimo elenco, per chi
  riapre l'app senza rete: si cancella uscendo e non si mostra più dopo due ore.
- L'elenco si aggiorna ogni 20 secondi, solo ad app aperta: le notifiche non ci sono ancora.
- **Arabo.** Il verso di lettura si cambia solo riavviando l'app: lo fa da sola (`src/state/session.ts`).

## Controlli

```bash
npm run site:check && npm run typecheck && npm run lint && npm test
```

`site:check` confronta le copie con il sito, cercato in `../ristorante` o nella cartella indicata da `SITE_DIR` in
`.env.local`. Senza il sito fallisce e lo dice; `npm test` invece segna quella sola prova come saltata.
