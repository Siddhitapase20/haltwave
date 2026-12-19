# HaltWave

When a vehicle stops on a highway, the road behind it warns the drivers who are coming.

Team HighwayHawks | Road Safety Innovation Challenge and Hackathon 2027, IIT Madras

## 1. Theme and problem
**Theme 1: Safer Speeds on Rural Roads and Highways.**
A vehicle breaks down or parks on a highway. Drivers coming from behind notice it too late.
On 13 November 2026 a tanker overturned on the Samruddhi Expressway in Buldhana district. Vehicles queued behind it.
About five hours later a container truck hit the end of that queue and around 20 vehicles were damaged (news reports differ on the numbers).
In 2024, 4,486 people in India died in crashes with parked vehicles (all parked vehicles, not only trucks; MoRTH).

## 2. Solution overview
A roadside sensor finds a vehicle that has stopped. Warning lights behind it turn on, with no app and no action from the driver.
Highway patrol sees the place on a dashboard. Places where vehicles stop again and again are listed for proper truck parking.
The same posts also **check speed**: the time between two sensors gives each vehicle's speed, and a display post asks drivers who are too fast for the conditions (night, fog, wet road) to slow down.

## 3. How it works
    Sensor -> ESP32 -> (ESP-NOW wireless) -> warning light posts
                |
               USB
                v
         Node.js server -> React dashboard

1. A vehicle must stand still for 10 seconds (4 seconds in the demo) before an alert.
2. The warning distance grows with traffic speed and on a wet road.
3. Each post reports that it is alive. A silent post is shown as offline.
4. **The warning moves.** Every post can have a sensor. When the queue reaches the next post, the post behind it starts to flash, so the warning stays behind the last vehicle.
5. **Speed check.** Two sensors 100 m apart time each vehicle. Speed = 100 m ÷ time. The safe speed is the posted limit, or lower when a driver could not stop within what they can see (night, fog, wet road). Speeds are counted for an overspeed hotspot report. In the dashboard this is a demo with made-up vehicles; it is not yet in the ESP32 program.
6. **Driver screen.** An optional extra: what a phone or car screen would show a driver coming towards the stop (distance to the queue, speed against safe speed, spoken warning in Hindi or English), from 1 km away. The link to a real navigation app is not built yet; the roadside lights work without it.
7. **Patrol alert.** If a vehicle stays stopped too long (10 minutes on a real road, 20 seconds in the demo), the dashboard flags a possible breakdown or crash and prepares a message for the patrol, a tow service or the NHAI helpline 1033.
8. **Plan a stretch.** A calculator for how many posts a road needs and their rough cost, for risky spots only or a whole stretch. Prices are our estimates and can be changed.
9. **One-click night pile-up.** On the Live road page, a fixed demo like the Samruddhi Expressway pile-up: night, fast traffic, a truck stops and a queue builds up.

| Folder | What is inside |
|---|---|
| `server/` | Detection steps, demo mode, USB input, saved results |
| `dashboard/` | The six screens |
| `shared/` | Warning-distance and speed-check maths, used by both |
| `firmware/` | ESP32 programs and wiring |
| `data/` | CSV files and their sources |

## 4. Setup and run
Install Node.js 22.12 or newer. In this folder:

    npm run setup     (only the first time)
    npm start

Open http://localhost:3000. Stop it with Ctrl + C.
Run the automatic checks with `npm test`.
Without hardware it runs in demo mode. With hardware: **Live road > Find USB ports > Connect**.

## 5. Data and components
**Data.** Crash data from MoRTH, *Road Accidents in India 2024*, in `data/` as CSV files. Sources are in `data/SOURCES.md`. The hotspot places in the demo are invented and marked as such.

**Parts for the 3-post model road** (approximate online prices in India, December 2026):

