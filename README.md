# Draugskald Pages

Fan-facing page. Change public offers in `catalog.json`, not in the markup. Keep private links and assets out of this public repository even when an item is disabled.

- `enabled`: true only when the verified destination can be linked publicly.
- `window`: `{"type":"advent"}` runs from the first Advent Sunday through December 24 in Prague. Use `{"type":"dates","from":"YYYY-MM-DD","through":"YYYY-MM-DD"}` for custom dates; both endpoints are inclusive, and one may be omitted.
- `priority`: the highest active offer is featured. Other active offers go below it. A ready evergreen gift fills the featured slot when none are active. Until it has a public destination, the newsletter is the fallback.
- `evergreen` and entries in `offers`: provide Czech and English `title`, `label`, `description`, and `cta`; optional `cover` under `assets/`.
- Amazon and merch follow the same visibility rules, not the featured order. To activate a slot, add its verified URL and set `enabled: true`.
- Build: `node --test tools/site.test.cjs && node tools/build.cjs`. Actions deploy on data and source changes and once a day. The page also evaluates local dates on load so delayed scheduled builds do not extend offers for visitors with JavaScript.
