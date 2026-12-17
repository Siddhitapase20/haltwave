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

| Folder | What is inside |
|---|---|
| `server/` | Detection steps, demo mode, USB input, saved results |
| `dashboard/` | The four screens |
| `shared/` | Warning-distance formula, used by both |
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
Sources are in `data/SOURCES.md`.
TODO: parts list with real prices, circuit diagram, build photos.

## 6. Results
TODO: fill from the **Test log** screen, ESP32 mode only.

| Measure | Result | Guide target |
|---|---|---|
| Stops detected (out of 50) | TODO | 80% or more |
| False alarms (out of 50 passes) | TODO | 15% or less |
| Average time to alert | TODO | under 20 s |

The simulator is not a real road test. Its result depends mostly on how many drivers obey the lights, which is our assumption.

**Where it fails**
- The ultrasonic sensor sees only a short distance. A real road needs radar.
- A driver who is asleep or ignores the lights is not helped.
- Vehicles can stop where there are no posts. Patrol teams would need a portable set.
- The model has 3 posts. A real queue can be longer than any fixed set of posts.
- Heavy fog also hides the warning lights.
- TODO: add what you find in your own tests.

## 7. Demo and pitch links
TODO: video link, pitch deck link.

## 8. Team
TODO: who built what.

## Credits
- Earlier work: Oliveira et al., 2017, *Intelligent Sensors for Real-Time Hazard Detection and Visual Indication on Highways*. Their modules use headlights and warn other modules by radio. HaltWave detects a vehicle without its lights on and reports parking hotspots.
- Libraries: React, Vite, Express, ws, serialport. Font: Barlow.
- AI help: Claude was used for code and research support.
