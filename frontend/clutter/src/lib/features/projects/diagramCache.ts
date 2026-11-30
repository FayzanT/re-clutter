// Relative imports: Vitest runs this file without the "@/" alias.
import type { QueryClient } from "@tanstack/react-query";
import { projectKeys } from "./keys";
import type { DiagramSummary, Project } from "./types";

// patchProjectDiagrams changes one project's diagram list (ids and names)
// wherever it is cached: the project's own page and every list of projects.
// Each page shows its cached copy for a minute, so a change that misses one
// stays unseen there until a reload.
export function patchProjectDiagrams(qc: QueryClient, projectId: string, patch: (diagrams: DiagramSummary[]) => DiagramSummary[]) {
  const apply = (p: Project): Project => (p.id === projectId ? { ...p, diagrams: patch(p.diagrams ?? []) } : p);
  qc.setQueriesData<Project>({ queryKey: projectKeys.details() }, (p) => p && apply(p));
  qc.setQueriesData<Project[]>({ queryKey: projectKeys.lists() }, (list) => list?.map(apply));
}
