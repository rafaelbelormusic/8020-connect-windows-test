# Causal media comparisons and browser setup

Read for Connect or comparable cross-browser audio/video transport comparisons.

## Preserve the experiment throughout the run

- Retain peer-instance/epoch, receiver RTP identity, negotiated stream identity,
  selected route and packet counters across every phase. A stable source/MSID or
  successful replaceTrack at the button click does not prove that the receiver
  stayed the same later. Segment counters at identity changes; never subtract
  different epochs or turn missing measurements into zero latency/loss.
- Audit automatic recovery and credential-renewal events before ranking a
  variant. If the connection is replaced or the route changes, preserve the
  observation but do not attribute its latency difference solely to the tested
  audio method. Diagnose the new confounder instead of repeating unchanged runs.
- Correlate periodic failures with the configuration-ready/renewal schedule.
  Reproduce the complete credential update plus reconnection path when that is
  the suspected trigger. A standalone restartIce test is a different operation.
- Record fixed error categories and timing, not raw SDP, credentials or arbitrary
  exception strings. Verify changed configuration was actually applied; a ready
  access response alone does not establish preserved media delivery.
- For a proposed healthy-direct-route optimization, prove the selected route
  from fresh RTC statistics and keep relay/unknown/error/disconnected/policy-
  change fallbacks. Fence retired peers and superseded asynchronous results.
  Recheck both negotiated DTLS roles and the original failing operation. Do not
  equate packet progress with audible continuity or extend a local direct-path
  pass to WAN, relay, HD, hardware or an entire recorded lesson.

## Verify browser setup before joining

An issued shortcut or typed address is not navigation. If a native shortcut
leaves the actual URL unchanged, use the visible address field and its load
button, or the native menu for closing the owned tab. Before submitting a join,
verify the rendered URL, populated room and intended role after page/device
initialization. Do not count a separately auto-created own room as a successful
join. Save dialogs similarly require a verified destination and saved file;
use the actual folder result and save control when keyboard input is unreliable.
