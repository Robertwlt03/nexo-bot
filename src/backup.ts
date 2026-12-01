import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Settings } from "./settings.ts";

/** How many daily copies stay; older ones are deleted. */
export const BACKUPS_KEPT = 7;

/**
 * Copies the database once a day into `backups/` beside it, named by the day, and keeps the
 * last BACKUPS_KEPT. A copy protects against a bad update or Nexo being removed from a server by
 * mistake; it lies on the same volume, so it does not protect against losing the volume.
 * Gives back the path of the day's copy, or undefined when the database lives only in memory.
 */
export function backUpDaily(
    settings: Settings,
    databasePath: string,
    now = new Date(),
): string | undefined {
    if (databasePath === ":memory:") return undefined;
    const folder = join(dirname(databasePath), "backups");
    mkdirSync(folder, { recursive: true });
    const path = join(folder, `nexo-${now.toISOString().slice(0, 10)}.sqlite`);
    if (!existsSync(path)) settings.copyTo(path);
    // The names sort by date, so the oldest come first.
    const copies = readdirSync(folder).filter((name) =>
        /^nexo-\d{4}-\d{2}-\d{2}\.sqlite$/.test(name),
    );
    for (const old of copies.sort().slice(0, -BACKUPS_KEPT)) rmSync(join(folder, old));
    return path;
}
