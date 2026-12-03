import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { decideCheck, decideLink } from "./authCheck.ts";

Deno.test("decideCheck: rate limited wins", () => {
  assertEquals(decideCheck({ rateLimited: true, bhStatus: "error", emailConfirmed: false }), "rate_limited");
});
Deno.test("decideCheck: BH error is unavailable", () => {
  assertEquals(decideCheck({ rateLimited: false, bhStatus: "error" }), "unavailable");
});
Deno.test("decideCheck: not found", () => {
  assertEquals(decideCheck({ rateLimited: false, bhStatus: "not_found", emailConfirmed: true }), "not_found");
});
Deno.test("decideCheck: unconfirmed email is skipped", () => {
  assertEquals(decideCheck({ rateLimited: false, bhStatus: "ok", emailConfirmed: false }), "skip_unconfirmed");
});
Deno.test("decideCheck: confirmed proceeds", () => {
  assertEquals(decideCheck({ rateLimited: false, bhStatus: "ok", emailConfirmed: true }), "proceed");
});
Deno.test("decideCheck: unknown confirmation still proceeds", () => {
  assertEquals(decideCheck({ rateLimited: false, bhStatus: "ok", emailConfirmed: undefined }), "proceed");
});
Deno.test("decideLink: different ids keep", () => {
  assertEquals(decideLink("a", "b"), "keep");
});
Deno.test("decideLink: existing id with no incoming is same", () => {
  assertEquals(decideLink("a", null), "same");
});
Deno.test("decideLink: equal ids same", () => {
  assertEquals(decideLink("a", "a"), "same");
});
Deno.test("decideLink: empty existing fills", () => {
  assertEquals(decideLink(null, "b"), "fill");
});
Deno.test("decideLink: both empty none", () => {
  assertEquals(decideLink("", undefined), "none");
});
