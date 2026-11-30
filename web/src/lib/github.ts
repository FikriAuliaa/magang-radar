import "server-only";

/**
 * Trigger the daily pipeline workflow on demand (workflow_dispatch). Needs a fine-grained
 * GitHub token limited to this repository with "Actions: read and write".
 */
const REPO = process.env.GITHUB_REPO || "FikriAuliaa/magang-radar";

export function canDispatch(): boolean {
  return Boolean(process.env.GITHUB_DISPATCH_TOKEN);
}

export async function dispatchPipeline(
  source: "instagram" | "all",
): Promise<{ ok: boolean; message?: string }> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return { ok: false, message: "GITHUB_DISPATCH_TOKEN belum diatur." };
  const res = await fetch(
    `https://api.github.com/repos/${REPO}/actions/workflows/pipeline.yml/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref: "main", inputs: { source } }),
      cache: "no-store",
    },
  );
  if (res.status === 204) return { ok: true };
  return { ok: false, message: `GitHub menolak (${res.status}).` };
}
