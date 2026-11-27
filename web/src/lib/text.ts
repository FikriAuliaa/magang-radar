/**
 * Text normalization — a 1:1 port of pipeline/src/magang_radar/normalize.py.
 * Parity is enforced by text.test.ts against pipeline/tests/fixtures/text_cases.json.
 */
import SKILL_ALIASES from "./skill-aliases.json";

const ALIASES: Record<string, string> = SKILL_ALIASES;

const COMPANY_STOPWORDS = new Set([
  "pt",
  "tbk",
  "cv",
  "indonesia",
  "inc",
  "ltd",
  "llc",
  "co",
  "corp",
  "corporation",
  "company",
  "limited",
  "pte",
  "persero",
  "group",
]);

// Python's \w (Unicode letters, digits, underscore).
const W = "\\p{L}\\p{N}_";

function stripAccents(s: string): string {
  return s.normalize("NFKD").replace(/\p{M}/gu, "");
}

function pySplit(s: string): string[] {
  return s.split(/\s+/u).filter(Boolean);
}

export function normalizeCompany(name: string | null | undefined): string {
  if (!name) return "";
  const s = stripAccents(name)
    .toLowerCase()
    .replace(new RegExp(`[^${W}\\s]`, "gu"), " ");
  return pySplit(s)
    .filter((t) => !COMPANY_STOPWORDS.has(t))
    .join(" ");
}

export function normalizeTitle(title: string): string {
  let s = stripAccents(title).toLowerCase();
  s = s.replace(/\[[^\]]*\]|\([^)]*\)/gu, " ");
  s = s.replace(new RegExp(`[^${W}\\s+#/]`, "gu"), " ");
  return s.replace(/\s+/gu, " ").trim();
}

export function canonicalSkill(skill: string): string {
  const key = skill.trim().toLowerCase().replace(/\s+/gu, " ");
  return ALIASES[key] ?? skill.trim();
}

