# Reference matching, round 3

2026-12-12. Each path is relative to the private review directory. The lists below identify the closest anatomical candidates from the inspected sample, not an exhaustive search of the genome. A low score means the current geometry or material still misses the reference. Preview seed 1685 requires the explicit `?umbra` flag, ordinary links remain veiled.

A separate critic scored the paired images twice, without seeing these measurements. The table reports the second visual grade out of ten. The three adjacent measurements are independent checks. IoU is mask intersection over union after centring the bounding boxes, uniform scaling to a 100 px square and choosing the better horizontal reflection. TV is total variation distance between foreground RGB histograms with four bins per channel. Light is the percentage of local highlights in the reference/render, luma above 175 and 24 levels above a 2 px Gaussian mean. These are proxies. A reflection can register as a glow point.

For reproducibility, fit each image into 388 x 205, then 188 x 188 preserving aspect. Estimate each row's background by interpolating colours three pixels in from either edge after a 3 px Gaussian blur. Threshold Euclidean RGB distance at 38 and apply a 5 px median. This misses faint tips and picks up some foliage, typography and water. For the two bell measurements use the clean WebGL2 frame, as the GPU still included controls. V5 trumpet, original tuft and lantern, new marine geometry. Source frames and measurement scripts stay local under `review/r3/marine`.

| Reference | Seed | Plan and slice | Visual /10 | IoU | TV | Light % | Main discrepancy |
|---|---:|---|---:|---:|---:|---|---|
| abisso/ref10.jpg | 100049 | Bell [.36,.5), smooth | 3.5 | 0.28 | 0.67 | 1.54/3.42 | Tiny disc and hairlike rays are missing |
| abisso/ref24.jpg | 100405 | Drifter, family [.8,.9) | 3.5 | 0.62 | 0.53 | 4.43/0.25 | Missing coral petal cores and trailing feelers |
| abisso/ref26.jpg | 69 | Swimmer, local [.2,.5) | 3 | 0.48 | 0.61 | 2.16/4.87 | Ribbon lacks trailing pink beaded filaments |
| abisso/ref33.jpg | 1740 | Drifter, family [.8,.9) | 5 | 0.68 | 0.33 | 0.01/0.31 | Fan split into pointed blades |
| abisso/ref34.jpg | 100049 | Bell [.36,.5), smooth | 3.5 | 0.29 | 0.48 | 1.00/3.42 | No wide horizontal scalloped sheet |
| abisso/ref35.jpg | 1946 | Drifter, family [.8,.9) | 4 | 0.59 | 0.37 | 0.31/0.94 | Veils remain separate at the nape |
| abisso/ref36.jpg | 100405 | Drifter, family [.8,.9) | 7.5 | 0.56 | 0.27 | 0.38/0.25 | Sharp blade ends and coarse orbital flecks |
| abisso/ref38.jpg | 1685 | Drifter, preview [.88,.90) | 6.5 | 0.53 | 0.57 | 0.06/2.04 | Head and mantle meet abruptly |
| abisso/ref39.jpg | 14 | Spiral, family [0,.3) | 1 | 0.31 | 0.74 | 0.00/7.22 | No upright crested neck |
| fauna2/ref/veli-1.jpg | 69 | Swimmer, local [.2,.5) | 6.5 | 0.32 | 0.70 | 0.08/4.87 | Head too small, body too narrow |
| fauna2/ref/veli-2.jpg | 100405 | Drifter, family [.8,.9) | 3.5 | 0.62 | 0.53 | 4.49/0.25 | Petals need blush and fine feelers |
| fauna2/ref/veli-3.jpg | 117513 | Swimmer, local [.2,.5) | 3 | 0.28 | 0.56 | 1.18/6.55 | Missing rounded head and forked caudal fan |
| fauna2/ref/veli-4.jpg | 1740 | Drifter, family [.8,.9) | 5 | 0.68 | 0.33 | 0.01/0.31 | Individual leaves in place of a single fan |
| fauna2/ref/veli-5.jpg | 1946 | Drifter, family [.8,.9) | 4 | 0.59 | 0.38 | 0.31/0.94 | Missing pale continuous membrane |
| fauna2/ref/veli-6.jpg | 100405 | Drifter, family [.8,.9) | 4 | 0.56 | 0.25 | 2.49/0.25 | Missing broad lateral fin |
| fauna5/ref-crest-1.jpg | 14 | Spiral, family [0,.3) | 4.5 | 0.37 | 0.53 | 4.49/7.22 | Crest rigid, jaw shallow |
| fauna5/ref-crest-2.jpg | 19 | Spiral, family [0,.3) | 2 | 0.29 | 0.90 | 1.09/12.35 | Low horizontal profile and wrong pigments |
| flora/ref-bocca.jpg | 1000010 | Flora, local [.75,1) | 3 | 0.45 | 0.35 | 1.09/3.08 | Old hooked silhouette was replaced by owner choice |
| flora/ref-ciuffo.jpg | 1000018 | Flora, local [.25,.5) | 6 | 0.33 | 0.44 | 4.23/1.36 | Cup arrangement and fine buds |
| flora/ref-lanterna.jpg | 1000071 | Flora, local [0,.25) | 6 | 0.34 | 0.56 | 0.32/0.29 | Petal overlap and central grain |
| specimen/spec-anemone.jpg | 1000010 | Flora, local [.75,1) | 7 | 0.46 | 0.26 | 0.40/3.08 | Leaves angular, petals opaque |
| flora/ref-trappola.jpg | None | Retired | n/a | n/a | n/a | n/a | Excluded by owner choice |

