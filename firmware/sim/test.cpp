// Runs the REAL firmware (../HaltWave/HaltWave.ino, unchanged) as three posts on a computer.
// The sensor readings and the radio are imitated: noise, lost readings and lost messages are added on purpose.
// This is a simulation of the hardware, not a test on real hardware.
#include "Arduino.h"
#include "../HaltWave/StopDetector.h"
World W; SerialPort Serial; WiFiClass WiFi; EspClass ESP; recv_cb RECV[8];
#include "posts.inc"   // made by run.sh: the .ino three times, as post0, post1 and post2

#include <random>
std::mt19937 rng(2026);
double U(double a, double b) { return std::uniform_real_distribution<double>(a, b)(rng); }
double N(double s) { return std::normal_distribution<double>(0, s)(rng); }

// What stands in front of each post's sensor: a list of [from, to, cm]
struct Thing { uint32_t from, to; float cm; };
std::vector<Thing> road[3];
double lossRate = 0;        // share of radio messages that never arrive
bool alive[3] = {true, true, true};
struct Msg { uint32_t at; int to; std::vector<uint8_t> data; };
std::deque<Msg> air;

float trueDistance(int post) {
  if (post > 1) return 0;                 // post 2 has no sensor in our plan
  for (auto &t : road[post]) if (W.now >= t.from && W.now < t.to) {
    double r = U(0, 1);
    if (r < 0.03) return 0;               // 3% of readings come back empty
    if (r < 0.04) return U(40, 90);       // 1% are wild
    return t.cm + N(0.4);                 // small noise
  }
  return 0;
}

void setupWorld() {
  W.distance = trueDistance;
  W.radio = [](int from, const uint8_t *d, int len) {
    for (int to = 0; to < 3; to++) if (to != from && U(0, 1) >= lossRate)
      air.push_back({W.now + (uint32_t)U(1, 6), to, std::vector<uint8_t>(d, d + len)});
  };
}

void step() {   // 2 ms of time for every working post
  W.now += 2;
  for (size_t i = 0; i < air.size();) {
    if (air[i].at <= W.now) {
      Msg m = air[i]; air.erase(air.begin() + i);
      if (alive[m.to] && RECV[m.to]) { int keep = W.current; W.current = m.to; RECV[m.to](nullptr, m.data.data(), (int)m.data.size()); W.current = keep; }
    } else i++;
  }
  if (alive[0]) { W.current = 0; post0::loop(); }
  if (alive[1]) { W.current = 1; post1::loop(); }
  if (alive[2]) { W.current = 2; post2::loop(); }
}
void runFor(uint32_t ms) { uint32_t end = W.now + ms; while (W.now < end) step(); }

struct Stats { int runs = 0, ok = 0; std::vector<double> a, b, c; };
double mean(const std::vector<double> &v) { double s = 0; for (double x : v) s += x; return v.empty() ? NAN : s / v.size(); }
double maxOf(const std::vector<double> &v) { double m = 0; for (double x : v) m = std::max(m, x); return v.empty() ? NAN : m; }

// A vehicle stops in front of post 0 for 12 s, then drives away.
Stats stopRuns(int n) {
  Stats s;
  for (int i = 0; i < n; i++) {
    uint32_t t0 = W.now + 500; float cm = U(8, 25);
    road[0].push_back({t0, t0 + 12000, cm});
    long alertAt = -1, lightAt = -1, offAt = -1;
    while (W.now < t0 + 15000) {
      step();
      if (alertAt < 0 && post0::myState == HAZARD) alertAt = W.now;
      if (lightAt < 0 && post1::flashing) lightAt = W.now;
      if (lightAt >= 0 && offAt < 0 && W.now > t0 + 12000 && !post1::flashing) offAt = W.now;
    }
    s.runs++;
    bool good = alertAt >= 0 && lightAt >= 0 && offAt >= 0;
    if (good) { s.ok++; s.a.push_back((alertAt - t0) / 1000.0); s.b.push_back((lightAt - alertAt) / 1000.0); s.c.push_back((offAt - (t0 + 12000)) / 1000.0); }
    runFor(2000);
  }
  return s;
}

// Vehicles only pass: one at a time (0.3-2.5 s in front), or heavy traffic for 20 s.
Stats passRuns(int n, bool heavy) {
  Stats s;
  for (int i = 0; i < n; i++) {
    uint32_t t = W.now + 300, end = t + (heavy ? 20000 : 3000);
    if (heavy) { while (t < end - 1500) { uint32_t len = (uint32_t)U(400, 900); road[0].push_back({t, t + len, (float)U(10, 28)}); t += len + (uint32_t)U(250, 700); } }
    else road[0].push_back({t, t + (uint32_t)U(300, 2500), (float)U(8, 28)});
    bool alarm = false;
    while (W.now < end + 1500) { step(); alarm |= post0::myState == HAZARD || post1::flashing; }
    s.runs++; if (!alarm) s.ok++;
  }
  return s;
}

// The queue grows back to post 1: post 2 must start flashing.
Stats queueRuns(int n) {
  Stats s;
  for (int i = 0; i < n; i++) {
    uint32_t t0 = W.now + 500;
    road[0].push_back({t0, t0 + 20000, (float)U(8, 25)});
    road[1].push_back({t0 + 7000, t0 + 20000, (float)U(8, 25)});
    long far = -1;
    while (W.now < t0 + 22000) { step(); if (far < 0 && post2::flashing) far = W.now; }
    s.runs++;
    if (far >= 0) { s.ok++; s.a.push_back((far - (t0 + 7000)) / 1000.0); }
    runFor(2000);
  }
  return s;
}

int main() {
  setupWorld();
  W.current = 0; post0::setup(); W.current = 1; post1::setup(); W.current = 2; post2::setup();
  runFor(3000);

  printf("HaltWave firmware, 3 simulated posts (threshold %.0f s)\n\n", post0::detector.thresholdMs / 1000.0);
  auto line = [](const char *name, Stats s) { printf("%-52s %2d/%-2d correct\n", name, s.ok, s.runs); };

  Stats st = stopRuns(50);
  line("Stopped vehicle -> alert and lights (radio loss 0%)", st);
  printf("   alert after %.2f s on average (longest %.2f s); lights %.2f s after the alert; lights off %.2f s after it left\n",
         mean(st.a), maxOf(st.a), mean(st.b), mean(st.c));
  Stats ps = passRuns(50, false);
  line("Single passing vehicle -> no alert", ps);
  Stats hv = passRuns(20, true);
  line("Heavy traffic for 20 s -> no alert", hv);
  Stats qu = queueRuns(20);
  line("Queue reaches post 1 -> post 2 flashes", qu);
  printf("   post 2 started %.2f s after the queue reached post 1 (longest %.2f s)\n", mean(qu.a), maxOf(qu.a));

  lossRate = 0.30;
  Stats lo = stopRuns(30);
  line("Stopped vehicle with 30% of radio messages lost", lo);
  printf("   lights %.2f s after the alert on average (longest %.2f s)\n", mean(lo.b), maxOf(lo.b));
  lossRate = 0;

  alive[0] = false;
  uint32_t dead = W.now; long redAt = -1;
  while (W.now < dead + 6000) { step(); if (redAt < 0 && W.pins[1][22]) redAt = W.now; }
  printf("%-52s %s\n", "Post 0 switched off -> post 1 shows signal lost (red)", redAt >= 0 ? "yes" : "NO");
  if (redAt >= 0) printf("   after %.2f s\n", (redAt - dead) / 1000.0);
  return 0;
}
