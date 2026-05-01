import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ClinicalExtraction } from "@test-evals/shared";

const ROOT = join(process.cwd(), "..", "..");
const DATA_DIR = join(ROOT, "data");

export type DatasetCase = {
  transcriptId: string;
  transcript: string;
  gold: ClinicalExtraction;
};

export function listCaseIds() {
  const ids: string[] = [];
  for (let index = 1; index <= 50; index += 1) {
    ids.push(`case_${String(index).padStart(3, "0")}`);
  }
  return ids;
}

export function loadCase(transcriptId: string): DatasetCase {
  const transcript = readFileSync(join(DATA_DIR, "transcripts", `${transcriptId}.txt`), "utf8");
  const goldRaw = readFileSync(join(DATA_DIR, "gold", `${transcriptId}.json`), "utf8");
  return {
    transcriptId,
    transcript,
    gold: JSON.parse(goldRaw) as ClinicalExtraction,
  };
}

export function loadAllCases() {
  return listCaseIds().map(loadCase);
}

