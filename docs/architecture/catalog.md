# Catalog

`morecode-core::catalog`: loads the packs, indexes them, and answers search and filter queries.

## Decisions

- **D3.** Problems are plain files in packs (`packs/<pack>/problems/<slug>/`). The index tables are
  rebuilt from them and hold nothing that cannot be recreated.
- **D9.** Wave 1 ships an 18-problem starter pack; the bulk import waits for wave 2.
