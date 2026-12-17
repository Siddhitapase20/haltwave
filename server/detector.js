// Decides if a vehicle is only passing or has really stopped.
// The ESP32 will use the same steps tomorrow.
//
//   SAFE -> PASSING -> CHECKING -> HAZARD -> (vehicle leaves) -> SAFE

export class StopDetector {
  constructor({ thresholdMs = 10000, rangeCm = 30, wobbleCm = 3, gapMs = 150, clearMs = 1000 } = {}) {
    this.thresholdMs = thresholdMs; // how long it must stand still
    this.rangeCm = rangeCm;         // anything nearer than this counts as a vehicle
    this.wobbleCm = wobbleCm;       // small sensor noise we ignore
    this.gapMs = gapMs;             // before an alert: a longer gap means a different vehicle
    this.clearMs = clearMs;         // during an alert: must be empty this long before we say "gone"
    this.reset();
  }

  reset() {
    this.state = 'SAFE';
    this.anchor = null;     // distance when the vehicle first stood here
    this.since = null;      // when it arrived
    this.emptySince = null;
  }

  // cm = sensor reading, or null when nothing is seen. now = time in ms.
  update(cm, now) {
    let present = cm !== null && cm > 0 && cm <= this.rangeCm;
    // During an alert only the SAME distance counts. A car passing in the next
    // lane must not keep the alert alive after the stopped vehicle has gone.
    if (present && this.state === 'HAZARD' && Math.abs(cm - this.anchor) > this.wobbleCm) present = false;

    if (!present) {
      if (this.state === 'SAFE') return this.state;
      this.emptySince ??= now;
      const wait = this.state === 'HAZARD' ? this.clearMs : this.gapMs;
      if (now - this.emptySince >= wait) this.reset();
      return this.state; // one missed reading changes nothing
    }

    this.emptySince = null;
    const moved = this.anchor === null || Math.abs(cm - this.anchor) > this.wobbleCm;
    if (moved && this.state !== 'HAZARD') {
      this.anchor = cm;     // new or moving vehicle: start counting again
      this.since = now;
    }
    const still = now - this.since;
    if (this.state !== 'HAZARD') {
      if (still >= this.thresholdMs) this.state = 'HAZARD';
      else if (still >= this.thresholdMs * 0.3) this.state = 'CHECKING';
      else this.state = 'PASSING';
    }
    return this.state;
  }
}