## Flora archive

IDs refer to the private `refs/midjourney/famiglie.html`. These families are compared within the selected category. Retired and unimplemented plans have no valid candidate. The archive scores are a separate visual pass against the corresponding family render.

| ID | Seed | Plan and slice | Visual /10 | IoU | TV | Light % | Main discrepancy |
|---|---:|---|---:|---:|---:|---|---|
| #15 | 1000071 | Flora, local [0,.25) | 6 | 0.34 | 0.56 | 0.32/0.29 | Broad petals, variable pollen density |
| #14 | 1000071 | Flora, local [0,.25) | 5.5 | 0.30 | 0.60 | 1.52/0.29 | Broad petals, variable pollen density |
| #16 | 1000071 | Flora, local [0,.25) | 6 | 0.36 | 0.64 | 1.01/0.29 | Broad petals, variable pollen density |
| #36 | 1000071 | Flora, local [0,.25) | 5 | 0.37 | 0.42 | 1.00/0.29 | Broad petals, variable pollen density |
| #5 | 1000071 | Flora, local [0,.25) | 4 | 0.36 | 0.56 | 3.44/0.29 | Broad petals, variable pollen density |
| #6 | 1000071 | Flora, local [0,.25) | 4 | 0.38 | 0.40 | 2.57/0.29 | Broad petals, variable pollen density |
| #7 | 1000071 | Flora, local [0,.25) | 3 | 0.37 | 0.57 | 5.40/0.29 | Broad petals, variable pollen density |
| #8 | 1000071 | Flora, local [0,.25) | 3.5 | 0.37 | 0.39 | 2.04/0.29 | Broad petals, variable pollen density |
| #9 | 1000018 | Flora, local [.25,.5) | 6 | 0.33 | 0.44 | 4.23/1.36 | Stalk count, spacing and cup opening |
| #10 | 1000018 | Flora, local [.25,.5) | 5 | 0.38 | 0.53 | 3.57/1.36 | Stalk count, spacing and cup opening |
| #98 | 1000018 | Flora, local [.25,.5) | 3 | 0.29 | 0.63 | 3.31/1.36 | Stalk count, spacing and cup opening |
| #86 | 1000018 | Flora, local [.25,.5) | 3 | 0.29 | 0.74 | 4.50/1.36 | Stalk count, spacing and cup opening |
| #87 | 1000018 | Flora, local [.25,.5) | 4 | 0.16 | 0.75 | 1.95/1.36 | Stalk count, spacing and cup opening |
| #88 | 1000018 | Flora, local [.25,.5) | 4.5 | 0.30 | 0.71 | 2.87/1.36 | Stalk count, spacing and cup opening |
| #41 | 1000010 | Flora, local [.75,1) | 3 | 0.45 | 0.35 | 1.09/3.08 | Hook count, scale and throat profile |
| #32 | 1000010 | Flora, local [.75,1) | 3.5 | 0.35 | 0.42 | 2.28/3.08 | Hook count, scale and throat profile |
| #42 | 1000010 | Flora, local [.75,1) | 4 | 0.38 | 0.39 | 1.34/3.08 | Hook count, scale and throat profile |
| #39 | 1000010 | Flora, local [.75,1) | 4.5 | 0.36 | 0.38 | 2.79/3.08 | Hook count, scale and throat profile |
| #44 | 1000010 | Flora, local [.75,1) | 3 | 0.46 | 0.37 | 0.94/3.08 | Hook count, scale and throat profile |
| #33 | 1000010 | Flora, local [.75,1) | 5.5 | 0.39 | 0.32 | 4.50/3.08 | Hook count, scale and throat profile |
| #34 | 1000010 | Flora, local [.75,1) | 3.5 | 0.41 | 0.60 | 1.71/3.08 | Hook count, scale and throat profile |
| #35 | 1000010 | Flora, local [.75,1) | 3.5 | 0.38 | 0.47 | 2.16/3.08 | Hook count, scale and throat profile |
| #38 | 1000010 | Flora, local [.75,1) | 3.5 | 0.44 | 0.54 | 2.65/3.08 | Hook count, scale and throat profile |
| #40 | 1000010 | Flora, local [.75,1) | 3.5 | 0.43 | 0.44 | 2.76/3.08 | Hook count, scale and throat profile |
| #43 | 1000010 | Flora, local [.75,1) | 2 | 0.39 | 0.47 | 3.43/3.08 | Hook count, scale and throat profile |
| #45 | 1000010 | Flora, local [.75,1) | 1.5 | 0.52 | 0.38 | 7.19/3.08 | Hook count, scale and throat profile |
| #4 | 1000010 | Flora, local [.75,1) | 2 | 0.48 | 0.47 | 2.17/3.08 | Hook count, scale and throat profile |
| #62 | 1000010 | Flora, local [.75,1) | 2 | 0.42 | 0.50 | 3.26/3.08 | Hook count, scale and throat profile |
| #72 | 1000010 | Flora, local [.75,1) | 3 | 0.43 | 0.57 | 2.15/3.08 | Hook count, scale and throat profile |
| #73 | 1000010 | Flora, local [.75,1) | 3.5 | 0.54 | 0.69 | 2.38/3.08 | Hook count, scale and throat profile |
| #97 | None | None | n/a | n/a | n/a | n/a | Carnivorous jaws retired |
| #96 | None | None | n/a | n/a | n/a | n/a | Carnivorous jaws retired |
| #95 | None | None | n/a | n/a | n/a | n/a | Carnivorous jaws retired |
| #37 | None | None | n/a | n/a | n/a | n/a | Carnivorous jaws retired |
| #101 | None | None | n/a | n/a | n/a | n/a | Carnivorous jaws retired |
| #102 | None | None | n/a | n/a | n/a | n/a | Carnivorous jaws retired |
| #64 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #63 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #65 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #66 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #75 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #76 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #77 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #103 | None | None | n/a | n/a | n/a | n/a | No forest-floor eye plan |
| #50 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #47 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #48 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #49 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #51 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #52 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #53 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #54 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #57 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #58 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #59 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #60 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #61 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #78 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #82 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #83 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #105 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #55 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #56 | None | None | n/a | n/a | n/a | n/a | Gel orchids retired |
| #22 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #21 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #23 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #24 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #25 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #1 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #2 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #3 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #12 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #13 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #26 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #27 | None | None | n/a | n/a | n/a | n/a | No coral orchid plan |
| #67 | None | None | n/a | n/a | n/a | n/a | No facial orchid plan |
| #68 | None | None | n/a | n/a | n/a | n/a | No facial orchid plan |
| #80 | None | None | n/a | n/a | n/a | n/a | No facial orchid plan |
| #79 | None | None | n/a | n/a | n/a | n/a | No facial orchid plan |
| #11 | None | None | n/a | n/a | n/a | n/a | No facial orchid plan |
| #46 | None | None | n/a | n/a | n/a | n/a | No facial orchid plan |
| #81 | None | None | n/a | n/a | n/a | n/a | No facial orchid plan |
