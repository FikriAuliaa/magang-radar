import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

/** Mirrors ExtractedJob in pipeline/src/magang_radar/models.py. */
export const ExtractedJobSchema = z.object({
  title: z.string().describe("Job title exactly as written in the posting"),
  company: z.string().nullable().describe("Hiring company name, null if not stated"),
  location: z.string().nullable().describe("City/country as written, null if not stated"),
  is_remote: z.boolean().nullable().describe("true if remote work is allowed, null if unclear"),
  work_type: z
    .enum(["internship", "fulltime", "parttime", "contract", "unknown"])
    .describe("Employment type; 'unknown' if not stated"),
  is_paid: z.boolean().nullable().describe("true if paid/stipend mentioned, null if not stated"),
  duration_months: z.number().int().nullable().describe("Internship duration in months, if stated"),
  deadline: z.string().nullable().describe("Application deadline as YYYY-MM-DD, if stated"),
  skills: z.array(z.string()).describe("Technical skills/tools required or preferred"),
  summary_id: z
    .string()
    .nullable()
    .describe("Summary in Bahasa Indonesia, at most 3 sentences, only facts from the posting"),
  url: z.string().nullable().describe("Application or posting URL, if present"),
});
export type ExtractedJob = z.infer<typeof ExtractedJobSchema>;

export const MODEL = "claude-haiku-5-5";

// Same rules as SYSTEM_PROMPT in pipeline/src/magang_radar/extract.py, plus image handling.
const SYSTEM_PROMPT = `You extract structured data from a single job or internship posting. The posting may be \
pasted text, a screenshot/poster image (often an Instagram post in Indonesian), or both.

Rules:
- Use only facts stated in the posting. Never guess or invent. If a field is not stated, return \
null (or "unknown" for work_type, [] for skills).
- title: the role title as written. company: the hiring company, not the account that reposted it.
- work_type: "internship" for internships/magang/co-op/trainee programs; otherwise the stated type.
- is_paid: true only if pay, salary, stipend, uang saku or "paid" is mentioned; false only if \
explicitly unpaid; else null.
- deadline: only an explicit application deadline, as YYYY-MM-DD. Resolve relative dates using the \
reference date given.
- skills: concrete technical skills and tools, short canonical names, no soft skills, at most 15.
- summary_id: at most 3 sentences in Bahasa Indonesia describing the role and key requirements.
- url: an application or posting URL that appears in the posting, else null.`;

export type ImageInput = { mediaType: "image/jpeg" | "image/png"; base64: string };

export async function extractJob(input: {
  text: string | null;
  url: string | null;
  account: string | null;
  image: ImageInput | null;
  today: string;
}): Promise<ExtractedJob> {
  const client = new Anthropic({ maxRetries: 3 });
  const context = [
    `Reference date: ${input.today}`,
    input.url ? `Link provided by the user (not opened): ${input.url}` : null,
    input.account ? `Source account: ${input.account}` : null,
    input.text ? `\n<posting>\n${input.text.slice(0, 8000)}\n</posting>` : null,
    input.image && !input.text ? "The posting is in the attached image." : null,
  ]
    .filter(Boolean)
    .join("\n");

  const content: Anthropic.ContentBlockParam[] = [];
  if (input.image) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: input.image.mediaType, data: input.image.base64 },
    });
  }
  content.push({ type: "text", text: context });

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
    output_config: { format: zodOutputFormat(ExtractedJobSchema), effort: "low" },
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
