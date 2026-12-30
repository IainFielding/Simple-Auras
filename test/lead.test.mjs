import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANSWER_MS, Lead, RETRY_MS } from "../scripts/data/lead.mjs";

/** Clients on one network. `lag[id]` is how far behind that client is on whatever reaches it. */
function network(...ids) {
  const lag = Object.fromEntries(ids.map(id => [id, 10]));
  const clients = {};
  const net = { clients, lag, offline: false };
  for ( const id of ids ) {
    clients[id] = new Lead(id, (message, receipt) => {
      if ( net.offline ) return;
      if ( receipt ) setTimeout(receipt, lag[id]);
      for ( const other of Object.keys(clients) ) {
        if ( other !== id ) setTimeout(() => clients[other]?.receive(message), lag[other]);
      }
    });
  }
  /** Which clients would do the work for one change that all of them hear about. */
  const workers = async () => {
    const all = Promise.all(Object.entries(clients).map(async ([id, c]) => (await c.isMine()) ? id : null));
    await vi.advanceTimersByTimeAsync(ANSWER_MS * 3);
    return (await all).filter(Boolean);
  };
  return Object.assign(net, { workers });
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("Lead", () => {
  it("lets a client on its own wait once, then never again", async () => {
    const { clients, workers } = network("a");
    expect(await workers()).toEqual(["a"]);
    let mine = null;
    clients.a.isMine().then(v => { mine = v; });
    await vi.advanceTimersByTimeAsync(0);
    expect(mine).toBe(true);
  });

  it("picks exactly one of several that start together", async () => {
    const { workers } = network("c", "a", "b");
    expect(await workers()).toEqual(["a"]);
    expect(await workers()).toEqual(["a"]);
  });

  it("keeps the lead where it is when a client with a lower id joins", async () => {
    const net = network("b", "a");
    const late = net.clients.a;
    delete net.clients.a;
    await net.workers();
    net.clients.a = late;
    expect(await net.workers()).toEqual(["b"]);
  });

  it("hands over when the leader goes away", async () => {
    const net = network("a", "b", "c");
    expect(await net.workers()).toEqual(["a"]);
    delete net.clients.a;
    expect(await net.workers()).toEqual(["b"]);
    expect(await net.workers()).toEqual(["b"]);
  });

  it("does not take over because it is far behind on its own messages", async () => {
    const net = network("a", "b");
    expect(await net.workers()).toEqual(["a"]);
    net.lag.b = ANSWER_MS * 2;
    const loading = net.clients.b.isMine();
    await vi.advanceTimersByTimeAsync(ANSWER_MS * 4);
    expect(await loading).toBe(false);
  });

  it("gives calls that overlap the same answer, and leaves the lead where it is", async () => {
    const net = network("a", "b");
    expect(await net.workers()).toEqual(["a"]);
    const both = Promise.all([net.clients.b.isMine(), net.clients.b.isMine()]);
    await vi.advanceTimersByTimeAsync(ANSWER_MS * 3);
    expect(await both).toEqual([false, false]);
    expect(await net.workers()).toEqual(["a"]);
  });

  it("asks again when the question was lost with the connection", async () => {
    const net = network("a");
    net.offline = true;
    const mine = net.clients.a.isMine();
    await vi.advanceTimersByTimeAsync(RETRY_MS - 1);
    net.offline = false;
    await vi.advanceTimersByTimeAsync(ANSWER_MS + 100);
    expect(await mine).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("settles on one leader after the old one stalls and answers too late", async () => {
    const net = network("a", "b");
    expect(await net.workers()).toEqual(["a"]);
    net.lag.a = ANSWER_MS + 500;
    const first = net.clients.b.isMine();
    await vi.advanceTimersByTimeAsync(ANSWER_MS * 3);
    expect(await first).toBe(true);
    net.lag.a = 10;
    expect(await net.workers()).toEqual(["b"]);
    expect(await net.workers()).toEqual(["b"]);
  });
});
