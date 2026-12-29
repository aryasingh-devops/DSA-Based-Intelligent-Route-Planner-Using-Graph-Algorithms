# 🛣️ Intelligent Route Planner Using Graph Algorithms

---

## 📖 Overview

Wayfinder is an interactive browser demo that models a small city as a directed, weighted road graph. Choose a start and destination, compare route objectives, and toggle rush-hour traffic or a road closure to see the recommended route and trip metrics update.

The app is deliberately self-contained: the graph, routing engine, and schematic map run in the browser, and a tiny Node.js server serves the files. It does not need a map API key, external dataset, Python environment, or package installation.

---

## 📸 Output Screenshots

![alt text](<Screenshot 2026-12-29 121934.png>)
![alt text](<Screenshot 2026-12-29 121941.png>)

---

## 🎥 Demo Video

https://youtu.be/0qy5X82cbe8?si=QI4y1r_kmt0zWYUT

---

## 🎯 Problem Statement

Find a feasible path through a road network while optimizing a traveler’s goal. A road is more than a connection: its distance, speed, tolls, road class, and current traffic influence route quality. The planner supports shortest-path searches for fastest, shortest, lowest-toll, eco-oriented, and balanced journeys, and applies closures and traffic changes before searching.

---

## 💼 Industry Relevance

Routing underpins last-mile delivery, logistics, ride-hailing, field-service dispatch, public transit, and electric-vehicle navigation. Efficient paths can reduce travel time, fuel or energy use, toll expense, and missed service windows. Separating the graph model from its cost functions makes it easier to adapt a routing system as constraints and data sources change.

---

## ⚙️ Tech Stack

- **HTML, CSS, and JavaScript ES modules** for the responsive browser UI and SVG network visualization.
- **A\*** for the fastest route, using an optimistic straight-line travel-time heuristic.
- **Dijkstra’s algorithm** for the other route objectives.
- **Node.js built-in HTTP server and test runner**; no third-party runtime packages.

---

## 📄 Dataset

The app generates a deterministic synthetic 5 × 5 grid of 25 intersections:

- Two-way residential connections use 300 m links with 35 or 40 km/h speeds.
- A parallel, two-way avenue crosses the center row at 70 km/h and has one toll gate per link.
- A one-way diagonal shortcut connects the northwest intersection to its southeast neighbor.
- Rush-hour mode multiplies travel time on avenue segments by 1.5; closure mode removes the shortcut from route search.

Coordinates are schematic grid positions, not geographic locations. The displayed network is for algorithm education and is not suitable for real-world navigation.

---

## 🏛️ Architecture

```text
index.html + styles.css
        │
        ├── app.js ───────────── UI controls, SVG map, trip results
        │       │
        │       └── route-engine.js ── network model, edge costs, A*/Dijkstra
        │
        └── server.js ──────── serves the local browser app

tests/route-engine.test.js ─── algorithm and network regression tests
```

The graph builder returns nodes, directed edges, and adjacency lists. Cost functions translate edge attributes into an objective-specific weight. A* is used for time routing; Dijkstra handles the other non-negative costs. The selected path is then summarized using its actual travel time, distance, toll count, and intermediate intersections. The balanced objective uses `time_minutes + 0.2 × distance_km + 2.5 × toll_gates`.

---

## 👩‍💻 Installation

### Requirements

- Node.js 18 or newer
- A modern browser

There are no npm dependencies to install. From this project folder, run:

```powershell
npm start
```

Then open [http://127.0.0.1:4173](http://127.0.0.1:4173). To use another port, set the `PORT` environment variable before starting the server.

---

## 🧩 Usage

1. Select the starting point and destination from the intersection lists.
2. Select Fastest, Shortest, Low tolls, Eco, or Balanced.
3. Optionally enable Rush-hour traffic and/or Close shortcut.
4. Select **Find best route**. The map highlights the selected path and the summary shows its estimated time, distance, tolls, and intermediate intersections.
5. Run the tests with `npm test`.

Changes to controls recalculate the route immediately. The network is small and synthetic, so the interface is an educational demo rather than a live navigation service.

---

## 🚀 Results

The initial Northwest-to-Southeast route is calculated as soon as the page loads. Results are recomputed from the current graph state, so changing the objective or live conditions can change both the route and its displayed metrics. The test suite checks the grid and one-way edge, route metric consistency, shortest-distance behavior, dynamic updates, and invalid inputs.

---

## 🎓 Learning Outcomes

- Model intersections and one-way roads with a directed graph.
- Use weighted edges and interchangeable cost functions for multiple objectives.
- Understand A* heuristics and their relationship to Dijkstra’s algorithm.
- Recalculate routes as traffic costs and edge availability change.
- Validate graph invariants and route behavior with focused automated tests.

---

## 🛠️ Possible Extensions

Import a real road graph from OpenStreetMap, add map matching and turn restrictions, use time-dependent travel costs, show diverse alternative routes, or model electric-vehicle battery and charging constraints. A production deployment would also separate routing behind an API and connect it to validated traffic and road-closure feeds.
