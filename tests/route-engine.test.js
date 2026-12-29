import test from "node:test";
import assert from "node:assert/strict";
import { createNetwork, edgeTimeSeconds, findRoute, GRID_SIZE } from "../route-engine.js";

test("builds a reproducible directed 5 by 5 city graph", () => {
  const graph = createNetwork();
  assert.equal(graph.nodes.length, GRID_SIZE * GRID_SIZE);
  assert.equal(graph.edges.length, 89);
  assert.equal(graph.adjacency.get("N0_0").some((edge) => edge.to === "N1_1"), true);
  assert.equal(graph.adjacency.get("N1_1").some((edge) => edge.to === "N0_0" && edge.roadClass === "shortcut"), false);
});

test("fastest route uses A*'s cost model and returns route metrics", () => {
  const graph = createNetwork();
  const route = findRoute(graph, "N0_0", "N4_4", "time");
  assert.equal(route.nodes[0], "N0_0");
  assert.equal(route.nodes.at(-1), "N4_4");
  assert.equal(route.edges.length, route.nodes.length - 1);
  assert.equal(route.timeSeconds, route.edges.reduce((total, edge) => total + edgeTimeSeconds(edge), 0));
  assert.ok(route.timeSeconds > 0);
});

test("distance objective chooses a path no longer than the fastest path", () => {
  const graph = createNetwork();
  const fastest = findRoute(graph, "N0_0", "N4_4", "time");
  const shortest = findRoute(graph, "N0_0", "N4_4", "distance");
  assert.ok(shortest.distanceMeters <= fastest.distanceMeters);
  assert.ok(fastest.timeSeconds <= shortest.timeSeconds);
});

test("lowest-toll route avoids tolls when a toll-free path exists", () => {
  const graph = createNetwork();
  const route = findRoute(graph, "N0_0", "N4_4", "tolls");
  assert.equal(route.tolls, 0);
});

test("traffic and a closed shortcut change the network used by route search", () => {
  const normal = createNetwork();
  const adjusted = createNetwork({ traffic: true, closeShortcut: true });
  const normalRoute = findRoute(normal, "N0_0", "N4_4", "time");
  const adjustedRoute = findRoute(adjusted, "N0_0", "N4_4", "time");
  assert.ok(adjusted.edges.filter((edge) => edge.roadClass === "primary").every((edge) => edge.trafficFactor === 1.5));
  assert.ok(adjusted.edges.filter((edge) => edge.roadClass === "shortcut").every((edge) => edge.closed));
  assert.ok(!adjustedRoute.edges.some((edge) => edge.roadClass === "shortcut"));
  assert.notDeepEqual(adjustedRoute.nodes, normalRoute.nodes);
});

test("same-point routes are zero-cost and invalid inputs report an error", () => {
  const graph = createNetwork();
  assert.deepEqual(findRoute(graph, "N2_2", "N2_2").nodes, ["N2_2"]);
  assert.throws(() => findRoute(graph, "missing", "N2_2"), /valid starting point/);
  assert.throws(() => findRoute(graph, "N0_0", "N2_2", "unknown"), /Unknown route objective/);
});
