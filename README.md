# funtest

A generative pastel poster maker, live at <https://funtest.barada.dev>.

Every poster is drawn from a seed string: same seed, same poster. The seed lives in the URL
hash, so a link reproduces exactly what you were looking at. Download gives you a 1600x2200
PNG.

Six composition types (Truchet tiles, concentric arcs, blobs, horizons, a Bauhaus-ish grid,
ribbons), eight pastel palettes, plus a grain pass over the whole sheet.

No build step, no backend, no storage. Three static files served by nginx.

## Local

```bash
python3 -m http.server 8000    # then open http://localhost:8000
```

## Deploy

`git push` to `main`. See `CLAUDE.md`.
