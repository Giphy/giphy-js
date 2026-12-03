---
'@giphy/react-components': patch
---

Support retained Grid and Video instances inside React Activity. Defer Grid fetch completions until reveal and effect reconnection while preserving loaded GIFs and pagination, and clear fetching state when pagination finishes. Resume completions asynchronously so consumer callback errors do not become React commit errors.

Use one isomorphic layout effect for Video playback: autoplay initially, then pause and cancel pending autoplay retries on hide or unmount. Activity and Suspense both resume only if the video was playing before hiding, preserving user-paused playback, playhead position, and play tracking. Avoid layout-effect warnings when server-rendering Video on React 18.

Preserve muted autoplay fallback during StrictMode setup replay on React 18 and 19, and retain user-adjusted volume across reveals.
