import { beforeEach, describe, expect, test, vi } from "vitest";

import { BookmarkTypes } from "@karakeep/shared/types/bookmarks";

import type { CustomTestContext } from "../testUtils";
import { defaultBeforeEach } from "../testUtils";

const mocks = vi.hoisted(() => ({ getVectorStoreClient: vi.fn() }));
vi.mock("@karakeep/shared/vectorStore", () => ({
  getVectorStoreClient: mocks.getVectorStoreClient,
}));

beforeEach<CustomTestContext>(defaultBeforeEach(true));

describe("similar bookmarks", () => {
  test<CustomTestContext>("lists neighbours without the bookmark itself", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    const { id } = await api.bookmarks.createBookmark({
      type: BookmarkTypes.LINK,
      url: "https://a.example/",
    });
    const findSimilar = vi.fn(async () => ({
      hits: [
        { id, score: 1 },
        { id: "other", score: 0.9 },
      ],
      processingTimeMs: 1,
    }));
    mocks.getVectorStoreClient.mockResolvedValue({ findSimilar });

    expect(await api.similar.get({ bookmarkId: id })).toEqual([
      { bookmarkId: "other", score: 0.9 },
    ]);
    expect(findSimilar).toHaveBeenCalledWith(
      expect.objectContaining({ id, limit: 6 }),
    );
  });

  test<CustomTestContext>("is empty without a vector store", async ({
    apiCallers,
  }) => {
    const api = apiCallers[0];
    const { id } = await api.bookmarks.createBookmark({
      type: BookmarkTypes.LINK,
      url: "https://a.example/",
    });
    mocks.getVectorStoreClient.mockResolvedValue(null);
    expect(await api.similar.get({ bookmarkId: id })).toEqual([]);
  });

  test<CustomTestContext>("refuses another user's bookmark", async ({
    apiCallers,
  }) => {
    const { id } = await apiCallers[0].bookmarks.createBookmark({
      type: BookmarkTypes.LINK,
      url: "https://a.example/",
    });
    const findSimilar = vi.fn();
    mocks.getVectorStoreClient.mockResolvedValue({ findSimilar });
    await expect(apiCallers[1].similar.get({ bookmarkId: id })).rejects.toThrow(
      /not found/i,
    );
    expect(findSimilar).not.toHaveBeenCalled();
  });
});
