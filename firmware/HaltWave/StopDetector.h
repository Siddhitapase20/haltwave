// Decides if a vehicle is only passing or has really stopped.
// Same steps as server/detector.js.
#pragma once
#include <math.h>
#include <stdint.h>

enum State : uint8_t { SAFE, PASSING, CHECKING, HAZARD };

class StopDetector {
 public:
  uint32_t thresholdMs = 4000;  // must stand still this long (10000 on a real road)
  float rangeCm = 30;           // anything nearer than this counts as a vehicle
  float wobbleCm = 3;           // small sensor noise we ignore
  uint32_t gapMs = 150;         // before an alert: a longer gap means a different vehicle
  uint32_t clearMs = 1000;      // during an alert: must be empty this long before "gone"
  State state = SAFE;

  // cm = distance, or 0 when nothing is seen. now = millis()
  State update(float cm, uint32_t now) {
    bool present = cm > 0 && cm <= rangeCm;
    // During an alert only the SAME distance counts. A car passing in the next
    // lane must not keep the alert alive after the stopped vehicle has gone.
    if (present && state == HAZARD && fabsf(cm - anchor) > wobbleCm) present = false;

    if (!present) {
      if (state == SAFE) return state;
      if (!empty) { empty = true; emptySince = now; }
      uint32_t wait = state == HAZARD ? clearMs : gapMs;
      if (now - emptySince >= wait) { state = SAFE; empty = false; }
      return state;
    }

    empty = false;
    if (state != HAZARD) {
      if (state == SAFE || fabsf(cm - anchor) > wobbleCm) {  // new or moving vehicle
        anchor = cm;
        since = now;
      }
      uint32_t still = now - since;
      if (still >= thresholdMs) state = HAZARD;
      else if (still >= thresholdMs * 3 / 10) state = CHECKING;
      else state = PASSING;
    }
    return state;
  }

 private:
  float anchor = 0;
  uint32_t since = 0, emptySince = 0;
  bool empty = false;
};
