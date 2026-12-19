# HaltWave

**Roadside posts that warn drivers about a stopped vehicle ahead, and ask them to slow down when the road is unsafe.**

Team HighwayHawks · IIT Madras Road Safety Hackathon 2027 · Theme 1: Safer Speeds on Rural Roads and Highways

![The HaltWave dashboard: vehicles stopped at night, and warning lights flashing behind the queue](docs/dashboard.png)

---

## 1. Theme and problem

**Theme 1: Safer Speeds on Rural Roads and Highways.**

On Indian highways, trucks often stop on the road or the shoulder because of a breakdown, for rest, or outside a dhaba. At night or in fog, drivers behind see the stopped truck too late and crash into it. When a queue forms, the next drivers crash into the back of the queue.

- In 2024, crashes with parked vehicles killed **4,486 people** in India (MoRTH, *Road Accidents in India 2024*).
- 42.5% of all crashes happened between 6 pm and 6 am.
- On 13 November 2026, on the Samruddhi Expressway, a truck hit a queue of vehicles that had stopped on the road; about 18 vehicles were damaged (news reports differ on the numbers).

## 2. Solution overview

**What it does.** Small posts stand every 100 m on risky parts of a highway. When a vehicle stops, the posts behind it flash amber, so drivers coming from behind slow down in time. If the queue grows, the warning moves back with it. The same posts also measure speed and ask drivers to slow down at night, in fog or in rain.

**Who uses it.**

| Who | How |
|---|---|
| Every driver | Sees the flashing lights. No app, phone or internet needed |
| Highway patrol | Sees every stop on a dashboard and gets an alert if a vehicle stays stopped too long |
| NHAI and traffic police | See where trucks stop again and again (truck parking needed) and where drivers are too fast |

## 3. How it works

```
 Sensor + ESP32 posts  --(ESP-NOW radio, no internet)-->  other posts flash amber
        |
       USB (post 0 only)
        v
 Node.js server  -->  React dashboard in the browser
```

1. **Find a stopped vehicle.** If a vehicle stands in front of a sensor for 10 seconds (4 seconds in the demo), the post marks it as stopped. Moving traffic does not trigger it.
2. **Warn behind it.** The posts behind the stopped vehicle flash. The warning starts further back when traffic is faster or the road is wet (for example 300 m at 87 km/h on a dry road, 400 m on a wet road). This comes from the stopping distance of a vehicle.
3. **Move with the queue.** Every post can have a sensor. When the queue reaches the next post, that post sees a standing vehicle too, and the warning moves further back.
4. **Check speed.** Two sensors 100 m apart time every vehicle: speed = 100 m ÷ time. A board shows the speed and flashes SLOW DOWN when it is above the safe speed. The safe speed is lower at night, in fog and on a wet road. (Software only so far; not yet in the ESP32 code.)
5. **Tell the patrol.** The dashboard shows every stop and every post that stops reporting. If a vehicle stays stopped for 10 minutes (20 seconds in the demo), it prepares an alert message for the patrol or the NHAI helpline 1033.
6. **Driver screen (optional extra).** Shows what a phone or car screen could show a driver 1 km before the stop, with a spoken warning in Hindi or English. The link to a real navigation app is not built yet.
7. **Plan a stretch.** Works out how many posts a road needs and their rough cost.

**The app has seven screens:** Live road, Speed check, Simulator, Real traffic, Data and hotspots, Plan a stretch, Test log.

**Folders**

| Folder | What is inside |
|---|---|
| `server/` | Node.js server: stop detector, demo mode, USB input from the ESP32 |
| `dashboard/` | React app (the screens) |
| `shared/` | Warning-distance and speed-check maths, used by the server and the app |
| `firmware/HaltWave/` | ESP32 code, the same for every post (only `POST_ID` changes) |
| `firmware/SensorTest/` | Small program to check one sensor |
| `firmware/sim/` | Runs the real ESP32 code on a computer as three posts, for testing |
| `firmware/wokwi/` | One simulated ESP32 for wokwi.com |
| `scripts/` | Real traffic test (Python) |
| `data/` | Crash data, real traffic data and their sources |
| `docs/` | Wiring diagram |

## 4. Setup and run

**Software (any Windows, Mac or Linux laptop)**

