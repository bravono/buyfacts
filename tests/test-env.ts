import fs from "node:fs";
import path from "node:path";
import { prisma } from "../lib/prisma";

let dbCheck: Promise<string | false> | undefined;

// Integration tests skip (with this reason) instead of failing when no Postgres is reachable.
export function dbUnavailable(): Promise<string | false> {
  dbCheck ??= prisma.$queryRaw`SELECT 1`.then(
    () => false as const,
    () => "no reachable database (set DATABASE_URL to a live Postgres to run)"
  );
  return dbCheck;
}

export const CUBICON_ROOT = path.resolve(__dirname, "..", "..", "cubicon");

// Standalone-app checks need the sibling cubicon repo checked out next to buyfacts.
export const noCubiconRepo: string | false = fs.existsSync(path.join(CUBICON_ROOT, "src"))
  ? false
  : `sibling cubicon repo not found at ${CUBICON_ROOT}`;
