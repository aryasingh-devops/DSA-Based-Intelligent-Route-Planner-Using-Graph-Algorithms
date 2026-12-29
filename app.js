import { createNetwork, edgeTimeSeconds, findRoute, GRID_SIZE } from "/route-engine.js";

const originSelect = document.querySelector("#origin");
const destinationSelect = document.querySelector("#destination");
const trafficToggle = document.querySelector("#traffic");
const closureToggle = document.querySelector("#closure");
const routeButton = document.querySelector("#route-button");
const errorMessage = document.querySelector("#error-message");
const routeMap = document.querySelector("#route-map");

const nodeNames = {
  "N0_0": "Northwest",
  "N0_4": "Northeast",
  "N2_2": "Central",
  "N4_0": "Southwest",
  "N4_4": "Southeast",
};
const objectives = {
  time: { label: "Fastest route", algorithm: "A*", subtitle: "Optimized with an admissible straight-line heuristic" },
  distance: { label: "Shortest route", algorithm: "Dijkstra", subtitle: "Minimum total road distance" },
  tolls: { label: "Lowest-toll route", algorithm: "Dijkstra", subtitle: "Minimum toll gates, time used to break ties" },
  eco: { label: "Eco-friendly route", algorithm: "Dijkstra", subtitle: "Favors travel time on primary roads" },
  balanced: { label: "Balanced route", algorithm: "Dijkstra", subtitle: "Time + 0.2 × km + 2.5 × toll gates" },
};

function getNodeLabel(id) {
  return nodeNames[id] ? `${nodeNames[id]} · ${id}` : `Intersection ${id.slice(1).replace("_", "–")}`;
}

