/*
  STEP 1: test only the ultrasonic sensor, before using HaltWave.ino.
  Open Tools > Serial Monitor at 115200 baud and move your hand in front of it.
*/
const int TRIG = 26, ECHO = 27;

void setup() {
  Serial.begin(115200);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT_PULLDOWN);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(3);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long us = pulseIn(ECHO, HIGH, 25000);
  if (us == 0) Serial.println("Nothing seen");
  else Serial.printf("%.1f cm\n", us / 58.0);
  delay(200);
}
