# Draugskald – rozcestník

https://draugskald.github.io/ – jedna stránka pro návštěvníky ze sociálních sítí. Odkazy vedou jen na vlastnictví hudby (Gumroad, Amazon, merch) a audio přehrávače, nikdy zpět na sítě.

**Obsah se mění jen v [`data/site.yaml`](data/site.yaml).** HTML se ručně neupravuje. Pravidla viditelnosti (`enabled`, `active_from`, `active_until`, `season`, `labels`, `TODO`) jsou popsaná v hlavičce souboru.

Pořadí bloků je pevné: hlavička (wordmark + jedna věta) → hlavní karta → další dary a edice (jen když jsou) → merch → vedlejší karta předplatného → tichý poslech → patička (AI text, DD, e-mail). Amazon je vypnutý, dokud nebude kurátorské kritérium.

Vzhled: `style.css`, šířka 480 px, antracit #121214 se zrnem, kámen #1B1B1F, jantar #D4882A jen pro hlavní tlačítko a sezónní štítek, písmo Cuprum z Google Fonts.

- Hlavní karta je aktivní dar s nejvyšší `priority`, který už smí být nahoře (`hero_from`). Ostatní aktivní dary jsou pod ní.
- `evergreen_fallback` nastoupí, když neběží žádné sezónní okno.
- Položka s hodnotou `TODO` se nezobrazí. Build ji vypíše jako varování v GitHub Actions.
- Do stránky ani do `dist/` se nedostane nic vypnutého nebo budoucího (texty, odkazy ani obaly). Repo je ale veřejné, takže nezveřejněné obaly přidávej až s odkazem.

Build a nasazení: GitHub Actions po každém pushi do `main` a denně v 00:05 UTC.

Místně: `npm ci && npm test && npm run build`, nebo `node tools/build.cjs --day 2026-12-18 --out /tmp/nahled` pro náhled k jinému dni.
- Předplatné (`subscribe` v `data/site.yaml`): vedlejší karta bez obalu, jen od `active_from` (19. 12. 2026). Jediná výjimka ze zákazu odkazů na sítě je přesný tvar `https://www.facebook.com/<číslice>/subscribe/` u této položky (`SUBSCRIBE` v `site.js`); v textu se síť nejmenuje.

## Měření (bez cookies)

- Počítadlo GoatCounter, adresa v `data/site.yaml` → `analytics.goatcounter`. Prázdné nebo `TODO` = žádný skript.
- Návštěvy: bio odkazy nesou `utm_source=<síť>&utm_medium=bio&utm_campaign=rozcestnik`, GoatCounter je ukazuje v přehledu Campaigns.
- Kliky: události `klik-<položka>-<síť>` (např. `klik-svetlo-na-prahu-instagram`, `klik-spotify-facebook`); bez UTM je síť `primo`.
- Odchod na Gumroad a na promo odkaz předplatného (`utm_campaign=predplatne`) dostane `utm_source=rozcestnik&utm_medium=<síť návštěvy>&utm_campaign=<id položky>`. Ostatní odkazy beze změny.
- Anglický rozcestník alba je vlastní stránka `/en/` (`en_album` v `data/site.yaml`): poslech nahoře, koupě až dole, bez českého dárku a předplatného. Odkaz prvního komentáře nese `utm_source=<kus>-<datum>&utm_medium=first-comment&utm_campaign=vanaheimr-en`, takže GoatCounter oddělí návštěvy i kliky podle kusu. YouTube kanál je v `en_album.links` jediná povolená výjimka ze zákazu sítí vedle subscribe.
