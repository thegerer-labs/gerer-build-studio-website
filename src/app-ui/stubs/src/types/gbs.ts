// Stub for the app's src/types/gbs.d.ts (ProjectRecord only).
export interface ProjectRecord {
  id: string;
  name: string;
  mention: string;
  path: string;
  source: "existing" | "created" | "github";
  repositoryUrl?: string;
  addedAt: number;
  missing: boolean;
}
