# Draugskald – rozcestník

https://draugskald.github.io/ – jedna stránka pro návštěvníky ze sociálních sítí. Odkazy vedou jen na vlastnictví hudby (Gumroad, Amazon, merch) a audio přehrávače, nikdy zpět na sítě.

**Obsah se mění jen v [`data/site.yaml`](data/site.yaml).** HTML se ručně neupravuje. Pravidla viditelnosti (`enabled`, `active_from`, `active_until`, `season`, `labels`, `TODO`) jsou popsaná v hlavičce souboru.

Pořadí bloků je pevné: hlavička → hlavní karta → hudba napřímo (dárky a edice, Amazon) → merch → poslech → patička.

- Hlavní karta je aktivní dárek s nejvyšší `priority`. Ostatní aktivní dárky jsou pod ní.
- `evergreen_fallback` nastoupí, když neběží žádné sezónní okno.
- Položka s hodnotou `TODO` se nezobrazí. Build ji vypíše jako varování v GitHub Actions.
- Do stránky ani do `dist/` se nedostane nic vypnutého nebo budoucího (texty, odkazy ani obaly). Repo je ale veřejné, takže nezveřejněné obaly přidávej až s odkazem.

Build a nasazení: GitHub Actions po každém pushi do `main` a denně v 00:05 UTC.

Místně: `npm ci && npm test && npm run build`, nebo `node tools/build.cjs --day 2026-12-18 --out /tmp/nahled` pro náhled k jinému dni.
