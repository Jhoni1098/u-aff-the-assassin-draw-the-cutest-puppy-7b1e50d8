# Draw the Cutest Puppy

[![make.fun](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![Rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/Jhoni1098/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![Reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/Jhoni1098/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8?utm_source=github&utm_medium=readme&utm_campaign=u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

A golden retriever puppy, face forward, drawn entirely in code — no images,
no network, no dependencies. Run it and it writes one 1024×1024 PNG of the
puppy to `/output/entry.png`.

## How it works

`main.ts` (Node 22) is a tiny software rasteriser plus a hand-rolled PNG
encoder:

- a float RGB buffer rendered at 2× supersampling, then downsampled to
  1024×1024 for smooth edges;
- shapes drawn in pure code: ellipses, scanline polygons, cubic-bézier
  shapes, thick stroked curves, and a seeded pseudo-random speckle pass
  for a soft hand-drawn fur feel;
- PNG encoding with `node:zlib` (deflate) and a hand-written CRC32 —
  the only imports are `node:fs` and `node:zlib`.

## The puppy

One golden pup, huge in frame, on a warm cream background with soft bokeh
and a few floating hearts: floppy ears, oversized glossy eyes with
highlights, blush cheeks, a little pink tongue, a red polka-dot bandana,
and two tiny paws at the bottom edge.

## Run

```sh
node main.ts
# writes /output/entry.png (1024x1024, under 1 MiB)
```

## License

MIT — see [LICENSE](LICENSE).
