// bufferedAmount belongs to the entire peer channel, not to one audio source.
export function pcmQueueBudget(sources, rate, seconds = .1) {
  let bytesPerSecond = 0;
  for (const source of sources) if (!source.muted&&!source.unavailable) bytesPerSecond += rate * (source.channels ?? 2) * 4;
  return Math.max(1024, bytesPerSecond * seconds);
}
// Opus on the same channel (pcm-opus.js) needs its own limit: the PCM limit above is 100 ms of float32 (19 kB for mono,
// 38 kB for stereo), which holds 0.4-0.8 s of Opus. Once a slow uplink filled it, every packet left that late and the
// receiver dropped it as older than 80 ms: one guest behind the relay was 62-92 % silent for others (10.12.2026, run
// 48501555583) while RTP Opus carried the same route. 80 ms of packets, counted from the packet itself, never below 3.
export const opusQueueBudget=(packetBytes,frameMs,seconds=.08)=>Math.ceil(packetBytes*Math.max(3,seconds*1000/frameMs));
