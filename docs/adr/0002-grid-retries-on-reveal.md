# A failed Grid retries on reveal

A failed Grid gets another fetch attempt when it is revealed and its loader remains eligible to fetch. Returning to a feed is a useful recovery opportunity, so reveal does not require the user to click retry first. A failure completed while hidden is still reported once when the Grid reconnects.

Keep the existing implementation and its reveal-retry regression test. Do not add retry counters, failure history, or a separate recovery policy for retained navigation.