function populateLocations() {
  for (const select of [originSelect, destinationSelect]) {
    for (let row = 0; row < GRID_SIZE; row += 1) {
      for (let column = 0; column < GRID_SIZE; column += 1) {
        const id = `N${row}_${column}`;
        const option = document.createElement("option");
        option.value = id;
        option.textContent = getNodeLabel(id);
        select.append(option);
      }
    }
  }
  originSelect.value = "N0_0";
  destinationSelect.value = "N4_4";
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

function nodePosition(id) {
  const [, row, column] = id.match(/^N(\d+)_(\d+)$/);
  return { x: 70 + Number(column) * 135, y: 58 + Number(row) * 94 };
}

function renderMap(graph, route) {
  routeMap.replaceChildren();
  const routeEdgeIds = new Set(route?.edges.map((edge) => edge.id) ?? []);
  const routeNodeIds = new Set(route?.nodes ?? []);
  const roadsBySegment = new Map();
  for (const edge of graph.edges) {
    const endpoints = [edge.from, edge.to].sort();
    const key = `${endpoints.join(":")}:${edge.roadClass}`;
    if (!roadsBySegment.has(key)) roadsBySegment.set(key, []);
    roadsBySegment.get(key).push(edge);
  }

  const labels = [
    { x: 285, y: 45, text: "NORTH DISTRICT" },
    { x: 280, y: 246, text: "CENTRAL AVENUE" },
    { x: 300, y: 493, text: "SOUTH DISTRICT" },
  ];
  for (const label of labels) {
    const text = svgElement("text", { x: label.x, y: label.y, class: "map-label", "text-anchor": "middle" });
    text.textContent = label.text;
    routeMap.append(text);
  }

  for (const segmentEdges of roadsBySegment.values()) {
    const edge = segmentEdges[0];
    const from = nodePosition(edge.from);
    const to = nodePosition(edge.to);
    const offset = edge.roadClass === "primary" ? -8 : 0;
    const x1 = from.x;
    const y1 = from.y + offset;
    const x2 = to.x;
    const y2 = to.y + offset;
    const routeSelected = segmentEdges.some((segmentEdge) => routeEdgeIds.has(segmentEdge.id));
    const isClosed = segmentEdges.every((segmentEdge) => segmentEdge.closed);
    const hasTraffic = segmentEdges.some((segmentEdge) => segmentEdge.trafficFactor > 1);
    const baseClass = isClosed
      ? "road-closed"
      : routeSelected
        ? "road-route"
        : edge.roadClass === "primary"
          ? "road-express"
          : edge.roadClass === "shortcut"
            ? "road-shortcut"
            : "road-line";
    const line = svgElement("line", { x1, y1, x2, y2, class: `${baseClass}${hasTraffic ? " road-traffic" : ""}` });
    const title = svgElement("title");
    const direction = segmentEdges.length > 1 ? `${edge.from} ↔ ${edge.to}` : `${edge.from} to ${edge.to}`;
    title.textContent = `${direction} · ${Math.round(edge.distance)} m · ${edge.speed} km/h${edge.tolls ? " · toll road" : ""}${isClosed ? " · closed" : ""}${hasTraffic ? " · traffic delay" : ""}`;
    line.append(title);
    routeMap.append(line);
    if (edge.roadClass === "residential" && !isClosed) {
      routeMap.append(svgElement("line", { x1, y1, x2, y2, class: "road-center" }));
    }
  }

  for (const node of graph.nodes) {
    const position = nodePosition(node.id);
    let className = "map-node";
    if (node.id === originSelect.value) className += " origin-node";
    else if (node.id === destinationSelect.value) className += " destination-node";
    else if (routeNodeIds.has(node.id)) className += " route-node";
    const circle = svgElement("circle", { cx: position.x, cy: position.y, r: 6, class: className });
    const title = svgElement("title");
    title.textContent = `${getNodeLabel(node.id)}${node.id === originSelect.value ? " · start" : ""}${node.id === destinationSelect.value ? " · destination" : ""}`;
    circle.append(title);
    routeMap.append(circle);
  }

  document.querySelector("#node-count").textContent = graph.nodes.length;
  document.querySelector("#road-count").textContent = graph.edges.length;
}

function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function computeRoute() {
  errorMessage.hidden = true;
  errorMessage.textContent = "";
  const objectiveKey = document.querySelector('input[name="objective"]:checked').value;
  const objective = objectives[objectiveKey];
  const graph = createNetwork({ traffic: trafficToggle.checked, closeShortcut: closureToggle.checked });

  try {
    const route = findRoute(graph, originSelect.value, destinationSelect.value, objectiveKey);
    renderMap(graph, route);
    document.querySelector("#route-label").textContent = objective.label;
    document.querySelector("#route-subtitle").textContent = objective.subtitle;
    document.querySelector("#metric-time").textContent = formatDuration(route.timeSeconds);
    document.querySelector("#metric-distance").textContent = formatDistance(route.distanceMeters);
    document.querySelector("#metric-tolls").textContent = `${route.tolls} ${route.tolls === 1 ? "gate" : "gates"}`;
    document.querySelector("#metric-stops").textContent = String(Math.max(0, route.nodes.length - 2));
    document.querySelector("#algorithm-label").textContent = objective.algorithm;
  } catch (error) {
    renderMap(graph, null);
    document.querySelector("#route-label").textContent = "Route unavailable";
    document.querySelector("#route-subtitle").textContent = "Try another start or destination.";
    document.querySelector("#metric-time").textContent = "—";
    document.querySelector("#metric-distance").textContent = "—";
    document.querySelector("#metric-tolls").textContent = "—";
    document.querySelector("#metric-stops").textContent = "—";
    errorMessage.textContent = error instanceof Error ? error.message : "The route could not be calculated.";
    errorMessage.hidden = false;
  }
}

populateLocations();
computeRoute();

routeButton.addEventListener("click", computeRoute);
for (const control of [originSelect, destinationSelect, trafficToggle, closureToggle]) {
  control.addEventListener("change", computeRoute);
}
for (const radio of document.querySelectorAll('input[name="objective"]')) {
  radio.addEventListener("change", computeRoute);
}
