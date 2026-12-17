/*
  HaltWave - one program for every ESP32.

  CHANGE ONLY THIS NUMBER before each upload:
    0 = first post, where a vehicle stops (joined to the laptop by USB)
    1 = next post, farther back on the road
    2 = the post behind that ... and so on, up to 5

  Every post can have a sensor AND lights. When the queue of stopped vehicles
  reaches post 1, post 1 sees it and post 2 starts flashing. So the warning
  always stays behind the last vehicle.
*/
#define POST_ID 0

#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include "StopDetector.h"

// ---------- Pins (the same on every post) ----------
const int TRIG = 26, ECHO = 27;       // sensor. Leave empty if this post has none
const int AMBER_1 = 18, AMBER_2 = 19; // warning lights
const int RED = 22;                   // post 0: alert. Other posts: signal lost
const int GREEN = 23;                 // everything is fine

// ---------- Settings ----------
const int WIFI_CHANNEL = 1;           // must be the same on every ESP32
const int POSTS = 6;                  // post numbers 0 to 5
const uint32_t LOST_MS = 3000;        // no message for 3 s = signal lost
const uint32_t WAVE_MS = 180;         // gap between one light and the next
int reach = 1;                        // how many posts behind a stop must flash

// ---------- Message sent through the air ----------
struct __attribute__((packed)) Message {
  char tag[4];      // "HWAV", so we ignore other ESP32 projects nearby
  uint8_t from;     // which post made this message
  uint8_t state;    // SAFE, PASSING, CHECKING or HAZARD at that post
  uint8_t light;    // 1 = its lights are flashing
  uint8_t reach;    // settings, only used when they come from post 0
  uint16_t wait;    // how long a vehicle must stand still, in ms
  float cm;         // what its sensor sees, 0 = nothing
  uint32_t number;  // counts up, so each message is used only once
};

