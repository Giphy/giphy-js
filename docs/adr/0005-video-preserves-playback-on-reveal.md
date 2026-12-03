# Activity and Suspense share Video playback behavior

Video attempts autoplay on its first connection. When either Activity or Suspense hides it, Video remembers whether it was playing, invalidates pending autoplay, and pauses. Reveal resumes only previously playing video, preserving user-paused playback and the playhead.

One isomorphic layout effect owns playback setup and cleanup. Standard media handlers are React event props, so they are attached before playback starts. This replaces coordination between layout cleanup and a separate autoplay effect; Activity no longer restarts a user-paused video merely because its effects reconnect.

Playback startup is queued and cancelled if its connection is cleaned up before it runs, so StrictMode setup replay does not consume the initial autoplay attempt. Volume and the element callback initialize once per media element, preserving user-adjusted volume across reveals.
