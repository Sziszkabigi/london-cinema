import { expect, test } from "vitest";
import { escapeLikePattern } from "./escape-like";

test("leaves ordinary text unchanged", () => {
  expect(escapeLikePattern("Dune: Part Two")).toBe("Dune: Part Two");
});

test("escapes the LIKE wildcards and the escape character", () => {
  expect(escapeLikePattern("100%")).toBe("100\\%");
  expect(escapeLikePattern("a_b")).toBe("a\\_b");
  expect(escapeLikePattern("back\\slash")).toBe("back\\\\slash");
});
