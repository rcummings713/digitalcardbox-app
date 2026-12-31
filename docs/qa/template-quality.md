# Template quality review

The December 30 collection has 152 editions. This review covers web display and the Designer Studio import path. Existing IDs, private assets, the 1,229 pinned WebP files and portable archives stay in place.

| Artwork | Designs | Display copy |
| --- | ---: | --- |
| Single images | 47 | Original 1,080 × 1,524 or 1,240 × 1,748 dimensions. 31 lossless WebPs and 16 high-quality WebPs within the 1.5 MB limit. |
| Portrait animations | 69 | 1,080 × 1,524, previously 425 × 600 during playback |
| Tall animations | 16 | 1,080 × 1,920, previously 337 × 600 during playback |
| Small originals | 20 | Existing artwork retained at the available resolution |

## Designs that need a larger master

Request a fresh export from the artist's layered project. Enlarging the existing GIF or MP4 cannot restore missing lettering or texture.

| Collection | Original dimensions | Titles |
| --- | --- | --- |
| Birthday | 396 × 558 | Party Hats, Birthday candles, Birthday banner and cake |
| Christmas | 396 × 559 | Christmas, Holiday Stamps, Christmas photo tree |
| New Year | 396 × 559 | Family Photos, Fireworks, New Year 2026, Pink 2027, Disco Portrait, Cheers to 2027, Happy New Year, NYE 27, Photo Pair, Holiday Collage, Hanging Photos, Disco 2027, Gold 2027 |
| Wedding save-the-date | 368 × 656 | Burgundy |

## How to check a release

1. Match each public edition by its poster, opening, aspect ratio and duration. Prefer a full-size original over a GIF export. Keep the raw files, source notes, access links and file fingerprints private.
2. Check the decoded still against the original at full resolution. In this release all 47 matched a unique original and had lower mean absolute pixel error after conversion. For a partial edit, check the clipped print around the changed area as well as the cleaned layer.
3. Compare each silent clip against its reviewed track. The 85 originals produced 128 clips, including 43 separate repaired versions. The comparison decoded all 15,616 frames, checked dimensions, timing and absence of audio, and compared each to its corresponding sheet frame at 54 × 76 pixels. This catches mismatched scenes. Inspect lettering and repaired boundaries at full size separately.
4. Run `node --test server/tests/artist-release.test.mjs server/tests/template-import.test.mjs` and `node scripts/import-smoke.mjs`. Check the package against the still and motion manifests under `src/modules/design`. A replacement gets a new content hash. Never substitute an intact clip when a repaired clip is missing.
5. In Chrome and Safari, check a visible looping gallery card, a personalized invitation with opening lettering, a paused still, reduced motion and a replay. Block the clip request and verify the approved sheets play. Review on real devices before deployment.