| Part | Qty | Approx. price | Total |
|---|---|---|---|
| ESP32 dev board (+1 spare) | 4 | ₹450 | ₹1,800 |
| HC-SR04 ultrasonic sensor (+1 spare) | 3 | ₹80 | ₹240 |
| Amber LEDs (5 mm, bright) | 6 | ₹5 | ₹30 |
| Red and green LEDs | 6 | ₹3 | ₹18 |
| 220 Ω resistors, 1 kΩ and 2 kΩ (sensor divider) | 20 | ₹1 | ₹20 |
| Breadboards | 3 | ₹80 | ₹240 |
| Jumper wires (set) | 1 | ₹120 | ₹120 |
| USB data cables | 3 | ₹100 | ₹300 |
| Power banks (for posts 1 and 2) | 2 | ₹500 | ₹1,000 |
| **Total** | | | **about ₹3,800** |

Wiring: `docs/wiring.png` and `firmware/README.md`. A field post would use a radar sensor, an amber LED beacon, a solar panel and a pole; our rough estimate is ₹15,000–25,000 per post (see the **Plan a stretch** screen; prices to be confirmed with vendors).

## 6. Results
**What has been tested:** the software, and the ESP32 firmware in a computer simulation. **Not yet tested:** the firmware on real ESP32 boards and sensors. That is our next step.

**a) Automated software tests** (`npm test`): 26 of 26 pass. They cover the stop detector, the warning distance, the moving warning, the speed check maths and the simulator.

**b) ESP32 firmware in simulation** (`firmware/sim`). The real `HaltWave.ino`, unchanged, is built for a computer and run as three posts. The sensor and the radio are imitated: every reading has noise, 3% of readings are lost and 1% are wild, and radio messages arrive 1–6 ms late. Run it with `sh firmware/sim/run.sh` (Linux, Mac or WSL).

| Test | Result |
|---|---|
| Stopped vehicle → alert and lights | 50 / 50 correct |
| Time to alert (threshold 4 s) | 4.11 s on average, 4.18 s longest |
| Lights on after the alert | 0.18 s |
| Lights off after the vehicle leaves | 1.10 s |
| Single passing vehicle (0.3–2.5 s in front) → no alert | 50 / 50 correct |
| Heavy traffic for 20 s → no alert | 20 / 20 correct |
| Queue reaches post 1 → post 2 flashes | 20 / 20 correct, 4.47 s after the queue arrives |
| Stopped vehicle with 30% of radio messages lost | 30 / 30 correct, lights 0.22 s after the alert (longest 0.39 s) |
| Post 0 switched off → post 1 shows "signal lost" | Yes, after 2.92 s |

These are simulation results. Real sensors, real radio range and real weather can behave differently.

**c) Driver simulator** (Simulator screen). 60 vehicles meet a blocked road at night, average of 60 runs: 3.2 crash with no warning, 1.7 with lights at one fixed place, 1.2 with HaltWave. The result depends mostly on our assumption of how many drivers obey the lights.

**Where it fails**
- The ultrasonic sensor sees only about 1 m. A real road needs radar.
- A vehicle that stands still for less than the threshold (4 s in the demo, 10 s on a real road) gets no alert, by design.
- A driver who is asleep or ignores the lights is not helped.
- Vehicles can stop where there are no posts. Patrol teams would need a portable set.
- The model has 3 posts. A real queue can be longer than any fixed set of posts; the dashboard then asks the patrol to place a portable post.
- Heavy fog also hides the warning lights.
- Real radio range between posts 100 m apart has not been measured.

## 7. Demo and pitch links
- Demo video: TODO (Google Drive link)
- Pitch deck: TODO (Google Drive link)

## 8. Team
TODO: who built what.

## Credits
- Earlier work: Oliveira et al., 2017, *Intelligent Sensors for Real-Time Hazard Detection and Visual Indication on Highways*. Their modules use headlights and warn other modules by radio. HaltWave detects a vehicle without its lights on and reports parking hotspots.
- Libraries: React, Vite, Express, ws, serialport. Font: Barlow.
- AI help: Claude was used for code and research support.
