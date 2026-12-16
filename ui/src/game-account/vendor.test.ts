/// <reference types="node" />
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The vendored SDK signs every Game Account write, and its package version (0.0.0) says nothing
// about its contents. Only the digest identifies the build death-mountain-client ships; a
// replacement must update it here and in vendor/oz-session-account/README.md together.
const SDK_SHA256 = "909dc179d7f5e7b14b7ba3a10a43536209f99e1ea3a004a0f96774bdaf834d20";

describe("vendored oz-session-account", () => {
  it("is the exact archive death-mountain-client ships", () => {
    const archive = readFileSync(new URL("../../vendor/oz-session-account/oz-session-account.tgz", import.meta.url));
    expect(createHash("sha256").update(archive).digest("hex")).toBe(SDK_SHA256);
  });

  it("matches the digest documented beside it", () => {
    const readme = readFileSync(new URL("../../vendor/oz-session-account/README.md", import.meta.url), "utf8");
    expect(readme).toContain(SDK_SHA256);
  });
});
