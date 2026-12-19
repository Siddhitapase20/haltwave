// Pretend Arduino + ESP32 for testing the real firmware on a computer.
#pragma once
#include <stdint.h>
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <algorithm>
#include <deque>
#include <vector>
#include <string>
#include <functional>
using std::min; using std::max;
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT_PULLDOWN 2
#define ESP_ARDUINO_VERSION_MAJOR 3
#define ESP_OK 0
#define WIFI_STA 1
#define WIFI_SECOND_CHAN_NONE 0
typedef int esp_err_t;
struct esp_now_recv_info_t { int dummy; };
struct esp_now_peer_info_t { uint8_t peer_addr[6]; int channel; };

// ---- the virtual world, provided by the test ----
struct World {
  uint32_t now = 0;
  int current = 0;                         // which post's code is running
  std::function<float(int)> distance;      // what each post's sensor would really see, 0 = nothing
  std::function<void(int, const uint8_t *, int)> radio; // a post sends a message
  int pins[8][40] = {};
  std::string serial[8];
};
extern World W;
inline uint32_t millis() { return W.now; }
inline void delay(int) {}
inline void delayMicroseconds(int) {}
inline void pinMode(int, int) {}
inline void digitalWrite(int pin, int v) { W.pins[W.current][pin] = v; }
inline unsigned long pulseIn(int, int, unsigned long timeout) {
  float cm = W.distance(W.current);
  unsigned long us = (unsigned long)(cm * 58.0f);
  return cm <= 0 || us > timeout ? 0 : us;
}
struct SerialPort {
  void begin(int) {}
  int available() { return 0; }
  int read() { return -1; }
  void println(const char *s) { W.serial[W.current] += s; W.serial[W.current] += "\n"; }
  template <typename... A> void printf(const char *f, A... a) { char b[200]; snprintf(b, sizeof b, f, a...); W.serial[W.current] += b; }
};
extern SerialPort Serial;
struct WiFiClass { void mode(int) {} };
extern WiFiClass WiFi;
struct EspClass { void restart() { abort(); } };
extern EspClass ESP;
inline esp_err_t esp_wifi_set_channel(int, int) { return 0; }
inline esp_err_t esp_now_init() { return 0; }
inline esp_err_t esp_now_add_peer(const esp_now_peer_info_t *) { return 0; }
inline esp_err_t esp_now_send(const uint8_t *, const uint8_t *data, size_t len) { W.radio(W.current, data, (int)len); return 0; }
typedef void (*recv_cb)(const esp_now_recv_info_t *, const uint8_t *, int);
extern recv_cb RECV[8];
inline esp_err_t esp_now_register_recv_cb(recv_cb f) { RECV[W.current] = f; return 0; }
// FreeRTOS queue
struct Queue { std::deque<std::vector<uint8_t>> items; size_t size, max; };
typedef Queue *QueueHandle_t;
inline QueueHandle_t xQueueCreate(int n, size_t s) { return new Queue{{}, s, (size_t)n}; }
inline int xQueueSend(QueueHandle_t q, const void *p, int) {
  if (q->items.size() >= q->max) return 0;
  q->items.emplace_back((const uint8_t *)p, (const uint8_t *)p + q->size); return 1; }
inline int xQueueReceive(QueueHandle_t q, void *p, int) {
  if (q->items.empty()) return 0;
  memcpy(p, q->items.front().data(), q->size); q->items.pop_front(); return 1; }
