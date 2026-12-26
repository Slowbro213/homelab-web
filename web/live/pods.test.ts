import assert from "node:assert/strict";
import { test } from "node:test";
import { rows, share, size, span, summary, where, workload } from "./pods.ts";
import type { Pod } from "./protocol.ts";

const pod = (name: string, more: Partial<Pod> = {}): Pod => ({ name, on: "tux", state: "on", restarts: 0, since: 100, cpu: 1, memory: 10, ...more });

test("names lose what's random in them, and nothing else", () => {
  for (const [name, want] of [
    ["http-wake-78fc5c7584-2cjx4", "http-wake"], ["alloy-logs-747pp", "alloy-logs"], ["postgres-ha-4", "postgres-ha"], ["vault-0", "vault"],
    ["gitea-public-readonly-proxy-7747477cdc-9mldf", "gitea-public-readonly-proxy"], ["programmingclub-readonly-proxy-69b64cdfb9-hbv4q", "programmingclub-readonly-proxy"],
    ["csi-attacher-68b5c56c9f-gwchh", "csi-attacher"], ["ts-argocd-tailscale-xmxjv-0", "ts-argocd-tailscale-xmxjv"], ["gitea", "gitea"], ["svclb-traefik-78a70c95-dq7p8", "svclb-traefik"], ["argocd-image-updater-controller-f46c58466-m7tms", "argocd-image-updater-controller"],
  ] as const) assert.equal(workload(name), want);
});

test("a part can share its namespace with another one", () => {
  const spots = [{ id: "alarm", space: "pgadmin", pods: ["pgadmin-wake"] }, { id: "pgadmin", space: "pgadmin", pods: [] }, { id: "falco", space: "falco", pods: [] }, { id: "chess", space: "chess", pods: [] }];
  const all = share(spots, [
    { name: "pgadmin", pods: [pod("pgadmin-wake-59f8668955-qpbm9")], asleep: ["pgadmin"] },
    { name: "falco", pods: [], asleep: [], sealed: true },
    { name: "something-new", pods: [pod("x-1")], asleep: ["y"] },
  ]);
  assert.equal(all.get("alarm")!.pods.length, 1);
  assert.deepEqual(all.get("alarm")!.asleep, []);
  assert.deepEqual(all.get("pgadmin"), { pods: [], asleep: ["pgadmin"], sealed: false });
  assert.equal(all.get("falco")!.sealed, true);
  assert.equal(all.get("chess")!.pods.length, 0);
});

test("copies are one row", () => {
  const [a, b, ...none] = rows([pod("web-78fc5c7584-2cjx4", { restarts: 2 }), pod("db-0", { memory: null }), pod("web-78fc5c7584-9qw4z", { since: 50, memory: 32 })]);
  assert.deepEqual([a!.name, a!.pods.length, a!.memory, a!.since, a!.restarts], ["web", 2, 42, 50, 2]);
  assert.deepEqual([b!.name, b!.memory], ["db", null]);
  assert.equal(none.length, 0);
});

test("sizes and times as people say them", () => {
  assert.deepEqual([size(0), size(999), size(1536), size(null)], ["0 MiB", "999 MiB", "1.5 GiB", ""]);
  assert.deepEqual([span(5), span(3 * 3600), span(72 * 3600), span(156 * 86400)], ["1 minute", "3 hours", "3 days", "5 months"]);
});

test("all of it in words", () => {
  const part = (pods: Pod[], asleep: string[] = []) => ({ name: "x", pods, asleep });
  assert.equal(summary({ parts: [part([pod("a-0"), pod("b-0", { on: "cachyos" }), pod("c-0", { state: "stopping" })], ["d"])], others: 11 }),
    "2 blocks right now. 1 of them is round, and 1 is square. 1 app is asleep until it's needed. There are 11 more pods that aren't drawn, since they belong to Falco or to projects that I don't show here.");
  assert.match(summary({ parts: [part([pod("b-0", { on: "cachyos" })])], others: 0 }), /^1 block right now\..* everything runs on cachyos right now\.$/);
  assert.match(summary({ parts: [part([pod("b-0")])], others: 0 }), /everything runs on tux/);
});

test("where a part is", () => {
  const it = { pods: [pod("a-0", { memory: 600 }), pod("a-1", { on: "cachyos", memory: 700 }), pod("a-2", { state: "stopping" })], asleep: [], sealed: false };
  assert.equal(where(it), "1 on cachyos and 1 on tux, 1.3 GiB of memory");
  assert.equal(where({ ...it, pods: [], asleep: ["a"] }), "Asleep right now");
  assert.equal(where({ ...it, pods: [] }), "Not there right now");
  assert.equal(where({ ...it, pods: [], sealed: true }), "Not drawn");
});
