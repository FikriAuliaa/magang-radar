import { type SQL, sql } from "drizzle-orm";

/**
 * Drizzle's `sql` template expands JS arrays into `($1, $2, ...)` lists (and `()` when empty),
 * which is not a Postgres array. Send arrays as ONE json parameter instead.
 */
export function textArray(values: string[]): SQL {
  return sql`array(select jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;
}
