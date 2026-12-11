# Leerlingroute van start tot score

## BLOKKADES

- **Opgelost in #204:** de toetsenbordproeven bereiken nu de score en worden niet meer overgeslagen. Hieronder staat de situatie ten tijde van de audit.
- **Alleen toetsenbord loopt vast bij het plaatsen van de persoonsvorm.** De leerling kan de zin kiezen, knippen en het PV-label selecteren. Een volledige ronde met Tab bereikt het PV-blokje nergens. De eerste controle, feedback, tweede poging en score zijn daardoor voor deze invoer niet uitgevoerd. De toetsenbordtests bewijzen waar de route stopt. Playwright registreert deze negen proeven na de screenshot als overgeslagen (`skipped`).
- De negen combinaties van schermformaat en invoer zijn browserproeven. Er zijn geen fysieke apparaten of leerlingen gebruikt. Touch omvat tikken met geëmuleerde aanraakpunten. Vingerslepen, een schermtoetsenbord dat ruimte inneemt en de frequentie van onbedoelde aanrakingen zijn niet gemeten.
- Het corpus van niveau 0, 2 en 4 bevat geen meerwoordige PV-chunk. Zin 109 heeft de langste PV-tekst binnen deze niveaus, **verduidelijkte** (14 letters), met een apart, zes woorden lang zinsdeel ernaast.
- De sessie draaide met GPT-6.2 Astra op redeneerniveau `xhigh`. Het issue vroeg `high`.

## Proefopzet en bewijs

Op de gewone startpagina kiest de test een niveau en via **Kies zinnen** één ingebouwde zin. Elke proef begint in een schoon browserprofiel met fictieve leerlinggegevens. Na het knippen zet de test de PV en, vanaf niveau 1, het gezegdetype. De eerste poging benoemt het onderwerp opzettelijk als bijwoordelijke bepaling. De leerling kan die ene fout in dezelfde zin herstellen en opnieuw controleren. De proef eindigt bij de sessiescore. Dat maakt het effect van één fout op feedback en score vergelijkbaar tussen schermen.

| Niveau | Zin | Wat de proef zichtbaar maakt |
|---|---|---|
| 0 | 5001 · Wij voetballen elke woensdag. | Drie blokjes. De PV heeft nog geen WG/NG-keuze. |
| 2 | 109 · In de toelichting op het wetsvoorstel verduidelijkte de minister gisteren een aantal kernbegrippen. | Lange PV met een aparte WG-rij. De blokken nemen op de kleinere schermen meerdere regels in. |
| 4 | 400 · Omdat ik verkouden ben, werk ik vandaag thuis. | De bijzin krijgt eerst een hoofdlabel en dan de functie BWB. Ook ‘vandaag’ en ‘thuis’ zijn afzonderlijke blokken. |

| Viewport in CSS-pixels | Muis · slepen | Touch · tik op rol en blok | Alleen toetsenbord |
|---|---|---|---|
| Chromebook · 1366 × 768 | 3 tot score | 3 tot score | 3 tot PV-keuze |
| Laptop · 1920 × 1080 | 3 tot score | 3 tot score | 3 tot PV-keuze |
| Tablet liggend · 1024 × 768 | 3 tot score | 3 tot score | 3 tot PV-keuze |

De PR verwijst naar de download met de screenshots. De bestandsnamen hieronder zijn ook lokaal terug te vinden onder `test-results/` na `npm run test:e2e`. Elke PNG toont de viewport op het moment van handelen. Bij de eerste feedback registreert een JSON-bestand de scrollpositie en de positie van de feedbackbanner, het onderwerp en de verwijderknop op de PV. Het script gebruikt echte muis-, aanraak- of toetsenbordacties. De zinsdata bepalen de bedoelde antwoordvolgorde. [Playwright-proef](../e2e/leerlingroute.e2e.ts)

Direct na de eerste controle stonden in alle achttien muis- en touchproeven zowel de feedbackbanner als het fout benoemde onderwerp volledig in beeld. De banner begon op y=156 en eindigde op y=206. Het onderwerp viel tussen y=508 en y=638. De pagina stond bovenaan. Op de liggende tablet vult zin 400 wel het scherm tot aan de onderrand. De knoppen onder de zin vragen daar na controle om scrollen. Vergelijk `tablet-touch-400-06-feedback.png` met `laptop-muis-109-06-feedback.png`. Deze meting betreft de eerste fout in de drie gekozen zinnen.

## Bevindingen op volgorde van didactische impact

### 1. Een toetsenbordleerling kan geen antwoord indienen

