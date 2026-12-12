# Vendored: liquid-glass engine

Source: https://github.com/bilalgursen/liquid-glass, commit 476bd84cf60d344ce76c76625bfde2ece43bfe4b,
path src/components/liquid-glass/. License: MIT (LICENSE in this folder).

Files: engine.ts, glass-layer.tsx, dom-snapshot.ts, glass-lens.tsx. They are copied verbatim, as
upstream asks ("the look lives in the exact shader constants and spring values").

Only local change: none.

Not vendored, deliberately: the library's ready-made controls (glass-tabs, glass-button, …).
They wrap @ui-sdk/react 0.1.0-beta, and the app's own accessible controls host the lens instead.
Our wrapper is lazy.tsx, which is ours, not upstream's.

To update: re-run the fetch loop in the liquid-glass plan (Task 1 Step 2) at a new commit, diff it,
re-test on an iPhone, and update the commit above.
