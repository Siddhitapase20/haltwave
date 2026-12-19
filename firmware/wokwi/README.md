# HaltWave on a simulated ESP32 (Wokwi)

A **simulation** for the demo video, clearly labelled as one. It runs the same stop-detection steps as the real firmware on one virtual ESP32 in the browser. The radio between posts is left out here; `firmware/sim` tests the full three-post firmware with the radio.

1. Open https://wokwi.com and start a new **ESP32** project.
2. Replace `sketch.ino` with the file in this folder, and `diagram.json` with ours.
3. Press the green ▶ button.
4. Click the sensor and move its slider below **30 cm**: a vehicle has stopped.
5. After 4 seconds: the red LED turns on and the two amber LEDs flash one after the other. The serial monitor shows `PASSING → CHECKING → HAZARD`.
6. Move the slider back above 30 cm: after about 1 second everything returns to green.

In the video, say: "This is a simulated ESP32. The hardware test on real boards is our next step."
