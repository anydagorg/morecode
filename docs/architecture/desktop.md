# Desktop

`desktop/`: the Electron shell, and how MoreCode is packaged. It knows nothing about problems.

## Decisions

- **D2.** Electron spawns `morecode serve`, waits for it to be healthy, and loads the UI through a
  `morecode://` protocol.
- **D4.** The packages carry the bundled CPython and ruff.
- **D12.** The Docker image runs `morecode serve` and serves the app to a browser on port 4400.
- Wave 1 ships an AppImage, a .deb and the Docker image.
