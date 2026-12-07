# Scripted stand-ins for the app's backend

Vendored app components (`../vendor`) import the app's store, server and screen modules.
The website has no backend, so every one of those imports resolves here first
(see `vite.config.ts` → `appUiOverlay` and `tsconfig.json` → `paths` / `rootDirs`).

Each stub keeps the same export names and the type fields the vendored components read,
and returns scripted showcase data. Nothing here touches the network.
