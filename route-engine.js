export const GRID_SIZE = 5;
export const GRID_SPACING_METERS = 300;

const nodeId = (row, column) => `N${row}_${column}`;

export function createNetwork({ traffic = false, closeShortcut = false } = {}) {
  const nodes = [];
  const edges = [];
  const adjacency = new Map();

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let column = 0; column < GRID_SIZE; column += 1) {
      const id = nodeId(row, column);
      nodes.push({ id, row, column });
      adjacency.set(id, []);
    }
  }

  const addEdge = ({ from, to, distance, speed, tolls = 0, roadClass = "residential", id }) => {
    const edge = {
      id,
      from,
      to,
      distance,
      speed,
      tolls,
      roadClass,
      trafficFactor: traffic && roadClass === "primary" ? 1.5 : 1,
      closed: closeShortcut && roadClass === "shortcut",
    };
    edges.push(edge);
    adjacency.get(from).push(edge);
  };

  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let column = 0; column < GRID_SIZE; column += 1) {
      const current = nodeId(row, column);
      if (column < GRID_SIZE - 1) {
        const east = nodeId(row, column + 1);
        addEdge({ id: `${current}-${east}-local`, from: current, to: east, distance: 300, speed: 40 });
        addEdge({ id: `${east}-${current}-local`, from: east, to: current, distance: 300, speed: 40 });
      }
      if (row < GRID_SIZE - 1) {
        const south = nodeId(row + 1, column);
        addEdge({ id: `${current}-${south}-local`, from: current, to: south, distance: 300, speed: 35 });
        addEdge({ id: `${south}-${current}-local`, from: south, to: current, distance: 300, speed: 35 });
      }
    }
  }

  for (let column = 0; column < GRID_SIZE - 1; column += 1) {
    const from = nodeId(2, column);
    const to = nodeId(2, column + 1);
    addEdge({ id: `${from}-${to}-avenue`, from, to, distance: 300, speed: 70, tolls: 1, roadClass: "primary" });
    addEdge({ id: `${to}-${from}-avenue`, from: to, to: from, distance: 300, speed: 70, tolls: 1, roadClass: "primary" });
  }

  addEdge({
    id: `${nodeId(0, 0)}-${nodeId(1, 1)}-shortcut`,
    from: nodeId(0, 0),
    to: nodeId(1, 1),
    distance: Math.round(GRID_SPACING_METERS * Math.SQRT2),
    speed: 50,
    roadClass: "shortcut",
  });

  return { nodes, edges, adjacency };
}

export function edgeTimeSeconds(edge) {
  return (edge.distance / (edge.speed * 1000 / 3600)) * edge.trafficFactor;
}

function routeCost(edge, objective) {
  const time = edgeTimeSeconds(edge);
  switch (objective) {
    case "distance":
      return edge.distance;
    case "tolls":
      return edge.tolls + time / 1_000_000;
    case "eco":
      return time * (edge.roadClass === "primary" ? 0.9 : 1);
    case "balanced":
      return time / 60 + (edge.distance / 1000) * 0.2 + edge.tolls * 2.5;
    case "time":
    default:
      return time;
  }
}

function heuristic(node, target, objective) {
  if (objective !== "time") return 0;
  const rowDistance = (target.row - node.row) * GRID_SPACING_METERS;
  const columnDistance = (target.column - node.column) * GRID_SPACING_METERS;
  const straightLineDistance = Math.hypot(rowDistance, columnDistance);
  return straightLineDistance / (70 * 1000 / 3600);
}

class MinHeap {
  #items = [];

  get size() {
    return this.#items.length;
  }

  push(item) {
    this.#items.push(item);
    let index = this.#items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.#items[parent].priority <= item.priority) break;
      this.#items[index] = this.#items[parent];
      index = parent;
    }
    this.#items[index] = item;
  }

  pop() {
    if (this.#items.length === 0) return undefined;
    const minimum = this.#items[0];
    const last = this.#items.pop();
    if (this.#items.length > 0) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1;
        const right = left + 1;
        if (left >= this.#items.length) break;
        const child = right < this.#items.length && this.#items[right].priority < this.#items[left].priority
          ? right
          : left;
        if (this.#items[child].priority >= last.priority) break;
        this.#items[index] = this.#items[child];
        index = child;
      }
      this.#items[index] = last;
    }
    return minimum;
  }
}

export function findRoute(graph, sourceId, destinationId, objective = "time") {
  const source = graph.nodes.find((node) => node.id === sourceId);
  const destination = graph.nodes.find((node) => node.id === destinationId);
  if (!source || !destination) {
    throw new Error("Choose a valid starting point and destination.");
  }
  if (!["time", "distance", "tolls", "eco", "balanced"].includes(objective)) {
    throw new Error(`Unknown route objective: ${objective}`);
  }
  if (sourceId === destinationId) {
    return { nodes: [sourceId], edges: [], timeSeconds: 0, distanceMeters: 0, tolls: 0 };
  }

  const scores = new Map([[sourceId, 0]]);
  const previous = new Map();
  const queue = new MinHeap();
  queue.push({ id: sourceId, priority: heuristic(source, destination, objective) });

  while (queue.size > 0) {
    const current = queue.pop();
    const currentScore = scores.get(current.id);
    if (currentScore === undefined) continue;

    if (current.id === destinationId) {
      const pathNodes = [destinationId];
      const pathEdges = [];
      let cursor = destinationId;
      while (cursor !== sourceId) {
        const step = previous.get(cursor);
        if (!step) throw new Error("Could not reconstruct the selected route.");
        pathEdges.unshift(step.edge);
        cursor = step.from;
        pathNodes.unshift(cursor);
      }
      return {
        nodes: pathNodes,
        edges: pathEdges,
        timeSeconds: pathEdges.reduce((total, edge) => total + edgeTimeSeconds(edge), 0),
        distanceMeters: pathEdges.reduce((total, edge) => total + edge.distance, 0),
        tolls: pathEdges.reduce((total, edge) => total + edge.tolls, 0),
      };
    }

    const currentNode = graph.nodes.find((node) => node.id === current.id);
    for (const edge of graph.adjacency.get(current.id) ?? []) {
      if (edge.closed) continue;
      const nextScore = currentScore + routeCost(edge, objective);
      if (nextScore >= (scores.get(edge.to) ?? Number.POSITIVE_INFINITY)) continue;
      scores.set(edge.to, nextScore);
      previous.set(edge.to, { from: current.id, edge });
      const target = graph.nodes.find((node) => node.id === edge.to);
      queue.push({
        id: edge.to,
        priority: nextScore + heuristic(target, destination, objective),
      });
    }
    if (!currentNode) throw new Error(`Network is missing intersection ${current.id}.`);
  }

  throw new Error(`No route is available from ${sourceId} to ${destinationId}.`);
}
