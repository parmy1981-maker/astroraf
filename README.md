# AstroRaf.be

De website van AstroRaf: foto-albums, een blog, een shop en donaties.
Gewone HTML, CSS en JavaScript, zonder extra programma's om iets te bouwen.

## Waar staat wat?

```
index.html              Homepagina
fotos.html              Albums
blog.html               Blog (de verhalen staan hier zelf in)
shop.html               Shop, donaties en winkelmandje
privacy.html            Privacyverklaring
voorwaarden.html        Verkoopsvoorwaarden
admin.html              Inlogpagina

css/styles.css          Het uiterlijk van de hele site (inhoudstafel bovenaan)

js/algemeen/            Voor elke pagina
  i18n.js                 Alle teksten in 4 talen
  account-nav.js          Inloggen en uitloggen
  site-stats.js           Bezoeken tellen
  phone-readonly.js       Niet bewerken op een gsm
js/albums/              Foto's
  dynamic-albums.js       Albums opbouwen en beheren
  gallery.js              Albums en foto's bekijken
  home-gallery.js         De 6 populairste foto's op de homepagina
  likes.js                Hartjes
  newsletter.js           Formulier van de nieuwsbrief
js/shop/                Winkel
  shop.js                 Artikels tonen en beheren
  cart.js                 Winkelmandje en afrekenen
js/donaties/            De raket
  donation.js             Stand, vliegen en knoppen
  donation-scene.js       Tekeningen van de boerderij en de akker
  donation-scene-pixels.js  Dezelfde boerderij in pixelstijl (enkel via een testknop)
  donation-world.js       De plaatsen na de boerderij
  donation-show.js        Superlancering en bedankje
  donation-sound.js       Geluid
js/blog/blog.js         Filmpjes en kiezen op jaar en maand
js/beheer/              Enkel voor beheerders
  admin.js                Inlogpagina
  access-requests-panel.js  Gebruikersbeheer
  stats-panel.js          Statistieken
js/vendor/supabase.js   Programma van Supabase zelf: niet aanpassen

api/                    Draait op de server (Vercel), niet in de browser
  checkout/create-payment.js  Bestelling nakijken en betaling starten
  checkout/donation.js        Donatie starten of opvragen
  checkout/methods.js         Betaalmethodes ophalen bij Mollie
  checkout/webhook.js         Mollie meldt hier dat er betaald is
  checkout/order-status.js    Is de bestelling betaald?
  admin/access-requests.js    Gebruikersbeheer
  request-access.js           Toegang aanvragen
  newsletter.js               Nieuwsbrief in- en uitschrijven
  cron/keepalive.js           Houdt de database wakker

supabase/migrations/    Alle SQL, genummerd. Voer je zelf uit in Supabase.
foto's/                 Vaste foto's van de site. Sommige worden vanuit de
                        database gebruikt: wis er dus geen zomaar.
vercel.json             Beveiliging en plaats van de server (Londen)
PENDING_CHANGES.md      Logboek van wijzigingen en afspraken
docs/                   Oude geschiedenis (tot v1.6)
```

## Zelf iets aanpassen

| Ik wil... | Ga naar |
|---|---|
| een tekst wijzigen | `js/algemeen/i18n.js`, in alle 4 de talen. Pas ook de Nederlandse tekst in het HTML-bestand aan. |
| een kleur wijzigen | `css/styles.css`, hoofdstuk 1 |
| een verhaal op de blog zetten | `blog.html`, plus de teksten in `js/algemeen/i18n.js` |
| artikels, albums of foto's wijzigen | Niet in de code: log in op de site zelf |

Elk bestand begint met wat het doet, en bij elke functie staat een regel uitleg.
Regels die met `//` beginnen (of tussen `/*` en `*/` staan) zijn uitleg: de
computer slaat ze over.

## Afspraken

- Werk op de branch `pending-changes`: dat wordt een testversie op Vercel.
- Alles wat op `main` komt, staat meteen live op astroraf.be.
- Verplaats of hernoem je een bestand, pas dan ook de verwijzingen in de
  HTML-bestanden aan.
- Zet nooit wachtwoorden of geheime sleutels in de code. Die staan in Vercel.
  De sleutel die begint met `sb_publishable_` mag wel zichtbaar zijn.
