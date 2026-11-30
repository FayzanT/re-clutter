import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { patchProjectDiagrams } from "./diagramCache";
import { projectKeys } from "./keys";
import type { Project } from "./types";

const project = (id: string, names: string[]) => ({ id, organizationId: "o", name: id, diagrams: names.map((n) => ({ id: n, name: n })) }) as unknown as Project;

describe("patchProjectDiagrams", () => {
  it("changes the project on its own page and in the project list, and no other project", () => {
    const qc = new QueryClient();
    qc.setQueryData(projectKeys.detail("o", "p1"), project("p1", ["a"]));
    qc.setQueryData(projectKeys.detail("o", "p2"), project("p2", ["z"]));
    qc.setQueryData(projectKeys.list("o"), [project("p1", ["a"]), project("p2", ["z"])]);
    patchProjectDiagrams(qc, "p1", (prev) => [...prev, { id: "b", name: "b" }]);
    const names = (p?: Project) => p?.diagrams?.map((d) => d.name);
    expect(names(qc.getQueryData<Project>(projectKeys.detail("o", "p1")))).toEqual(["a", "b"]);
    expect(names(qc.getQueryData<Project>(projectKeys.detail("o", "p2")))).toEqual(["z"]);
    expect(qc.getQueryData<Project[]>(projectKeys.list("o"))?.map(names)).toEqual([["a", "b"], ["z"]]);
  });

  it("adds nothing to a cache that holds nothing", () => {
    const qc = new QueryClient();
    patchProjectDiagrams(qc, "p1", (prev) => [...prev, { id: "b", name: "b" }]);
    expect(qc.getQueryData(projectKeys.detail("o", "p1"))).toBeUndefined();
    expect(qc.getQueryData(projectKeys.list("o"))).toBeUndefined();
  });
});
