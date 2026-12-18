import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GitHubContentsAdapter } from "../../../../src/lib/github-data/github-contents";
import { useWorkspaceCollections } from "./use-workspace-collections";
import { WorkspaceModuleLoader, type WorkspaceCollectionLoaders } from "./workspace-module-loading";

function setup() {
  const fetcher = vi.fn<typeof fetch>();
  const adapter = new GitHubContentsAdapter({ owner: "example", repository: "example", token: "synthetic" }, fetcher);
  const setErrorMessage = vi.fn<(value: string) => void>();
  let collections!: ReturnType<typeof useWorkspaceCollections>;
  function Probe() {
    collections = useWorkspaceCollections({ adapterRef: { current: adapter }, setErrorMessage, setDashboardClean: vi.fn() });
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  const coordinator = new WorkspaceModuleLoader<GitHubContentsAdapter>();
  const loaders = { journal: collections.loadJournalEntries } as WorkspaceCollectionLoaders<GitHubContentsAdapter>;
  return {
    fetcher, setErrorMessage,
    open: () => coordinator.load(adapter, "journal", loaders),
    leave: () => coordinator.load(adapter, "data", loaders),
    refresh: () => collections.loadJournalEntries(adapter),
  };
}

function interrupted(error: Error = new TypeError("private response")) {
  return new Response(new ReadableStream({ start(controller) { controller.error(error); } }));
}

afterEach(() => { vi.useRealTimers(); });

describe("journal read recovery", () => {
  it("retries an interrupted directory once and lets a later visit recover without refreshing the page", async () => {
    vi.useFakeTimers();
    const { fetcher, setErrorMessage, open, leave } = setup();
    fetcher.mockResolvedValueOnce(interrupted()).mockResolvedValueOnce(interrupted(new DOMException("timeout", "AbortError")))
      .mockResolvedValueOnce(Response.json([]));
    const first = open();
    await vi.advanceTimersByTimeAsync(1000);
    await first;
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(setErrorMessage).toHaveBeenLastCalledWith(expect.stringContaining("日记目录读取中断"));
    await leave();
    await open();
    expect(setErrorMessage).toHaveBeenLastCalledWith("");
    await leave();
    await open();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("retries only the body request after a verified catalog and identifies a persistent interruption", async () => {
    vi.useFakeTimers();
    const { fetcher, setErrorMessage, open } = setup();
    fetcher.mockResolvedValueOnce(Response.json([{ name: "journal-entries", path: "data/journal-entries", type: "dir", sha: "a".repeat(40), size: 0 }]))
      .mockResolvedValueOnce(Response.json({ truncated: false, tree: [{ path: "demo.json", type: "blob", sha: "b".repeat(40), size: 2 }] }))
      .mockResolvedValueOnce(interrupted(new DOMException("timeout", "TimeoutError"))).mockResolvedValueOnce(interrupted());
    const pending = open();
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    expect(fetcher.mock.calls.map(([url]) => new URL(String(url)).pathname.split("/").at(-1))).toEqual(["data", "a".repeat(40), "graphql", "graphql"]);
    expect(setErrorMessage).toHaveBeenLastCalledWith(expect.stringContaining("日记正文读取中断"));
  });

  it("recovers from a transient failure without a visible error or a page reload", async () => {
    vi.useFakeTimers();
    const { fetcher, setErrorMessage, open } = setup();
    fetcher.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(Response.json([]));
    const pending = open();
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    await open();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(setErrorMessage.mock.calls).toEqual([[""]]);
  });

  it("cancels a pending retry when the user refreshes", async () => {
    vi.useFakeTimers();
    const { fetcher, setErrorMessage, open, refresh } = setup();
    fetcher.mockResolvedValueOnce(interrupted()).mockResolvedValueOnce(Response.json([]));
    const pending = open();
    await vi.advanceTimersByTimeAsync(100);
    await refresh();
    await vi.advanceTimersByTimeAsync(1000);
    await pending;
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(setErrorMessage.mock.calls).toEqual([[""], [""]]);
  });

  it.each([[401, "令牌无效"], [403, "权限不足"], [429, "次数已达上限"], [200, "格式无效"]] as const)(
    "does not automatically retry HTTP %i or malformed JSON", async (status, message) => {
      const { fetcher, setErrorMessage, open } = setup();
      fetcher.mockResolvedValueOnce(new Response("invalid", { status }));
      await open();
      expect(fetcher).toHaveBeenCalledOnce();
      expect(setErrorMessage).toHaveBeenLastCalledWith(expect.stringContaining(message));
    });
});
