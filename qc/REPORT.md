# Visual QC report — generated pop-up vs reference video

Method: the app's own renderer (same code path as preview + export) renders all 151 frames for
username `arreezona` with the PFP cropped from the reference. Each frame is compared with the
reference frame at the same index (same animation stage) inside the pop-up region
(x 250–1150, y 900–1150): mean absolute difference (0–255), share of pixels differing by >60,
and bounding boxes of each element (pill, logo, username, separator, button, red/cyan copies).

| Iteration | Change | Avg mean diff | Bad px |
|---|---|---|---|
| 1 | first measured build | 36.9 | 16.6% |
| 2 | username font recalibrated (Arimo bold, tracking to 163px), logo x | 11.4 | 6.0% |
| 3 | button text calibrated to ink width, plus sign size, text baselines | 10.8 | 5.6% |
| 4 | red/cyan orbit keyframes re-fit per frame (f56–f108), soft shadow, logo offsets | 10.7 | 5.3% |

Steady state (frame 90) element positions, reference → generated (px):
- pill black 311–1003 / 958–1091 → 311–1003 / 957–1089
- username 549–712 → 551–711
- Following text 813–937 → 810–936
- button 771–974 → 771–974
- logo colour copies left edge 304 → 303

Remaining differences are anti-aliasing, the reference's own compression, the PFP crop, and
the reference font (Helvetica-like) vs Arimo glyph shapes.

Encoding fidelity: decoded MP4 frame 90 vs rendered frame — mean diff 1.18, p99 4 (H.264 CRF 12).
Background decodes to (0,254,0), same as the reference.

Re-run: `/app/qc/run.sh /app/qc/out arreezona && python /app/qc/compare.py /app/qc/ref_frames /app/qc/out`.
