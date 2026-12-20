import type { BookmarksLayoutTypes } from "@/lib/userLocalSettings/types";
import { createContext } from "react";

/** Lets a view use one card layout whatever the user picked for their grids. */
export const BookmarkLayoutOverride =
  createContext<BookmarksLayoutTypes | null>(null);
