---
'@giphy/react-components': patch
---

Support retained Grid and Video instances inside React Activity. Defer Grid fetch completions until reveal and passive-effect reconnection while preserving loaded GIFs and pagination, and clear fetching state when pagination finishes. Resume completions asynchronously so consumer callback errors do not become React commit errors. Pause Video and cancel pending autoplay retries on hide or unmount; reveal uses the existing autoplay policy without resetting the playhead or play tracking.

Resume previously playing Video instances when Suspense reconnects layout effects without restarting passive autoplay, while preserving user-paused playback. Avoid layout-effect warnings when server-rendering Video on React 18.
