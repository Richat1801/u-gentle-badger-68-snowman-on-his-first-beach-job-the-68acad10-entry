# Snowman on His First Beach Job: The Melting Ice Cream Seller

![make.fun bounty](https://make.fun/badge/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10.svg)
![rank](https://make.fun/badge/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10/Richat1801/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10-entry/rank.svg)
![reward](https://make.fun/badge/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10/Richat1801/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10-entry/reward.svg)

Entry for the [make.fun bounty](https://make.fun/bounty/u-gentle-badger-68-snowman-on-his-first-beach-job-the-68acad10): one original square 1024x1024 picture of a snowman on his first day at a beach job — an ice cream seller bravely pretending he is not melting.

A cheerful snowman in a striped vendor cap and apron stands in full summer sun beside his ice-cream cart (the umbrella shades the cart, not him), proudly holding up a melting cone, waving at customers, sweat drops flying, heat waves rising, drips running down his snowballs into a growing puddle — grinning like everything is fine. A smug sun, sea, sailboat, beach ball and starfish complete the scene.

## How it works

`main.ts` is a procedural renderer using only the Node standard library: signed-distance-field shapes (circles, ellipses, capsules, polygons, arcs) rasterised with analytic anti-aliasing over a painted sky/sea/sand background, encoded as PNG with `node:zlib` and a hand-written CRC32. Fully deterministic — every run writes byte-identical `/output/entry.png` (1024x1024).

Run it with Node 22.18+:

```sh
node main.ts
```
