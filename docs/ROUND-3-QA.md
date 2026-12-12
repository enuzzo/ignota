# Vita Ignota, 2026-12-12

## Verification

- TypeScript and production build passed. Lantern intersection check: 48 seeds times 10 phases, zero crossings.
- Compared 2048 single genomes and 2048 hybrids to the pre-round source at 4debf3b. No field differences. This checks genetics, not pixels. Run `node tools/biomes.mjs` for seed boundaries, filters, links, crosses and epithets.
- Isolated Chromium, Apple Silicon, both rendering backends. Checked 390 x 844 touch simulation, filter persistence, hash changes, land to microscope to macro transitions, crosses, lens mount and calibrated JPEG download. Desktop QA is not a physical phone test.
- Compared eye detail, anemone corolla, detector relief and motion to local targets. The visual review judged improvements individually. A pass on the eye does not certify the whole veiled specimen. The first microscope model and two earlier filter treatments failed review. The six-part ballot and private studies stay outside version control.

## Frame intervals

`npm run bench`, 1280 x 800 CSS pixels at device scale 1.5. Each triple is high / medium / low. First run is display paced. Second run disables browser pacing. Intervals measure animation callbacks, not GPU completion. In particular sub-millisecond WebGL2 medians with long tails indicate queued work, not effective kilohertz rendering. The comparison is a workstation sample, not a hardware guarantee. Some QA captures overlapped the runs.

| Seed | Backend | Median fps | Paced scale | Paced p99 ms | Unpaced median ms | Unpaced p95 ms |
|---|---|---|---|---|---|---|
| Baseline 4821 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 10.6 / 6.1 / 2.2 | 13 / 8 / 2.9 |
| Baseline 4821 | webgl2 | 59.9 / 59.9 / 59.9 | 0.8 / 1 / 1 | 33.4 / 16.8 / 16.8 | 13.2 / 11.1 / 4 | 30.4 / 13.7 / 6.4 |
| 4821 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 10.2 / 6.2 / 2.2 | 12.9 / 7.9 / 2.9 |
| 4821 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 13 / 9.5 / 3.3 | 29.8 / 13.2 / 6.6 |
| 1000000001 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 1.2 / 1.2 / 0.7 | 1.7 / 2 / 1.2 |
| 1000000001 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 2.3 / 0.2 / 2.1 | 2.8 / 2.7 / 2.7 |
| 1000010 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 12.1 / 9.6 / 5.4 | 14 / 11.1 / 6.9 |
| 1000010 | webgl2 | 59.9 / 59.9 / 59.9 | 0.85 / 0.95 / 1 | 16.8 / 16.8 / 16.8 | 0.7 / 0.8 / 9.5 | 31.7 / 30.2 / 25.1 |
| 100049 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 3.9 / 2.8 / 1.5 | 4.6 / 3.3 / 1.9 |
| 100049 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 5.6 / 4.2 / 3 | 6.9 / 4.9 / 3.9 |
| 100405 | webgpu | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 5.1 / 3.5 / 2 | 6.7 / 4.4 / 2.5 |
| 100405 | webgl2 | 59.9 / 59.9 / 59.9 | 1 / 1 / 1 | 16.8 / 16.8 / 16.8 | 6 / 4.4 / 3 | 7.3 / 5.7 / 3.6 |

The baseline uses the default seed. The repeat on 4821 predates the final eye and lip tracking change. The final 100405 run includes tracking, the export adjustment and the final epithets. WebGL2 on the desert still needs profiling on a quiet machine. The pacer reduced resolution, and high unpaced p95 exceeds one display interval.

## Remaining work

- Wait for a verdict on the SEM before adding live microscopic families. The sensor sweep is a display effect. Only the macro lens uses the GPU depth autofocus.
- Umbra stays behind its review switch. Its head transition, the veiled animal's pointed fins and orbital pigment, and the curler's jaw still need work. See REFERENCE-MATCH for the sampled gaps.
- The anemone has an open throat only. Improve the cleft shading, soil contact and variation in the hook profile. Revisit the other plants and moss independently.
- The motion study covers a bell. There is no walking animal, planted-foot solver or full set of matched videos yet. Do not infer a pass for other gaits or a physical iPhone.
