---
'@giphy/react-components': patch
---

Support retained Grid and Video instances inside React Activity. Defer Grid fetch completions until reveal while preserving loaded GIFs and pagination, and clear fetching state when pagination finishes. Pause Video and cancel pending autoplay retries on hide or unmount; reveal uses the existing autoplay policy without resetting the playhead.
