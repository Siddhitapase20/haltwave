# ESP32 program

Wiring: `docs/wiring.png`. Board in Arduino IDE: **ESP32 Dev Module**. Package: **esp32 by Espressif, 3.x**.

## Upload steps
1. Upload `SensorTest` to one ESP32. Serial Monitor (115200) must show sensible cm values.
2. Open `HaltWave/HaltWave.ino`. Set `#define POST_ID 0` and upload to the first ESP32.
3. Change it to `1` and upload to the second. Change it to `2` and upload to the third.
4. At start every LED blinks once. Green on posts 1 and 2 means they hear post 0. Red means signal lost.
5. **Close Serial Monitor.** Then use **Live road > Find USB ports > Connect** in the dashboard.

If uploading stops at `Connecting....`, hold the BOOT button on the ESP32 until it continues.

## What you should see
| You do | What happens |
|---|---|
| A toy vehicle stands at post 0 for 4 seconds | Post 1 flashes |
| A second vehicle stands at post 1 (the queue is growing) | Post 2 flashes too |
| Tick **Wet road** in the dashboard | One stop lights two posts |
| Switch off post 0 and stop a vehicle at post 1 | Posts 1 and 2 still flash |

## Messages to the laptop
One line of JSON for each post, about three times a second:

    {"id":1,"state":"HAZARD","cm":11.2,"light":1}

The laptop sends back: `{"threshold":4000,"reach":1}`.
A post that is silent for 5 seconds is shown as offline.
`"light":1` means the post was told to flash. It does not prove that the LED itself works.
