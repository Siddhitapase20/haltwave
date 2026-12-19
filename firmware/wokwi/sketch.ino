/*
  HaltWave on ONE simulated ESP32, for wokwi.com (free, in the browser).
  This is a SIMULATION of the detection logic and the lights, not the real road test.
  The radio between posts is left out: the amber LEDs of "post 1" and "post 2"
  are wired to this same board, so the whole idea can be seen on one screen.

  How to use: start the simulation, click the HC-SR04 sensor and move its slider
  below 30 cm (a vehicle in front of it). Keep it there 4 seconds.
*/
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

const int TRIG = 26, ECHO = 27;
const int RED = 22, GREEN = 23;          // post 0: red = stopped vehicle, green = road clear
const int AMBER_POST1 = 18, AMBER_POST2 = 19;
const char *NAMES[] = {"SAFE", "PASSING", "CHECKING", "HAZARD"};

StopDetector detector;
uint32_t hazardSince = 0;

float readCm() {
  digitalWrite(TRIG, LOW); delayMicroseconds(3);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long us = pulseIn(ECHO, HIGH, 6000);  // up to about 1 metre
  return us / 58.0f;
}

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT);
  for (int pin : {RED, GREEN, AMBER_POST1, AMBER_POST2}) pinMode(pin, OUTPUT);
  Serial.println("HaltWave simulation ready. Move the sensor slider below 30 cm.");
}

void loop() {
  static State last = SAFE;
  float cm = readCm();
  State s = detector.update(cm, millis());
  if (s == HAZARD && last != HAZARD) hazardSince = millis();

  bool hazard = s == HAZARD;
  uint32_t t = millis() - hazardSince;
  bool blink = (millis() / 300) % 2 == 0;
  digitalWrite(RED, hazard);
  digitalWrite(GREEN, !hazard);
  digitalWrite(AMBER_POST1, hazard && t >= 180 && blink);   // the warning wave: post 1 first,
  digitalWrite(AMBER_POST2, hazard && t >= 360 && blink);   // then post 2

  if (s != last) Serial.printf("%7.1f s  %-8s  sensor %.1f cm\n", millis() / 1000.0, NAMES[s], cm);
  last = s;
  delay(60);
}