export function normalizeSkills(skills: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of skills) {
    if (!raw || !raw.trim()) continue;
    const canon = canonicalSkill(raw);
    if (!seen.has(canon.toLowerCase())) {
      seen.add(canon.toLowerCase());
      out.push(canon);
    }
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/** Whole-word, case-insensitive match (so 'ai' does not match 'maintain'). */
export function containsKeyword(text: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  return new RegExp(`(?<![${W}])${escapeRegExp(kw)}(?![${W}])`, "u").test(text.toLowerCase());
}

// ----------------------------------------------------------------------------- country
// Port of country_from_location in normalize.py (parity: text_cases.json "countries").

const COUNTRY_NAMES: Record<string, string> = {
  indonesia: "Indonesia",
  singapore: "Singapore",
  malaysia: "Malaysia",
  thailand: "Thailand",
  philippines: "Philippines",
  vietnam: "Vietnam",
  "viet nam": "Vietnam",
  india: "India",
  japan: "Japan",
  china: "China",
  "hong kong": "Hong Kong",
  taiwan: "Taiwan",
  "south korea": "South Korea",
  korea: "South Korea",
  australia: "Australia",
  "new zealand": "New Zealand",
  "united states": "United States",
  usa: "United States",
  "united kingdom": "United Kingdom",
  england: "United Kingdom",
  ireland: "Ireland",
  germany: "Germany",
  france: "France",
  netherlands: "Netherlands",
  spain: "Spain",
  poland: "Poland",
  canada: "Canada",
  "united arab emirates": "United Arab Emirates",
  qatar: "Qatar",
  "saudi arabia": "Saudi Arabia",
  brazil: "Brazil",
  mexico: "Mexico",
};
const COUNTRY_CODES: Record<string, string> = {
  id: "Indonesia",
  sg: "Singapore",
  my: "Malaysia",
  th: "Thailand",
  ph: "Philippines",
  us: "United States",
  "u.s.": "United States",
  uk: "United Kingdom",
  uae: "United Arab Emirates",
};
const INDONESIA_PLACES = [
  "jakarta", "dki", "jabodetabek", "surabaya", "sidoarjo", "gresik", "mojokerto", "pasuruan",
  "krian", "driyorejo", "waru", "malang", "kediri", "jember", "bandung", "bekasi", "bogor",
  "depok", "tangerang", "karawang", "cikarang", "cirebon", "semarang", "solo", "surakarta",
  "yogyakarta", "jogja", "sleman", "bali", "denpasar", "badung", "kuta", "medan", "palembang",
  "pekanbaru", "batam", "padang", "lampung", "aceh", "makassar", "manado", "balikpapan",
  "samarinda", "pontianak", "banjarmasin", "morowali", "jawa", "java", "sumatera", "sumatra",
  "kalimantan", "sulawesi", "papua", "maluku", "nusa tenggara", "banten", "riau",
]; // prettier-ignore
const fromKeys = (keys: string[], v: string) => Object.fromEntries(keys.map((k) => [k, v]));
const CITY_COUNTRY: Record<string, string> = {
  ...fromKeys(INDONESIA_PLACES, "Indonesia"),
  ...fromKeys(["bangkok", "bkk", "chiang mai"], "Thailand"),
  ...fromKeys(
    ["kuala lumpur", "selangor", "subang jaya", "petaling jaya", "penang", "johor"],
    "Malaysia",
  ),
  ...fromKeys(["manila", "taguig", "makati", "pasig", "cebu", "quezon"], "Philippines"),
  ...fromKeys(["ho chi minh", "hanoi"], "Vietnam"),
  ...fromKeys(
    [
      "bangalore",
      "bengaluru",
      "mumbai",
      "delhi",
      "hyderabad",
      "pune",
      "gurgaon",
      "gurugram",
      "noida",
      "chennai",
    ],
    "India",
  ),
  tokyo: "Japan",
  ...fromKeys(["shanghai", "beijing", "shenzhen"], "China"),
  seoul: "South Korea",
  ...fromKeys(["sydney", "melbourne"], "Australia"),
  london: "United Kingdom",
  dublin: "Ireland",
  ...fromKeys(["berlin", "munich"], "Germany"),
  paris: "France",
  amsterdam: "Netherlands",
  ...fromKeys(["toronto", "vancouver", "montreal", "ontario"], "Canada"),
  doha: "Qatar",
  ...fromKeys(["dubai", "abu dhabi"], "United Arab Emirates"),
  ...fromKeys(
    [
      "san francisco", "new york", "seattle", "mountain view", "palo alto", "menlo park", "sunnyvale",
      "san jose", "los angeles", "austin", "boston", "chicago", "denver", "atlanta", "washington",
    ],
    "United States",
  ), // prettier-ignore
};
const US_STATE =
  /,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|IL|IN|IA|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY)\b/;

const byLengthDesc = (keys: string[]) => [...keys].sort((a, b) => b.length - a.length);
const NAME_KEYS = byLengthDesc(Object.keys(COUNTRY_NAMES));
const CITY_KEYS = byLengthDesc(Object.keys(CITY_COUNTRY));
const stripDots = (s: string) => s.replace(/^[ .]+|[ .]+$/g, "");

/** Best-effort country of a location string; null when unknown (e.g. plain "Remote"). */
export function countryFromLocation(location: string | null | undefined): string | null {
  if (!location || !location.trim()) return null;
  const lowered = stripAccents(location).toLowerCase();
  const segments = lowered
    .split(/[,;·|()/]|\s-\s/u)
    .map(stripDots)
    .filter(Boolean);
  for (const seg of [...segments].reverse()) {
    if (COUNTRY_NAMES[seg]) return COUNTRY_NAMES[seg];
    if (COUNTRY_CODES[seg]) return COUNTRY_CODES[seg];
  }
  for (const name of NAME_KEYS) if (containsKeyword(lowered, name)) return COUNTRY_NAMES[name];
  for (const place of CITY_KEYS) if (containsKeyword(lowered, place)) return CITY_COUNTRY[place];
  if (US_STATE.test(location)) return "United States";
  return null;
}
