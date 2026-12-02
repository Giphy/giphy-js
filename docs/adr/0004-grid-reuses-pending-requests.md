# Reuse pending Grid requests on return

If a retained Grid is revealed while its fetch is still pending, it waits for that request rather than starting a replacement. The eventual completion follows the existing visibility and effect-reconnection rules. This preserves pagination without duplicate requests, cancellation logic, or competing results.
