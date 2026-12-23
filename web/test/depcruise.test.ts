import { createRequire } from "node:module";
import {
  cruise,
  type IConfiguration,
  type ICruiseResult,
} from "dependency-cruiser";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const config = require("../.dependency-cruiser.cjs") as IConfiguration;
const FIXTURES = new URL("./fixtures/depcruise/", import.meta.url).pathname;

async function violatedRules(sample: string): Promise<string[]> {
  const { output } = await cruise(["src"], {
    ...config.options,
    ruleSet: config,
    validate: true,
    baseDir: `${FIXTURES}${sample}`,
  });
  return (output as ICruiseResult).summary.violations.map((v) => v.rule.name);
}

describe("dependency-cruiser rules", () => {
  it.each([
    ["cycle", "no-circular"],
    ["react", "lib-is-framework-free"],
    ["ui", "lib-is-framework-free"],
    ["view", "lib-is-framework-free"],
    ["types", "api-types-only-via-api-client"],
  ])("sample %s breaks %s", async (sample, rule) => {
    expect(await violatedRules(sample)).toContain(rule);
  });

  it("accepts a lib that wraps the generated types in api.ts", async () => {
    expect(await violatedRules("clean")).toEqual([]);
  });
});
