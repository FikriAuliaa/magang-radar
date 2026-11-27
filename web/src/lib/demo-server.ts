import { connection } from "next/server";

import { buildDemo, type Demo } from "./demo-data";

/** Demo data relative to the request time (so "new" and deadlines stay current). */
export async function getDemo(): Promise<Demo> {
  await connection();
  return buildDemo(new Date());
}
