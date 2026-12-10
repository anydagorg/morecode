# UI

`ui/`: React screens, themes and the API client. It does not touch the disk or run Python.

## Decisions

- **D5.** CodeMirror 6 is the editor; ruff gives diagnostics, formatting and quick fixes.
- **D10.** React, TypeScript and Vite, with AnyDag's theme format (`themes/<name>/theme.json`) and its
  Paper and Paper dark themes. Inter and Fira Code. Lucide icons at 1.8 stroke.
- **D11.** Wave 1 includes hints, the solution article, the timer, stars, and the submissions history
  as a tab in the workspace.
- No colour literal in `ui/src` outside the theme files: use the `--mc-*` variables.
- Offline: fonts and assets are bundled. Videos are links shown with their title.
