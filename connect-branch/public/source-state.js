import { decodePCM } from './pcm.js';
// Source state must use the same ordered channel as its PCM packets. A separate
// control channel cannot order mute/removal against audio already in flight.
export class SourceRegistry {
  constructor(onRemove = () => {}, limit = 8) { this.active = new Set(); this.onRemove = onRemove; this.limit = limit; }
  update(message) {
    if (message?.type !== 'source-state' || !Number.isInteger(message.source) || message.source < 0 || message.source > 0xffffffff || typeof message.enabled !== 'boolean') throw new Error('Ungültiger Audioquellenstatus.');
    const id = message.source;
    if (message.enabled) {
      if (!this.active.has(id) && this.active.size >= this.limit) throw new Error('Zu viele Audioquellen.');
      this.active.add(id);
    } else { this.active.delete(id); this.onRemove(id); }
  }
  accepts(source) { return this.active.has(source); }
  clear() { for (const id of this.active) this.onRemove(id); this.active.clear(); }
}
export const sourceState = (source, enabled) => JSON.stringify({ type: 'source-state', source, enabled });

export class PCMReceiver extends SourceRegistry {
  constructor(onAudio, onRemove, limit) { super(onRemove, limit); this.onAudio = onAudio; }
  receive(data) {
    if (typeof data === 'string') {
      if (data.length > 256) throw new Error('Audioquellenstatus zu groß.');
      this.update(JSON.parse(data));
    } else {
      const packet = decodePCM(data);
      if (this.accepts(packet.source)) this.onAudio(packet);
    }
  }
}