const uint8_t EVERYONE[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
QueueHandle_t inbox;
Message latest[POSTS] = {};       // the newest message from every post
uint32_t heardAt[POSTS] = {};
bool heard[POSTS] = {};

StopDetector detector;
State myState = SAFE;
float myCm = 0;
bool flashing = false;
uint32_t flashStart = 0;

// Runs by itself when a message arrives. Keep it short: only store the message.
#if ESP_ARDUINO_VERSION_MAJOR >= 3
void onReceive(const esp_now_recv_info_t *, const uint8_t *data, int length) {
#else
void onReceive(const uint8_t *, const uint8_t *data, int length) {
#endif
  if (length != sizeof(Message) || memcmp(data, "HWAV", 4) != 0) return;
  Message m;
  memcpy(&m, data, sizeof(m));
  xQueueSend(inbox, &m, 0);
}

void sendMessage(const Message &m) {
  esp_now_send(EVERYONE, (const uint8_t *)&m, sizeof(m));
}

void sendMyStatus() {
  static uint32_t number = 0;
  Message m = {{'H', 'W', 'A', 'V'}, POST_ID, myState, flashing, (uint8_t)reach,
               (uint16_t)detector.thresholdMs, myCm, ++number};
  sendMessage(m);
}

// Reads new messages and passes each one on once, so it also reaches far posts.
void readRadio() {
  Message m;
  while (xQueueReceive(inbox, &m, 0)) {
    if (m.from >= POSTS || m.from == POST_ID || m.state > HAZARD) continue;
    uint32_t now = millis();
    bool restarted = now - heardAt[m.from] > 2000;  // it may be counting from 1 again
    if (heard[m.from] && !restarted && m.number <= latest[m.from].number) continue;
    latest[m.from] = m;
    heardAt[m.from] = now;
    heard[m.from] = true;
    if (m.from == 0) {  // post 0 tells everyone the settings from the laptop
      if (m.reach >= 1 && m.reach <= 5) reach = m.reach;
      if (m.wait >= 2000 && m.wait <= 30000) detector.thresholdMs = m.wait;
    }
    sendMessage(m);
  }
}

bool isOnline(int post) {
  return heard[post] && millis() - heardAt[post] < LOST_MS;
}

// ---------- Sensor ----------
// One ultrasonic reading in cm. 0 means nothing was seen.
float readCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(3);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long us = pulseIn(ECHO, HIGH, 6000);  // give up after about 1 metre
  return us / 58.0f;                             // sound: 58 microseconds per cm, there and back
}

void checkSensor() {
  static float v[3] = {0, 0, 0};
  static int i = 0;
  v[i] = readCm();
  i = (i + 1) % 3;
  // The middle of the last three readings removes single wrong readings
  float middle = max(min(v[0], v[1]), min(max(v[0], v[1]), v[2]));
  myState = detector.update(middle, millis());
  myCm = middle <= detector.rangeCm ? middle : 0;
}

// ---------- Should this post flash? ----------
// Yes, if a vehicle stands here, or at one of the next "reach" posts ahead.
bool mustFlash() {
  if (POST_ID == 0) return false;  // post 0 has no warning lights
  if (myState == HAZARD) return true;
  for (int ahead = max(0, POST_ID - reach); ahead < POST_ID; ahead++) {
    if (isOnline(ahead) && latest[ahead].state == HAZARD) return true;
  }
  return false;
}

void updateLights() {
  static uint32_t wantedSince = 0;
  uint32_t now = millis();
  if (!mustFlash()) {
    flashing = false;
    wantedSince = 0;
  } else {
    if (wantedSince == 0) wantedSince = now;
    if (!flashing && now - wantedSince >= POST_ID * WAVE_MS) {  // makes the wave
      flashing = true;
      flashStart = now;
    }
  }
  bool on = flashing && ((now - flashStart) / 300) % 2 == 0;
  digitalWrite(AMBER_1, on);
  digitalWrite(AMBER_2, on);

  bool anyStop = myState == HAZARD;
  for (int p = 0; p < POSTS; p++) anyStop |= isOnline(p) && latest[p].state == HAZARD;
  bool red = POST_ID == 0 ? anyStop : !isOnline(0);
  digitalWrite(RED, red);
  digitalWrite(GREEN, !red);
}

// ---------- Laptop (post 0 only) ----------
void printPost(int id, int state, float cm, int light) {
  const char *names[] = {"SAFE", "PASSING", "CHECKING", "HAZARD"};
  Serial.printf("{\"id\":%d,\"state\":\"%s\",\"cm\":%.1f,\"light\":%d}\n", id, names[state], cm, light);
}

void tellLaptop() {
  printPost(0, myState, myCm, 0);
  for (int p = 1; p < POSTS; p++) {
    if (isOnline(p)) printPost(p, latest[p].state, latest[p].cm, latest[p].light);
  }
}

long numberAfter(const char *line, const char *name) {
  const char *p = strstr(line, name);
  return p ? atol(p + strlen(name)) : 0;
}

// The laptop can change settings: {"threshold":4000,"reach":1}
void readLaptop() {
  static char line[80];
  static size_t n = 0;
  while (Serial.available()) {
    char c = Serial.read();
    if (c != '\n') {
      if (n < sizeof(line) - 1) line[n++] = c;
      continue;
    }
    line[n] = 0;
    n = 0;
    long ms = numberAfter(line, "\"threshold\":"), r = numberAfter(line, "\"reach\":");
    if (ms >= 2000 && ms <= 30000) detector.thresholdMs = ms;
    if (r >= 1 && r <= 5) reach = r;
  }
}

// ---------- Start ----------
void startRadio() {
  inbox = xQueueCreate(30, sizeof(Message));
  WiFi.mode(WIFI_STA);
  esp_wifi_set_channel(WIFI_CHANNEL, WIFI_SECOND_CHAN_NONE);
  if (esp_now_init() != ESP_OK) {
    Serial.println("ESP-NOW did not start. Restarting.");
    delay(1000);
    ESP.restart();
  }
  esp_now_register_recv_cb(onReceive);
  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, EVERYONE, 6);
  peer.channel = WIFI_CHANNEL;
  esp_now_add_peer(&peer);
}

void setup() {
  Serial.begin(115200);
  for (int pin : {AMBER_1, AMBER_2, RED, GREEN, TRIG}) pinMode(pin, OUTPUT);
  pinMode(ECHO, INPUT_PULLDOWN);  // a missing sensor reads as "nothing seen"

  for (int pin : {AMBER_1, AMBER_2, RED, GREEN}) {  // light check: every LED blinks once
    digitalWrite(pin, HIGH);
    delay(250);
    digitalWrite(pin, LOW);
  }
  startRadio();
}

void loop() {
  static uint32_t sensedAt = 0, sentAt = 0, printedAt = 0;
  static State lastState = SAFE;
  static bool lastFlashing = false;

  readRadio();
  if (POST_ID == 0) readLaptop();
  if (millis() - sensedAt >= 60) {
    sensedAt = millis();
    checkSensor();
  }
  updateLights();

  uint32_t now = millis();
  bool changed = myState != lastState || flashing != lastFlashing;
  if (changed || now - sentAt >= 200) {  // repeat often: one lost message does not matter
    sendMyStatus();
    sentAt = now;
  }
  if (POST_ID == 0 && (changed || now - printedAt >= 300)) {
    tellLaptop();
    printedAt = now;
  }
  lastState = myState;
  lastFlashing = flashing;
  delay(2);
}
