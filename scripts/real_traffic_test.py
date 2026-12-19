"""
Real traffic test: HaltWave's stop detector and speed check on real vehicle trajectories.

Data: NGSIM I-80, Emeryville, California, 13 April 2005 (US Federal Highway Administration,
public domain). Lane 2, positions and speeds of every vehicle every 0.1 s, with stop-and-go jams.
A copy is in this repository: data/real_traffic/ngsim_i80_lane2.csv.gz (about 5 MB).
It was downloaded (about 21 MB unpacked) from:
https://data.transportation.gov/resource/8ect-6jqj.csv?%24select=vehicle_id%2Cglobal_time%2Clane_id%2Clocal_y%2Cv_vel%2Cv_class%2Cv_length&%24where=location%3D%27i-80%27%20AND%20lane_id%3D2&%24order=global_time&%24limit=400000

Run:  python scripts/real_traffic_test.py            (uses the copy in this repository)
Needs: Python 3, pandas, numpy. Writes data/real_traffic/results.json

What it does:
1. Places five virtual sensor posts on the road, 100 m apart (at 50, 150, 250, 350, 450 m).
2. Each post "sees" a vehicle while the vehicle covers that point. Like a real sensor it gets the
   vehicle's side distance with noise; 3% of readings are lost and 1% are wild.
3. The same stop detector as the dashboard and the ESP32 decides PASSING / CHECKING / HAZARD
   (alert after 10 s standing still, the real-road setting).
4. Truth: one vehicle covering a sensor for 10 s or more. Alerts are compared with the truth.
5. Speed check: time between sensors at 150 m and 250 m, readings every 0.1 s, compared with the
   exact crossing times.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

FT = 0.3048
POSTS = [50, 150, 250, 350, 450]
THRESHOLD_S = 10


class StopDetector:
    """Same steps as server/detector.js and firmware/HaltWave/StopDetector.h."""

    def __init__(self, threshold_ms=10000, range_cm=30, wobble_cm=3, gap_ms=150, clear_ms=1000):
        self.th, self.range, self.wobble, self.gap, self.clear = threshold_ms, range_cm, wobble_cm, gap_ms, clear_ms
        self.reset()

    def reset(self):
        self.state, self.anchor, self.since, self.empty = 'SAFE', None, None, None

    def update(self, cm, now):
        present = cm is not None and 0 < cm <= self.range
        if present and self.state == 'HAZARD' and abs(cm - self.anchor) > self.wobble:
            present = False
        if not present:
            if self.state == 'SAFE':
                return self.state
            if self.empty is None:
                self.empty = now
            if now - self.empty >= (self.clear if self.state == 'HAZARD' else self.gap):
                self.reset()
            return self.state
        self.empty = None
        if (self.anchor is None or abs(cm - self.anchor) > self.wobble) and self.state != 'HAZARD':
            self.anchor, self.since = cm, now
        still = now - self.since
        if self.state != 'HAZARD':
            self.state = 'HAZARD' if still >= self.th else ('CHECKING' if still >= 0.3 * self.th else 'PASSING')
        return self.state


def stays_over(d, post):
    """Each continuous time a vehicle covers the sensor point: (vehicle, start, end, lowest speed)."""
    occ = d[(d.y - d.L <= post) & (d.y >= post)]
    out = []
    for vid, g in occ.groupby('vehicle_id'):
        t = np.sort(g.t.values)
        br = np.where(np.diff(t) > 0.5)[0]
        for a, b in zip(np.r_[0, br + 1], np.r_[br, len(t) - 1]):
            out.append((post, vid, t[a], t[b], g.v.min()))
    return out


def main(path):
    raw = pd.read_csv(path)
    d = raw.assign(t=(raw.global_time - raw.global_time.min()) / 1000.0,
                   y=raw.local_y * FT, L=raw.v_length * FT, v=raw.v_vel * FT)
    rng = np.random.default_rng(7)
    side = {vid: rng.uniform(10, 25) for vid in d.vehicle_id.unique()}
    times = np.round(np.sort(d.t.unique()), 1)

    stays = pd.DataFrame([s for p in POSTS for s in stays_over(d, p)], columns=['post', 'vid', 'start', 'end', 'minv'])
    stays['dur'] = stays.end - stays.start
    truth = stays[stays.dur >= THRESHOLD_S]

    alerts = []
    for p in POSTS:
        occ = d[(d.y - d.L <= p) & (d.y >= p)]
        seen = occ.groupby(occ.t.round(1)).vehicle_id.first()
        det, hazard = StopDetector(threshold_ms=THRESHOLD_S * 1000), []
        for t in times:
            cm = None
            if t in seen.index:
                r = rng.random()
                cm = None if r < 0.03 else (rng.uniform(40, 90) if r < 0.04 else side[seen.at[t]] + rng.normal(0, 0.4))
            hazard.append(det.update(cm, int(round(t * 1000))) == 'HAZARD')
        edges = np.diff(np.r_[0, np.array(hazard, int), 0])
        for a, b in zip(np.where(edges == 1)[0], np.where(edges == -1)[0] - 1):
            alerts.append((p, times[a], times[b]))
    alerts = pd.DataFrame(alerts, columns=['post', 'start', 'end'])

    found = [((alerts.post == s.post) & (alerts.start <= s.end + 1.5) & (alerts.end >= s.start)).any() for s in truth.itertuples()]
    false = [not ((truth.post == a.post) & (truth.start <= a.end) & (truth.end + 1.5 >= a.start)).any() for a in alerts.itertuples()]

    # speed check between 150 m and 250 m
    A, B, speeds = 150, 250, []
    for vid, g in d.groupby('vehicle_id'):
        g = g.sort_values('t')
        y, t = g.y.values, g.t.values
        if y.min() > A or y.max() < B:
            continue
        iA, iB = np.argmax(y >= A), np.argmax(y >= B)
        if iA == 0 or iB == 0 or t[iB] <= t[iA]:
            continue
        exact = lambda i, P: t[i - 1] + (P - y[i - 1]) / (y[i] - y[i - 1]) * (t[i] - t[i - 1])
        speeds.append((100 / (t[iB] - t[iA]) * 3.6, 100 / (exact(iB, B) - exact(iA, A)) * 3.6))
    sp = pd.DataFrame(speeds, columns=['measured', 'exact'])
    err = (sp.measured - sp.exact).abs()

    res = {
        'data': 'NGSIM I-80 lane 2, Emeryville CA, 13 Apr 2005 (FHWA, public domain)',
        'vehicles': int(d.vehicle_id.nunique()),
        'minutes': round((len(times) * 0.1) / 60, 1),
        'roadMetres': round(float(d.y.max()), 0),
        'medianSpeedKmh': round(float(np.median(d.v)) * 3.6, 1),
        'sensorPasses': int(len(stays)),
        'fullStopsOverSensor': int((stays.minv * 3.6 < 1).sum()),
        'thresholdS': THRESHOLD_S,
        'realLongStays': int(len(truth)),
        'found': int(sum(found)),
        'alerts': int(len(alerts)),
        'falseAlarms': int(sum(false)),
        'alertsByThreshold': [{'seconds': s, 'alerts': int((stays.dur >= s).sum())} for s in [2, 4, 6, 8, 10, 15]],
        'speedChecks': int(len(sp)),
        'speedWithin1Kmh': int((err <= 1).sum()),
        'speedErrorMedianKmh': round(float(err.median()), 2),
        'speedError95Kmh': round(float(np.percentile(err, 95)), 2),
        'speed85thKmh': round(float(np.percentile(sp.measured, 85)), 1),
    }
    out = Path(__file__).resolve().parent.parent / 'data' / 'real_traffic' / 'results.json'
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(res, indent=2))
    print(json.dumps(res, indent=2))


if __name__ == '__main__':
    here = Path(__file__).resolve().parent.parent / 'data' / 'real_traffic' / 'ngsim_i80_lane2.csv.gz'
    main(sys.argv[1] if len(sys.argv) > 1 else here)
