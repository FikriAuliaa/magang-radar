import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { MODEL } from "./extract";
import { FIELDS } from "./fields";

const FIELD_IDS = FIELDS.map((f) => f.id) as [string, ...string[]];

export const CvAnalysisSchema = z.object({
  headline: z
    .string()
    .describe("One line in Bahasa Indonesia describing the candidate, e.g. their study and focus"),
  skills: z
    .array(z.string())
    .describe("Concrete technical and tool skills evidenced in the CV, short canonical names"),
  target_roles: z
    .array(z.string())
    .describe("2-6 internship/entry-level role titles this CV fits, in English as used in job ads"),
  fields: z.array(z.enum(FIELD_IDS)).describe("Which of the given job fields fit this CV"),
  level: z.enum(["student", "fresh_graduate", "junior", "experienced"]).describe("Career stage"),
  strengths: z
    .array(z.string())
    .describe("Up to 4 strengths, Bahasa Indonesia, specific to this CV"),
  improvements: z
    .array(z.string())
    .describe("Up to 4 concrete suggestions to improve the CV, Bahasa Indonesia"),
});
export type CvAnalysis = z.infer<typeof CvAnalysisSchema>;

const SYSTEM = `You review a student's CV to tailor an internship search.

Rules:
- Base everything on the CV content only. Do not invent skills or experience.
- Never output personal data: no name, email, phone, address, or links.
- skills: tools, languages, frameworks and methods actually shown (projects, work, courses).
- fields must be chosen from: ${FIELDS.map((f) => `${f.id} (${f.label})`).join(", ")}.
- strengths and improvements: short, specific, actionable, in Bahasa Indonesia.`;

export async function analyzeCvPdf(pdfBase64: string): Promise<CvAnalysis> {
  const client = new Anthropic({ maxRetries: 3 });
  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: pdfBase64 },
          },
          { type: "text", text: "Analyze this CV." },
        ],
      },
    ],
    output_config: { format: zodOutputFormat(CvAnalysisSchema), effort: "low" },
  });
  if (
    response.stop_reason === "refusal" ||
    response.stop_reason === "max_tokens" ||
    !response.parsed_output
  ) {
    throw new Error(`no structured output (stop_reason=${response.stop_reason})`);
  }
  return response.parsed_output;
}
