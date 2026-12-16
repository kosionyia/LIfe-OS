import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { listCategoryGoals } from "../src/app/app/progress/data.ts";

test("category counts can use all goals beyond PostgREST's row limit", async () => {
  const goals = Array.from({ length: 1001 }, (_, index) => ({
    id: String(index).padStart(4, "0"),
    title: `Goal ${index}`,
    category_id: "category",
    category: { name: "Learning" },
    completed_at: null,
    archived_at: null,
  }));
  const supabase = createClient("https://example.test", "test-key", {
    auth: { persistSession: false },
    global: {
      fetch: async (request) => {
        const { pathname, searchParams } = new URL(request);
        assert.equal(pathname, "/rest/v1/goals");
        assert.equal(searchParams.get("owner_id"), "eq.owner");
        assert.equal(searchParams.get("order"), "id.asc");
        const after = searchParams.get("id")?.slice("gt.".length) ?? "";
        const limit = searchParams.has("limit") ? Number(searchParams.get("limit")) : 1000;
        return Response.json(goals.filter(({ id }) => id > after).slice(0, Math.min(limit, 1000)));
      },
    },
  });

  assert.deepEqual(await listCategoryGoals(supabase, "owner"), goals);
});
