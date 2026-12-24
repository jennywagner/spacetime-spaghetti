# Benchmark comparison

The original and revised versions were run separately in headless Chromium 158.0.8127.0. Each used the speed and memory portion of the supplied browser tests. The browser emulated a 390 × 664 viewport at device scale factor 2 with 6× CPU throttling for timing. No physical phone was used.

Times are milliseconds per draw. Each of the 15 combinations used a warmup, then five draws for dragging or sliders and two for the settled view. The table shows the median and maximum of those per-combination means. The test report contains a separate complete run. Small timing differences between runs are expected.

| Task | Original median | Revised median | Median time saved | Original slowest | Revised slowest | Limit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Drag source | 101.1 | 68.0 | 32.7% | 283.7 | 104.5 | 150 |
| Move slider | 145.3 | 75.4 | 48.1% | 320.6 | 176.0 | 200 |
| Final render | 242.2 | 182.1 | 24.8% | 773.7 | 347.3 | 600 |

## JavaScript heap

- Original — JavaScript memory before and after 120 pictures: 7.2 → 7.2 MB (highest value in between 43.2 MB)
- Revised — JavaScript memory before and after 120 pictures: 5.9 → 6.1 MB (highest value in between 42.0 MB)

Memory was sampled after forced garbage collection on either side of 120 draws, with intermediate samples during the sequence. It excludes graphics memory, native allocations and the rest of the browser. The intermediate peak is sensitive to garbage collection.

## Mean draw times per combination

| Lens | Source | Drag before | Drag after | Slider before | Slider after | Final before | Final after |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Point mass | Point | 98.1 | 30.1 | 79.3 | 31.5 | 44.8 | 28.1 |
| Point mass | Elliptical | 101.1 | 48.7 | 132.9 | 49.2 | 262.9 | 116.9 |
| Point mass | Spiral | 270.9 | 104.5 | 320.6 | 75.4 | 725.3 | 193.4 |
| SIS | Point | 40.3 | 23.7 | 66.0 | 31.0 | 116.8 | 16.8 |
| SIS | Elliptical | 102.2 | 44.3 | 168.7 | 63.6 | 67.7 | 185.2 |
| SIS | Spiral | 283.7 | 79.0 | 191.1 | 78.9 | 773.7 | 283.9 |
| SIE | Point | 107.4 | 86.5 | 149.7 | 98.9 | 93.8 | 93.4 |
| SIE | Elliptical | 112.9 | 95.1 | 119.4 | 65.7 | 438.0 | 208.5 |
| SIE | Spiral | 185.6 | 90.3 | 147.2 | 70.5 | 675.4 | 228.5 |
| Round NFW | Point | 34.1 | 30.1 | 62.4 | 62.4 | 52.0 | 39.4 |
| Round NFW | Elliptical | 79.6 | 47.9 | 131.7 | 88.5 | 242.2 | 182.1 |
| Round NFW | Spiral | 98.2 | 57.7 | 135.3 | 89.3 | 289.3 | 198.7 |
| Oval NFW | Point | 82.3 | 70.9 | 145.3 | 116.2 | 106.8 | 65.3 |
| Oval NFW | Elliptical | 110.0 | 81.5 | 178.2 | 176.0 | 165.8 | 171.4 |
| Oval NFW | Spiral | 75.2 | 68.0 | 231.5 | 133.7 | 245.8 | 347.3 |
