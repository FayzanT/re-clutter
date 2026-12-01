import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Radix keeps the page's lock (menus, dialogs, selects) in module state in
// react-dismissable-layer. With two copies, a dialog opened from a menu left
// the page unclickable after it closed, until a reload.
describe("package-lock.json", () => {
  it("installs one copy of Radix's page lock", () => {
    const lock = JSON.parse(readFileSync(fileURLToPath(new URL("../../package-lock.json", import.meta.url)), "utf8")) as { packages: Record<string, unknown> };
    expect(Object.keys(lock.packages).filter((k) => k.endsWith("/@radix-ui/react-dismissable-layer"))).toEqual(["node_modules/@radix-ui/react-dismissable-layer"]);
  });
});
