import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BACKUPS_KEPT, backUpDaily } from "../src/backup.ts";
import { openSettings } from "../src/settings.ts";

describe("daily backups", () => {
    it("copy the database once a day and keep the last seven", () => {
        const folder = mkdtempSync(join(tmpdir(), "nexo-backup-"));
        try {
            const path = join(folder, "nexo.sqlite");
            const settings = openSettings(path);
            settings.addXp("server", "lena", 40);
            for (let day = 1; day <= 9; day++) {
                backUpDaily(settings, path, new Date(Date.UTC(2026, 10, day, 12)));
            }
            const copy = backUpDaily(settings, path, new Date(Date.UTC(2026, 10, 9, 18)));
            const copies = readdirSync(join(folder, "backups")).sort();
            expect(copies).toHaveLength(BACKUPS_KEPT);
            expect(copies[0]).toBe("nexo-2026-11-03.sqlite");
            expect(copy && existsSync(copy)).toBe(true);
            expect(openSettings(copy as string).totalXp("server", "lena")).toBe(40);
        } finally {
            rmSync(folder, { recursive: true, force: true });
        }
    });

    it("skip a database that lives only in memory", () => {
        expect(backUpDaily(openSettings(":memory:"), ":memory:")).toBeUndefined();
    });
});
