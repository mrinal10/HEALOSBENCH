import { createHash } from "node:crypto";

import type { PromptStrategy } from "@test-evals/shared";

export function buildPrompt(strategy: PromptStrategy, transcript: string, feedback?: string[]) {
  const systemByStrategy: Record<PromptStrategy, string> = {
    zero_shot:
      "Extract the structured clinical record exactly matching the required schema. Return only tool output.",
    few_shot: [
      "Extract the structured clinical record exactly matching the required schema.",
      "",
      "Example 1:",
      'Transcript: Patient presents with persistent cough for 3 days. BP 130/85, HR 72, temp 98.6F, O2 sat 97%. Started on amoxicillin 500mg BID PO. Diagnosed with acute bronchitis J20.9. Advised rest, hydration, OTC cough suppressant. Return in 5 days if no improvement.',
      'Extraction: {"chief_complaint":"persistent cough","vitals":{"bp":"130/85","hr":72,"temp_f":98.6,"spo2":97},"medications":[{"name":"amoxicillin","dose":"500mg","frequency":"twice daily","route":"PO"}],"diagnoses":[{"description":"acute bronchitis","icd10":"J20.9"}],"plan":["rest","hydration","OTC cough suppressant"],"follow_up":{"interval_days":5,"reason":"no improvement"}}',
      "",
      "Example 2:",
      'Transcript: Headache and fatigue. No vitals recorded. Taking ibuprofen 200mg as needed. Likely tension headache. Recommend stress management and adequate sleep.',
      'Extraction: {"chief_complaint":"headache and fatigue","vitals":{"bp":null,"hr":null,"temp_f":null,"spo2":null},"medications":[{"name":"ibuprofen","dose":"200mg","frequency":"as needed","route":"PO"}],"diagnoses":[{"description":"tension headache"}],"plan":["stress management","adequate sleep"],"follow_up":{"interval_days":null,"reason":null}}',
      "",
      "Example 3:",
      'Transcript: Sore throat 2 days, fever measured at home 101F. In clinic: BP 118/76, pulse 88, temp 100.8F, SpO2 99%. Rapid strep positive. Prescribed azithromycin 250mg QD for 5 days by mouth. Diagnosis: streptococcal pharyngitis J02.0. Advised throat lozenges, warm fluids. Follow up in 1 week if symptoms persist.',
      'Extraction: {"chief_complaint":"sore throat and fever","vitals":{"bp":"118/76","hr":88,"temp_f":100.8,"spo2":99},"medications":[{"name":"azithromycin","dose":"250mg","frequency":"daily","route":"PO"}],"diagnoses":[{"description":"streptococcal pharyngitis","icd10":"J02.0"}],"plan":["throat lozenges","warm fluids"],"follow_up":{"interval_days":7,"reason":"symptoms persist"}}',
      "",
      "Instructions:",
      "- Normalize frequency aliases: BID/bid → twice daily, QD/qd → daily, TID → three times daily, PRN → as needed",
      "- Use null when data is missing or not mentioned",
      "- Extract chief complaint as concise phrase from presenting symptoms",
    ].join("\n"),
    cot: [
      "Extract the structured clinical record exactly matching the required schema.",
      "Reason privately. Return only the final tool output.",
    ].join(" "),
  };

  const feedbackBlock =
    feedback && feedback.length > 0
      ? `Validation feedback from previous attempt:\n- ${feedback.join("\n- ")}`
      : "";

  return {
    system: systemByStrategy[strategy],
    user: `Transcript:\n${transcript}\n${feedbackBlock}`.trim(),
  };
}

export function promptHash(strategy: PromptStrategy, system: string) {
  return createHash("sha256").update(`${strategy}\n${system}`).digest("hex");
}

