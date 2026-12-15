// Adaptive bitrate & RED shedding for the fast-way datachannel Opus path (pcm-opus.js).
// Keeps frameMs constant so 0.2.96 receivers' FastLossGuard (lossExpected) and RED framing stay compatible,
// while stepping bitrate down (and dropping RED below 64 kbit/s) under congestion (< 600 kbit/s bidirectional).
export const FAST_BITRATE_LADDER = Object.freeze([128000, 96000, 64000, 48000, 32000, 24000]);
export const FAST_BITRATE_DEFAULTS = Object.freeze({
  stepDownMs: 1200,
  queueHoldMs: 600,
  queueHighRatio: 0.65,
  queueLowRatio: 0.25,
  probeRiseMs: 120,
  probeSevereMs: 300,
  probeGoodMs: 60,
  probeHoldMs: 1000,
  baseMaxMs: 500,
  upMs: 15000,
  maxUpMs: 120000,
  relapseMs: 20000,
});

export function fastBitrateSteps(baseBitrate = 96000, baseRed = true) {
  const base = Number.isInteger(baseBitrate) && baseBitrate >= 16000 && baseBitrate <= 256000 ? baseBitrate : 96000;
  const redOn = baseRed !== false;
  const values = [base, ...FAST_BITRATE_LADDER.filter(v => v < base)];
  if (!values.length) return [{bitrate: base, red: redOn}];
  return values.map((bitrate, index) => ({
    bitrate,
    red: index === 0 ? redOn : (redOn && bitrate >= 64000),
  }));
}

export function linkFastBitrateCap({cap = null, outgoingKbit = null, video = false} = {}) {
  const c1 = Number.isFinite(cap) && cap > 0 ? cap : null;
  const c2 = video && Number.isFinite(outgoingKbit) && outgoingKbit > 0
    ? (outgoingKbit < 450 ? 32000 : outgoingKbit < 700 ? 48000 : null)
    : null;
  if (c1 !== null && c2 !== null) return Math.min(c1, c2);
  return c1 ?? c2;
}

export class FastBitrateAdapt {
  constructor({baseBitrate = 96000, baseRed = true, enabled = true, now = () => performance.now(), ...options} = {}) {
    Object.assign(this, FAST_BITRATE_DEFAULTS, options, {now});
    this.enabled = enabled !== false;
    this.steps = fastBitrateSteps(baseBitrate, baseRed);
    this.index = 0;
    this.changedAt = -Infinity;
    this.raisedAt = -Infinity;
    this.wait = this.upMs;
    this.baseRtt = null;
    this.since = {};
    this.lastReason = 'init';
    this.externalCap = null;
  }

  held(key, on, now) {
    if (!on) {
      this.since[key] = null;
      return -1;
    }
    this.since[key] ??= now;
    return now - this.since[key];
  }

  reconfigure({baseBitrate, baseRed, enabled} = {}) {
    const prev = this.current();
    if (enabled !== undefined) this.enabled = enabled !== false;
    const nextBase = baseBitrate !== undefined ? baseBitrate : this.steps[0].bitrate;
    const nextRed = baseRed !== undefined ? baseRed !== false : this.steps[0].red;
    this.steps = fastBitrateSteps(nextBase, nextRed);
    if (!this.enabled) {
      this.index = 0;
      this.since = {};
    } else {
      this.index = Math.min(this.index, this.steps.length - 1);
    }
    const cur = this.current();
    return cur.bitrate !== prev.bitrate || cur.red !== prev.red || cur.step !== prev.step;
  }

  setExternalCap(cap) {
    this.externalCap = Number.isFinite(cap) && cap > 0 ? cap : null;
  }

  current() {
    const entry = this.steps[this.index] ?? this.steps[0];
    return {
      bitrate: entry.bitrate,
      red: entry.red,
      step: this.index,
      baseBitrate: this.steps[0].bitrate,
    };
  }

  minIndexForCap() {
    if (this.externalCap === null) return 0;
    const found = this.steps.findIndex(s => s.bitrate <= this.externalCap);
    return found >= 0 ? found : this.steps.length - 1;
  }

  setStep(index, reason, now) {
    const clamped = Math.max(0, Math.min(this.steps.length - 1, index));
    if (clamped > this.index) {
      this.wait = now - this.raisedAt < this.relapseMs ? Math.min(this.maxUpMs, this.wait * 2) : this.upMs;
      this.raisedAt = -Infinity;
    } else if (clamped < this.index) {
      this.raisedAt = now;
    }
    this.index = clamped;
    this.changedAt = now;
    this.lastReason = reason;
    this.since = {};
    return this.snapshot();
  }

  update({backlogDelta = 0, bufferedRatio = 0, probeRttMs = null, unresponsive = false, cap = undefined} = {}) {
    if (cap !== undefined) this.setExternalCap(cap);
    if (!this.enabled || this.steps.length <= 1) return null;
    const now = this.now();
    const minIndex = this.minIndexForCap();

    if (Number.isFinite(probeRttMs) && probeRttMs >= 0) {
      this.baseRtt = Math.min(this.baseRtt ?? Infinity, probeRttMs, this.baseMaxMs);
    }
    const rise = Number.isFinite(probeRttMs) && probeRttMs >= 0 && this.baseRtt !== null
      ? probeRttMs - this.baseRtt
      : null;

    if (this.index < minIndex) {
      return this.setStep(minIndex, 'link-cap', now);
    }

    const backlogHit = backlogDelta >= 2 || (backlogDelta >= 1 && bufferedRatio >= this.queueHighRatio);
    const queueFor = this.held('queue', bufferedRatio >= this.queueHighRatio, now);
    const probeFor = this.held('probe', unresponsive === true || (rise !== null && rise >= this.probeRiseMs), now);
    const severeProbe = unresponsive === true || (rise !== null && rise >= this.probeSevereMs);

    if ((backlogHit || queueFor >= this.queueHoldMs || probeFor >= this.probeHoldMs)
        && now - this.changedAt >= this.stepDownMs
        && this.index < this.steps.length - 1) {
      const jump = (severeProbe || backlogDelta >= 5) ? 2 : 1;
      const reason = backlogHit ? 'backlog' : (queueFor >= this.queueHoldMs ? 'queue' : 'probe-rtt');
      return this.setStep(Math.min(this.steps.length - 1, this.index + jump), reason, now);
    }

    const clean = backlogDelta === 0
      && bufferedRatio < this.queueLowRatio
      && unresponsive !== true
      && (rise === null || rise < this.probeGoodMs)
      && this.index > minIndex;
    const goodFor = this.held('good', clean, now);
    if (goodFor >= this.wait && this.index > minIndex) {
      return this.setStep(Math.max(minIndex, this.index - 1), 'recovered', now);
    }
    return null;
  }

  snapshot() {
    const cur = this.current();
    return {
      bitrate: cur.bitrate,
      red: cur.red,
      step: cur.step,
      maxStep: this.steps.length - 1,
      baseBitrate: cur.baseBitrate,
      reason: this.lastReason,
      cap: this.externalCap,
      probeBaseMs: this.baseRtt === null ? null : Math.round(this.baseRtt),
    };
  }
}
