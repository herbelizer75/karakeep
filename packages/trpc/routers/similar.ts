import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { bookmarks } from "@karakeep/db/schema";
import { getVectorStoreClient } from "@karakeep/shared/vectorStore";

import { authedProcedure, router } from "../index";

const LIMIT = 5;

export const similarAppRouter = router({
  /** Bookmarks whose saved text is close in meaning to this one. */
  get: authedProcedure
    .input(z.object({ bookmarkId: z.string() }))
    .output(z.array(z.object({ bookmarkId: z.string(), score: z.number() })))
    .query(async ({ ctx, input }) => {
      const [own] = await ctx.db
        .select({ id: bookmarks.id })
        .from(bookmarks)
        .where(
          and(
            eq(bookmarks.id, input.bookmarkId),
            eq(bookmarks.userId, ctx.user.id),
          ),
        );
      if (!own) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Bookmark not found",
        });
      }

      const client = await getVectorStoreClient();
      if (!client) {
        return [];
      }
      try {
        // One more than shown, in case the bookmark lists itself.
        const { hits } = await client.findSimilar({
          id: input.bookmarkId,
          userId: ctx.user.id,
          limit: LIMIT + 1,
        });
        return hits
          .filter((hit) => hit.id !== input.bookmarkId)
          .slice(0, LIMIT)
          .map((hit) => ({ bookmarkId: hit.id, score: hit.score }));
      } catch {
        // Not embedded yet, or the index is unavailable: nothing to show.
        return [];
      }
    }),
});
