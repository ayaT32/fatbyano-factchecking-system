import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertMayAct } from "@/lib/factcheck/access";

describe("managers read everyone's checks, but act only on their own or published ones (#65)", () => {
  it("protects a colleague's private draft", () => {
    expect(() => assertMayAct({ user_id: "me", is_published: false }, "me")).not.toThrow();
    expect(() => assertMayAct({ user_id: "other", is_published: true }, "me")).not.toThrow();
    expect(() => assertMayAct({ user_id: "other", is_published: false }, "me")).toThrow(/draft/);
    expect(() => assertMayAct({ user_id: "other", is_published: null }, "me")).toThrow(/draft/);
  });

  it("gives read access only, in SQL", () => {
    const sql = readFileSync(
      "supabase/migrations/20261229120000_managers_read_all_checks.sql",
      "utf8",
    ).replace(/--.*/g, "");
    expect(sql.match(/create policy/g)).toHaveLength(3);
    expect(sql.match(/for select to authenticated/g)).toHaveLength(3);
    expect(sql.match(/has_role\(auth\.uid\(\), 'manager'\)/g)).toHaveLength(3);
    expect(sql).not.toMatch(/for (all|insert|update|delete)|delete from|drop table|alter/i);
  });
});
