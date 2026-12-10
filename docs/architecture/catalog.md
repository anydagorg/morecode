# Catalog

`morecode-core::catalog`: loads the packs, indexes them, and answers search and filter queries. It
also lists the packs' [wiki pages](#the-wiki).

## Decisions

- **D3.** Problems are plain files in packs (`packs/<pack>/problems/<slug>/`). The index tables are
  rebuilt from them and hold nothing that cannot be recreated.
- **D9.** Wave 1 ships an 18-problem starter pack; the bulk import waits for wave 2.

## The catalog

Module `morecode_core::catalog`. It uses `morecode_judge::pack` to read packs (nothing is run) and
the [store](core.md#the-store) for the index and the user's progress. It has no entry of its own in
`docs/parity.json`: the features built on it do.

### Where packs come from

`PackDirs { bundled, user }` names the directories; `PackDirs::resolve(&data_dir)` fills it for a
real process and tests build their own.

- **Bundled packs** are every directory under one packs directory, found like the bundled runtime:
  `$MORECODE_PACKS` if set (strict: a value with no `starter/pack.toml` is an error; empty counts as
  unset), else `packs/` next to the binary, else, in a debug build only, `packs/` of the checkout.
  A place counts only if it holds `starter/pack.toml`. The AppImage, the .deb and the Docker image
  ship all of the checkout's `packs/`.
- **User packs** are every directory under `<data dir>/packs/` (`packs/local/`, …). The directory
  need not exist.

In both, hidden entries and plain files are ignored.

### What loads

- Packs load in this order: `starter`, the other bundled packs by directory name, then user packs
  by directory name.
- An invalid problem is left out; the rest of its pack loads. A pack with an unusable `pack.toml`
  or no readable `problems/` is left out whole.
- A slug is unique across packs, because progress is kept by slug. The first pack to have it wins,
  so `starter` always does; the other problem is skipped.
- The name `starter` is reserved: any other pack that takes it is skipped whole.
- Everything left out is in `Catalog::diagnostics()`: the pack's directory, the path inside it and
  the reason; so is every [wiki reference](#the-wiki) to what no pack has. None of it is an error;
  only the store can make `load` or `reload` fail.

### Reload and the index

`Catalog::reload` hashes each pack's `pack.toml` and `problems/` and `wiki/` trees (hidden entries
apart), reads
again only the packs that are new or whose hash changed, and forgets those that are gone. The index
tables are rewritten, in one transaction, only when they differ from what the packs now give, so a
database whose index was dropped is filled again too. Each row's `hash` is of that problem's files.
Nothing watches the disk: whoever changes a pack calls `reload`. Progress, history and stars are
kept for a problem that disappears.

### The wiki

A pack may have [wiki pages](content.md#wiki-pages), `wiki/<slug>.md`: notes on a topic or a
pattern. `src/catalog/wiki.rs` lists them and resolves what they name.

- **A page slug is unique across packs**, like a problem slug (the two are separate names): the
  first pack to have it wins, and the other page is skipped with a diagnostic.
- **References are resolved after every pack has loaded**, so a page may name a problem or link to a
  page of another pack. A name in a page's `problems` that no pack has is left out of the page, and
  a `wiki:<slug>` link to no page (in a page, or in a problem's `problem.md`, `hints.md` or
  `solution.md`) stays in the Markdown as written. Both are diagnostics, and nothing else: the page
  and the problem are listed all the same.
- **`Catalog::wiki(&store, text)`** is the index: each page's slug, pack, title and topics, ordered
  by title ignoring case, then slug. `text` filters by the same rules as the problem search's `text`
  ([below](#search)); a property test holds the two to the same answers.
- **`Catalog::wiki_page(&store, slug)`** is one page: those, its Markdown, the problems it names
  with the user's progress (in the order written) and its backlinks, the other pages that link to
  it. It reads the page's file at the time of the call, as `get` does a problem's; a page that no
  longer loads is `CatalogError::UnloadablePage`. The problems and backlinks follow the last load.
- **A problem's `wiki`** (in `ProblemDetail`) is the pages whose `topics` include one of the
  problem's, named exactly, or whose `problems` name it.

### Search

`Catalog::search(&store, &SearchQuery)` returns `ProblemSummary`s: slug, pack, title, difficulty,
topics, status, starred and the best submission's runtime. A problem is listed when it passes every
filter; an empty set or `None` filters nothing.

| Filter | Passes when |
|---|---|
| `text` | the title contains it, ignoring case; or the slug does; or every word of it starts a word of the title, ignoring case and accents (FTS5). Surrounding white space is ignored |
| `difficulties` | the problem has any of them |
| `topics` | the problem has at least one of them, named exactly |
| `statuses` | its status is any of them; `Todo` is "not started", including problems with no progress row |
| `starred` | `Some(true)`: starred; `Some(false)`: not starred |

The app's [Problems screen](ui.md#problems) filters in the page by these same rules
(`ui/src/screens/problems/filters.ts`), so a change here is made there too.

`sort` is `Pack` (the default: by pack name, then the pack's order), `Title` (ignoring case, by code
point) or `Difficulty` (Easy, Medium, Hard); ties keep pack order. It is one SQL statement
(`Store::search_problems`), and in pack order it reads an index and sorts nothing. A test holds
the median search over 1,000 problems under 5 ms in a release build (0.2 to 1.1 ms on a laptop),
which CI runs. In a debug build, decoding the rows is several times slower (listing all 1,000
takes about 6 ms), so the same test only guards against a query that stops using its indexes, with
a 25 ms budget; the workspace compiles SQLite optimised in the dev profile too.

### Reading a problem

`Catalog::get(&store, slug)` returns a `ProblemDetail`: the summary, signature, checker, limits,
video link, statement, hints, solution, starter code, the examples (the cases `meta.toml` names,
else the first three) and the [images](content.md#images) the Markdown shows. `Catalog::problem(slug)` returns the whole `pack::Problem`, with the reference
solution, `check.py` and every case, for the judge. Both give `None` for an unknown slug, and both
read the files at the time of the call (the catalog keeps no problem text in memory), so an edit
shows before the next reload, and a problem that no longer loads is `CatalogError::Unloadable`.

### A new problem

`create_problem(user_packs, &NewProblem)` writes a small valid problem (add up a list) to
`<data dir>/packs/local/problems/<slug>/`, creating the `local` pack if needed, for the user to edit.
The files are written aside under a hidden name and renamed into place, so a failure leaves nothing.
It refuses a slug over 80 characters or that is not a slug, an empty title or topic, and a directory
that exists; whether another pack has the slug is the caller's check (`Catalog::contains`), as is
the `reload` that lists it.
