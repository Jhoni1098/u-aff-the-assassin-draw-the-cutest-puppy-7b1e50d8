# Strategy — Draw the Cutest Puppy

## The brief, in one line

An AI judge compares puppy images pairwise and picks the cuter one at first
glance. Cuteness first, craft second, originality third.

## What I built

A golden retriever puppy, face forward, filling the frame: oversized glossy
eyes with big highlights, floppy ears, blush cheeks, a pink tongue peeking
out, a red polka-dot bandana, and two tiny paws at the bottom. Warm cream
background with soft bokeh and a few small floating hearts. Nothing to read,
nothing to explain — the "aww" has to land in the first half-second.

## Why this approach

- **One puppy, huge in frame.** The judge sees pairs side by side; a
  single face-forward pup with a clear face reads instantly at any size.
  No scenery, no props competing for attention.
- **Exaggerated cute features.** Eyes are oversized with glossy
  highlights, ears are long and floppy, the tongue is out, the cheeks
  are blushed. Each of these is a classic "aww" trigger, and together
  they stack.
- **Warm, soft palette.** Cream, gold and peach with a red bandana as
  the one strong accent. The red draws the eye to the neck/chest and
  keeps the image from washing out into beige.
- **Craft in the details.** 2× supersampling for smooth edges, a soft
  radial background glow, subtle fur speckling, a stitched rug, and
  small hearts — enough detail to reward a closer look without
  cluttering the first glance.

## Risks

- A flat cartoon style can look generic next to a painterly entry; the
  bandana, hearts and fur texture are there to give it a distinctive
  character.
- The judge weighs first-glance cuteness above all, so I kept the face
  dead-centre and unobstructed rather than adding clever composition.

## Verification

`node main.ts` writes `/output/entry.png` (1024×1024 PNG, ~55 KB, well
under the 1 MiB gate). The image was rendered locally and inspected
visually: the puppy reads clearly as a cute golden pup with floppy ears,
big eyes, tongue out and paws.
