import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
const PATHS = [
  "/",
  "/verify",
  "/verify/0",
  "/student",
  "/student/0",
  "/org",
  "/org/mint",
  "/org/bulk",
  "/org/signature",
  "/org/certificates",
  "/org/certificates/0",
  "/admin",
  "/admin/orgs",
  "/admin/orgs/0xabc",
  "/admin/certificates",
  "/admin/certificates/0",
  "/admin/settings",
];

describe("App routing", () => {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

  it.each(PATHS)("matches a page for %s instead of falling back to not found", (path) => {
    const matches = router.matchRoutes(path);
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