Bij zin 5001 kan de leerling ‘Wij | voetballen | elke woensdag’ knippen en met Enter **Persoonsvorm** kiezen. Ook na een hele ronde met Tab blijft het label geselecteerd, het blok ‘voetballen’ leeg en **Controleer** uitgeschakeld. Hiermee verliest ook een leerling die de PV weet de toegang tot grammaticale feedback. De rolknop verwerkt Enter en spatie. Het doelblok verwerkt klikken en drops, maar heeft geen tabstop of toetsactie. [WordChip.tsx:53](../src/components/WordChip.tsx#L53) · [DropZone.tsx:155](../src/components/DropZone.tsx#L155)

Screenshot: `chromebook-toetsenbord-5001-05-geblokkeerd.png`.

### 2. Een tik op de kop of een mislukte sleepbeweging wist het antwoord

Na de herstelvraag bij ‘de minister’ kiest de leerling **Onderwerp** en tikt op **Bijwoordelijke Bepaling** in de kop van datzelfde blok. De kop wordt leeg, de herstelvraag verdwijnt en Onderwerp blijft geselecteerd. Pas na een extra tik op het woord verschijnt het nieuwe label. Hier ontstaat een leeg antwoord terwijl de leerling zowel de juiste rol als het juiste zinsdeel aanwees. De kop onderschept de klik en verwijdert de benaming. Verwijderen wist ook het controleresultaat. Op de PV staan bovendien kleine verwijderknoppen naast de rol en het gezegdetype (16 × 16 CSS-pixels vóór animatie). De proef toont het effect van de tik op de kop. Hoe vaak vingers het kruisje onbedoeld raken, vraagt een proef met leerlingen. [DropZone.tsx:245](../src/components/DropZone.tsx#L245) · [DropZone.tsx:213](../src/components/DropZone.tsx#L213) · [useTrainer.ts:1051](../src/hooks/useTrainer.ts#L1051)

Met de muis levert het verplaatsen van een bestaand label een vergelijkbaar probleem op. De test sleept de foutieve benaming van ‘de minister’ naar de paginatitel en laat los. Het bronblok raakt leeg zodra de browser meldt dat er geen doel is geraakt. Een leerling die het bedoelde doel mist, moet de oorspronkelijke plaatsing reconstrueren. [DropZone.tsx:242](../src/components/DropZone.tsx#L242)

Screenshots van de mis-drop: `chromebook-muis-109-06-feedback.png` en `chromebook-muis-109-06b-na-misdrop.png`. Vóór en na de tik: `chromebook-touch-109-06-feedback.png` en `chromebook-touch-109-06b-na-tik-op-kop.png`.

### 3. Het instapniveau toont zelfs bijzin en bijstelling

Bij ‘Wij voetballen elke woensdag’ staan onder meer WG, NG, Bijzin en Bijstelling in het palet. De beginnende leerling moet dus kiezen tussen termen die pas later worden onderwezen. De niveautabel geeft Instap vijf rollen. Bij het ophalen ervan behandelt de werkbalk het getal 0 als een lege niveaukeuze en toont alle groepen. [constants.ts:127](../src/constants.ts#L127) · [TrainerScreen.tsx:597](../src/screens/TrainerScreen.tsx#L597) · [TrainerScreen.tsx:608](../src/screens/TrainerScreen.tsx#L608)

Screenshot: `chromebook-toetsenbord-5001-04-benoemen.png`.

### 4. Na volledig herstel ziet de leerling de oude score zonder toelichting

Bij zin 109 meldt de tweede controle dat alle zinsdelen goed zijn. Na **Volgende** toont de sessie ‘4 van de 5 zinsdelen goed’ en ‘Eigen record — 80%’. Dit kan de indruk wekken dat ‘de minister’ nog steeds verkeerd is. De app telt voor de sessie uitsluitend de eerste controle. Het scorescherm noemt het moment van meten niet bij dit cijfer. [useTrainer.ts:1338](../src/hooks/useTrainer.ts#L1338) · [ScoreScreen.tsx:357](../src/screens/ScoreScreen.tsx#L357)

Screenshots: `chromebook-muis-109-08-hersteld.png` en `chromebook-muis-109-09-score.png`.

### 5. De duidelijke vervolgknop verlaat de zin al na de eerste fout

De oranje melding vraagt om opnieuw te proberen. De blauwe knop **Volgende** staat dan al naast **Controleer**. Om de herstelvraag te gebruiken moet de leerling terug naar het rollenpalet en daarna naar het foute blok. De expliciete knop **Opnieuw proberen** verschijnt pas na het tonen van het antwoord. Een leerling die de opvallende vervolgknop volgt, mist de oefening waarvoor de feedback bedoeld was. Dit is een risico afgeleid uit de zichtbare keuzes. De audit meet geen doorklikgedrag van leerlingen. [TrainerScreen.tsx:244](../src/screens/TrainerScreen.tsx#L244) · [TrainerScreen.tsx:523](../src/screens/TrainerScreen.tsx#L523)

Screenshot: `laptop-muis-109-06-feedback.png`.

## Vijf keuzes voor vervolgwerk

| Prioriteit | Voorgestelde verbetering | Verwachte winst | Wat blijft gelden |
|---|---|---|---|
| 1 | Maak ieder plaatsingsdoel bereikbaar en herkenbaar met het toetsenbord. Laat Enter of spatie een geselecteerde rol plaatsen, ook in de WG/NG- en bijzinrij. | De leerling kan met één invoermethode van knippen tot herpoging en score komen. | PV eerst, verplichte gezegdekeuze vanaf niveau 1 en dezelfde evaluator. |
| 2 | Laat een geselecteerd label op de hele blokkop de oude rol vervangen. Behoud het label bij een mislukte drop en geef verwijderen een eigen, ruim aanraakdoel. | Eén gerichte tik verwerkt de grammaticale correctie. | Rollen en zinsdeelgrenzen blijven onafhankelijk te wijzigen. |
| 3 | Laat het rollenpalet bij Instap de bestaande niveautabel gebruiken. | Minder onbekende labels concurreren om aandacht tijdens de eerste oefeningen. | Alle toepasselijke rollen blijven tegelijk beschikbaar. |
| 4 | Benoem het cijfer als ‘Eerste poging’ en toon bij de zin wanneer de tweede controle volledig goed was. | De leerling kan de score rijmen met de zojuist ontvangen bevestiging. | De eerste poging blijft de bron voor de sessiescore. |
| 5 | Geef bij een fout de correctie op de huidige zin visueel voorrang. Verbind de herstelvraag met het blok waarop de leerling verder kan werken. | De tweede poging is vindbaar zonder het antwoord te hoeven bekijken. | De leerling kan doorgaan of zelf kiezen het antwoord te tonen. |