1. Install [Node.js](https://nodejs.org) version 20.19 or newer.
2. Open a terminal in this folder and run:

```
npm run setup
npm start
```

3. Open **http://localhost:3000** in a browser. Stop the app with Ctrl + C.

On Windows PowerShell, type `npm.cmd` instead of `npm` if `npm` is blocked.

Without hardware the app runs in **demo mode**. Good first steps: on **Live road** press **Play a night pile-up**, then open **Real traffic**.

**Tests**

```
npm test                              # 26 automatic tests
python scripts/real_traffic_test.py   # real traffic test (needs Python 3 with pandas and numpy)
sh firmware/sim/run.sh                # ESP32 code on a computer (needs g++; Linux, Mac or WSL)
```

**Hardware (model road with 3 posts)**

1. Install the Arduino IDE and the ESP32 boards package (esp32 by Espressif, version 3.x).
2. Wire each post as in `docs/wiring.png` and `firmware/README.md`. The HC-SR04 ECHO pin goes through a 1 kΩ / 2 kΩ divider, because the ESP32 takes only 3.3 V.
3. Open `firmware/HaltWave/HaltWave.ino`, set `#define POST_ID` to 0, 1 or 2, and upload to each board.
4. Connect post 0 to the laptop by USB. In the app: **Live road > More > Find USB ports > Connect**.

## 5. Data and components

**Data**

| Data | Used for | Source |
|---|---|---|
| Crash data 2024 (`data/*.csv`) | Problem and evidence | MoRTH, *Road Accidents in India 2024*. Details in `data/SOURCES.md` |
| Real traffic (`data/real_traffic/ngsim_i80_lane2.csv.gz`) | Testing the stop detector and the speed check | NGSIM I-80, US Federal Highway Administration, public domain: 682 vehicles, positions and speeds every 0.1 s |
| Hotspot places in the demo | Showing the report | Made up by us, and marked as made up in the app |

**Components for the 3-post model road** (approximate online prices in India, December 2026)

| Part | Qty | Price each | Total |
|---|---|---|---|
| ESP32 board (+1 spare) | 4 | ₹450 | ₹1,800 |
| HC-SR04 ultrasonic sensor (+1 spare) | 3 | ₹80 | ₹240 |
| Amber LEDs (5 mm, bright) | 6 | ₹5 | ₹30 |
| Red and green LEDs | 6 | ₹3 | ₹18 |
| Resistors: 220 Ω, 1 kΩ, 2 kΩ | 20 | ₹1 | ₹20 |
| Breadboards | 3 | ₹80 | ₹240 |
| Jumper wires (set) | 1 | ₹120 | ₹120 |
| USB data cables | 3 | ₹100 | ₹300 |
| Power banks (posts 1 and 2) | 2 | ₹500 | ₹1,000 |
| **Total** | | | **about ₹3,800** |

A real post on a highway would use a radar sensor, a bright amber light, a solar panel and a pole: about ₹15,000 to 25,000 per post (our estimate, to be checked with sellers). All parts run at 5 V or less, so the model is safe to handle.

**Hardware status:** the design, wiring diagram, parts list and ESP32 code are ready. The posts are not built yet, so there are no build photos. We will build them if we are shortlisted.

## 6. Results

We report what we tested, and what we have not tested yet.

**a) Automatic tests** (`npm test`): 26 of 26 pass. They cover the stop detector, warning distance, moving warning, speed check and simulator.

**b) Real traffic test** (`scripts/real_traffic_test.py`, Real traffic screen). Our stop detector on 682 real vehicles in a traffic jam (NGSIM I-80, USA, 13 April 2005, 26.6 minutes, median speed 25.7 km/h). Five virtual posts, 100 m apart, with sensor noise added. Alert after 10 seconds.

| Test | Result |
|---|---|
| Vehicles passing the sensors | 2,868 |
| Vehicles that stopped over a sensor for a moment | 20 |
| Vehicles that really stood still for 10 s or more | 1, found by HaltWave |
| False alarms | 0 |
| Alerts if we waited only 2 s / 4 s / 10 s | 38 / 5 / 1 |
| Speed check: vehicles measured within 1 km/h | 516 of 518 |

This is why we wait 10 seconds: in a jam, a shorter wait would flash the lights again and again.

**c) ESP32 code in simulation** (`firmware/sim`). The real `HaltWave.ino`, unchanged, runs on a computer as three posts. We added sensor noise, lost readings and radio delays.

| Test | Result |
|---|---|
| Vehicle stops in front of post 0 | 50 of 50 found; alert after 4.11 s on average (demo setting 4 s) |
| Lights behind it turn on | 0.18 s after the alert |
| Single passing vehicle / heavy traffic | 50 of 50 and 20 of 20 with no alert |
| Queue reaches post 1, so post 2 flashes | 20 of 20 |
| 30% of radio messages lost | 30 of 30 still worked |
| Post 0 switched off | Post 1 shows "signal lost" after 2.9 s |

**d) Simulator** (Simulator screen). 60 vehicles meet a blocked road at night, average of 60 runs: 3.2 crash with no warning, 1.7 with lights at one fixed place, 1.2 with HaltWave. This is an early indication from our own model, not a real result. It depends most on how many drivers obey the lights, which is our assumption.

**Where it fails or is not tested yet**

- Not tested on real ESP32 boards yet (planned after shortlisting).
- The real traffic data is from the USA, in daylight, with lane discipline. Indian mixed traffic, night, rain and fog still need a road pilot. The recording has no breakdown, so a real breakdown was tested only in simulation (c).
- A vehicle that stands still for less than 10 seconds gets no alert. This is on purpose.
- The ultrasonic sensor sees only about 1 m. A real road needs a radar sensor.
- Drivers who are asleep or ignore the lights are not helped. Heavy fog also hides the lights.
- Vehicles can stop where there are no posts. A very long queue can be longer than the posts; then the dashboard asks the patrol to place a portable post.

## 7. Demo and pitch links

- Demo video (2 minutes): https://drive.google.com/file/d/1wUU1zov4Z-O49UyQxsSn3QBNhus8oMMQ/view?usp=sharing
- Pitch deck: https://docs.google.com/presentation/d/1ku5OtCaqa3Y0UiglNrBCdR6If-n-t2nw/edit?usp=sharing
- Code: https://github.com/Siddhitapase20/haltwave

## 8. Team

| Name | What they built |
|---|---|
| Siddhi Tapase (team lead) | Hardware: post design, wiring and ESP32 code; research on crash data and earlier work |
| Dhanshree Mungle | Software: dashboard, simulator, speed check, real traffic test |

B.Tech Computer Science and Engineering, Ramdeobaba University, Nagpur.

## Credits

- Earlier work we build on: Oliveira and others, 2017 (roadside modules that warn about stopped vehicles); patents US12718688B2 (Lagan Crawl) and US10490065B2 (Intel); US work-zone queue warning systems. We do not claim to be the first.
- Data: MoRTH, *Road Accidents in India 2024*; NGSIM I-80 trajectories, US Federal Highway Administration (public domain).
- Libraries: React, Vite, Express, ws, serialport. Font: Barlow.
- AI help: Claude was used for code and research support.
