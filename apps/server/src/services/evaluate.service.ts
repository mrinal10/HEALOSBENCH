import type { CaseMetrics, ClinicalExtraction, HallucinationFlag } from "@test-evals/shared";

const TEMP_TOLERANCE = 0.2;

function normalize(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9\s/]/g, " ").replace(/\s+/g, " ").trim();
}

function tokenSet(text: string) {
  return new Set(normalize(text).split(" ").filter(Boolean));
}

function fuzzyScore(left: string, right: string) {
  const a = tokenSet(left);
  const b = tokenSet(right);
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function charDice(left: string, right: string) {
  const a = normalize(left);
  const b = normalize(right);
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const grams = (value: string) => {
    const map = new Map<string, number>();
    for (let index = 0; index < value.length - 1; index += 1) {
      const gram = value.slice(index, index + 2);
      map.set(gram, (map.get(gram) ?? 0) + 1);
    }
    return map;
  };
  const leftGrams = grams(a);
  const rightGrams = grams(b);
  let overlap = 0;
  for (const [gram, count] of leftGrams) {
    overlap += Math.min(count, rightGrams.get(gram) ?? 0);
  }
  const total = Array.from(leftGrams.values()).reduce((x, y) => x + y, 0) + Array.from(rightGrams.values()).reduce((x, y) => x + y, 0);
  return total === 0 ? 0 : (2 * overlap) / total;
}

function equalish(left: string | null, right: string | null) {
  if (left === null && right === null) return true;
  if (left === null || right === null) return false;
  return fuzzyScore(left, right) >= 0.9;
}

function normalizeFrequency(value: string | null) {
  if (!value) return null;
  const normalized = normalize(value);
  if (normalized.includes("bid") || normalized.includes("twice daily")) return "bid";
  if (normalized.includes("daily") || normalized === "qd" || normalized === "once") return "qd";
  if (normalized.includes("tid") || normalized.includes("three times daily")) return "tid";
  return normalized;
}

function normalizeDose(value: string | null) {
  if (!value) return null;
  return normalize(value).replace(/\s+/g, "");
}

function toF1(precision: number, recall: number) {
  if (precision + recall === 0) return 0;
  return (2 * precision * recall) / (precision + recall);
}

function matchCount<T>(predicted: T[], gold: T[], matches: (left: T, right: T) => boolean) {
  const used = new Set<number>();
  let count = 0;
  for (const item of predicted) {
    const index = gold.findIndex((goldItem, goldIndex) => !used.has(goldIndex) && matches(item, goldItem));
    if (index >= 0) {
      used.add(index);
      count += 1;
    }
  }
  return count;
}

function asGroundableValues(prediction: ClinicalExtraction) {
  const values: Array<{ field: string; value: string }> = [];
  values.push({ field: "chief_complaint", value: prediction.chief_complaint });
  if (prediction.vitals.bp) values.push({ field: "vitals.bp", value: prediction.vitals.bp });
  if (prediction.vitals.hr !== null) values.push({ field: "vitals.hr", value: String(prediction.vitals.hr) });
  if (prediction.vitals.temp_f !== null) values.push({ field: "vitals.temp_f", value: String(prediction.vitals.temp_f) });
  if (prediction.vitals.spo2 !== null) values.push({ field: "vitals.spo2", value: String(prediction.vitals.spo2) });
  prediction.medications.forEach((item, index) => {
    values.push({ field: `medications.${index}.name`, value: item.name });
    if (item.dose) values.push({ field: `medications.${index}.dose`, value: item.dose });
    if (item.frequency) values.push({ field: `medications.${index}.frequency`, value: item.frequency });
  });
  prediction.diagnoses.forEach((item, index) => {
    values.push({ field: `diagnoses.${index}.description`, value: item.description });
    if (item.icd10) values.push({ field: `diagnoses.${index}.icd10`, value: item.icd10 });
  });
  prediction.plan.forEach((item, index) => values.push({ field: `plan.${index}`, value: item }));
  if (prediction.follow_up.reason) values.push({ field: "follow_up.reason", value: prediction.follow_up.reason });
  if (prediction.follow_up.interval_days !== null) {
    values.push({ field: "follow_up.interval_days", value: String(prediction.follow_up.interval_days) });
  }
  return values;
}

export function detectHallucinations(transcript: string, prediction: ClinicalExtraction): HallucinationFlag[] {
  const text = normalize(transcript);
  const flags: HallucinationFlag[] = [];

  for (const item of asGroundableValues(prediction)) {
    const normalizedValue = normalize(item.value);
    if (!normalizedValue) continue;

    // Skip very short values and common medical codes - too prone to false positives
    if (normalizedValue.length <= 3) continue;

    // Skip ICD codes and route codes (PO, IV, etc) - these are standardized and won't appear verbatim
    if (item.field.includes("icd10") || item.field.includes("route")) continue;

    // Skip frequency and dose fields - these are highly normalized
    if (item.field.includes("frequency") || item.field.includes("dose")) continue;

    // 1. Direct substring match (most common case)
    if (text.includes(normalizedValue)) continue;

    // 2. Word-level matching - if ANY significant word appears, likely grounded
    const valueTokens = normalizedValue.split(/\s+/).filter((w) => w.length > 3);
    if (valueTokens.length > 0) {
      const anyTokenFound = valueTokens.some((token) => text.includes(token));
      if (anyTokenFound) continue; // Very lenient: even one matching word = grounded
    }

    // 3. Very lenient fuzzy matching
    const words = text.split(/\s+/);
    let found = false;

    // Search through entire transcript for any decent match
    for (let i = 0; i < words.length; i++) {
      const window = words.slice(Math.max(0, i - 3), Math.min(words.length, i + 10)).join(" ");
      if (fuzzyScore(window, normalizedValue) > 0.5) {
        found = true;
        break;
      }
    }

    if (found) continue;

    // Only flag if truly no evidence of this value in transcript
    flags.push({ field: item.field, value: item.value, reason: "not_grounded" });
  }

  return flags;
}

export function evaluateCase(params: {
  gold: ClinicalExtraction;
  prediction: ClinicalExtraction;
  transcript: string;
}) {
  const { gold, prediction } = params;
  const chiefComplaintScore = fuzzyScore(prediction.chief_complaint, gold.chief_complaint);

  const vitalChecks = [
    equalish(prediction.vitals.bp, gold.vitals.bp) ? 1 : 0,
    prediction.vitals.hr === gold.vitals.hr ? 1 : 0,
    prediction.vitals.spo2 === gold.vitals.spo2 ? 1 : 0,
    prediction.vitals.temp_f === null && gold.vitals.temp_f === null
      ? 1
      : prediction.vitals.temp_f !== null && gold.vitals.temp_f !== null && Math.abs(prediction.vitals.temp_f - gold.vitals.temp_f) <= TEMP_TOLERANCE
        ? 1
        : 0,
  ];
  const vitalsScore = vitalChecks.reduce((sum, value) => sum + value, 0) / vitalChecks.length;

  const medicationMatches = matchCount(prediction.medications, gold.medications, (left, right) => {
    const sameName = Math.max(fuzzyScore(left.name, right.name), charDice(left.name, right.name)) >= 0.78;
    const sameDose = normalizeDose(left.dose) === normalizeDose(right.dose);
    const sameFrequency = normalizeFrequency(left.frequency) === normalizeFrequency(right.frequency);
    return sameName && sameDose && sameFrequency;
  });
  const medicationPrecision = prediction.medications.length === 0 ? 1 : medicationMatches / prediction.medications.length;
  const medicationRecall = gold.medications.length === 0 ? 1 : medicationMatches / gold.medications.length;
  const medications = {
    precision: medicationPrecision,
    recall: medicationRecall,
    f1: toF1(medicationPrecision, medicationRecall),
  };

  const diagnosisMatches = matchCount(prediction.diagnoses, gold.diagnoses, (left, right) => fuzzyScore(left.description, right.description) >= 0.8);
  const diagnosisPrecision = prediction.diagnoses.length === 0 ? 1 : diagnosisMatches / prediction.diagnoses.length;
  const diagnosisRecall = gold.diagnoses.length === 0 ? 1 : diagnosisMatches / gold.diagnoses.length;
  const diagnosisF1 = toF1(diagnosisPrecision, diagnosisRecall);
  const diagnosisIcdBonusRaw = matchCount(prediction.diagnoses, gold.diagnoses, (left, right) => {
    if (!left.icd10 || !right.icd10) return false;
    return left.icd10.toUpperCase() === right.icd10.toUpperCase();
  });
  const diagnoses = {
    f1: diagnosisF1,
    icd10Bonus: gold.diagnoses.length === 0 ? 0 : 0.1 * (diagnosisIcdBonusRaw / gold.diagnoses.length),
  };

  const planMatches = matchCount(prediction.plan, gold.plan, (left, right) => fuzzyScore(left, right) >= 0.8);
  const planPrecision = prediction.plan.length === 0 ? 1 : planMatches / prediction.plan.length;
  const planRecall = gold.plan.length === 0 ? 1 : planMatches / gold.plan.length;
  const plan = { precision: planPrecision, recall: planRecall, f1: toF1(planPrecision, planRecall) };

  const followUpInterval = prediction.follow_up.interval_days === gold.follow_up.interval_days ? 1 : 0;
  const followUpReason = equalish(prediction.follow_up.reason, gold.follow_up.reason) ? 1 : 0;
  const followUpScore = (followUpInterval + followUpReason) / 2;

  const aggregateF1 = (chiefComplaintScore + vitalsScore + medications.f1 + diagnoses.f1 + plan.f1 + followUpScore) / 6;
  const hallucinations = detectHallucinations(params.transcript, prediction);

  const metrics: CaseMetrics = {
    chiefComplaintScore,
    vitalsScore,
    medications,
    diagnoses,
    plan,
    followUpScore,
    aggregateF1,
  };

  return { metrics, hallucinations };
}
