import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
// Node 26.11 renamed DatabaseSync to Database (DEP0210, documentation only), and @types/node
// 26.6.6 knows only the old name; DatabaseSync also runs on Node 26.0 to 26.10. Switch to
// Database once the types have it.
import { DatabaseSync } from "node:sqlite";
import type { Locale } from "discord.js";

/** The two messages a server can post when someone joins or leaves. */
export type GreetingKind = "welcome" | "goodbye";
export const GREETING_KINDS: readonly GreetingKind[] = ["welcome", "goodbye"];

/** Where and how a server posts one of its greetings. */
export type GreetingSettings = { channelId: string; message: string; ping: boolean };

type GreetingRow = { channel_id: string; message: string; ping: number };

/** A warning a moderator gave, kept until someone removes it. */
export type Warning = { id: number; moderatorId: string; reason: string; createdAt: Date };

type WarningRow = { id: number; moderator_id: string; reason: string; created_at: number };

/**
 * A member's fishing state on a server: amber to spend, bait as counted at `baitAt`, the daily
 * streak and the day it last counted, and the rods they own as bits (see fishing.ts).
 */
export type Angler = {
    amber: number;
    bait: number;
    baitAt: number;
    streak: number;
    lastDay: number;
    rods: number;
};

/** Each server's settings, kept in one SQLite file; ":memory:" keeps them only while running. */
export function openSettings(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    const database = new DatabaseSync(path);
    // One table per greeting; the names come from GREETING_KINDS, never from what someone typed.
    for (const kind of GREETING_KINDS) {
        database.exec(`CREATE TABLE IF NOT EXISTS ${kind} (
            guild_id TEXT PRIMARY KEY,
            channel_id TEXT NOT NULL,
            message TEXT NOT NULL,
            ping INTEGER NOT NULL
        )`);
    }
    database.exec(`CREATE TABLE IF NOT EXISTS warning (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        moderator_id TEXT NOT NULL,
        reason TEXT NOT NULL,
        created_at INTEGER NOT NULL
    )`);
    database.exec(`CREATE TABLE IF NOT EXISTS xp (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        total_xp INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id)
    )`);
    database.exec(`CREATE TABLE IF NOT EXISTS modlog (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL,
        locale TEXT NOT NULL
    )`);
    // The mod log's language came later; a mod log set up before keeps English until set up again.
    const modlogColumns = database.prepare("PRAGMA table_info(modlog)").all() as { name: string }[];
    if (!modlogColumns.some(({ name }) => name === "locale")) {
        database.exec("ALTER TABLE modlog ADD COLUMN locale TEXT NOT NULL DEFAULT 'en-US'");
    }
    // A member's open ticket: one per member and server, so a second click finds the first one.
    database.exec(`CREATE TABLE IF NOT EXISTS ticket (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        thread_id TEXT NOT NULL,
        PRIMARY KEY (guild_id, user_id)
    )`);
    // Where level-up cards go. No row: where the member wrote; a row without a channel: nowhere.
    database.exec(`CREATE TABLE IF NOT EXISTS level_up (
        guild_id TEXT PRIMARY KEY,
        channel_id TEXT
    )`);
    // Roles members get from a level on; each role belongs to one level.
    database.exec(`CREATE TABLE IF NOT EXISTS level_role (
        guild_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        level INTEGER NOT NULL,
        PRIMARY KEY (guild_id, role_id)
    )`);
    // The message with the button that opens tickets, at most one per channel.
    database.exec(`CREATE TABLE IF NOT EXISTS ticket_panel (
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        PRIMARY KEY (guild_id, channel_id)
    )`);
    database.exec(`CREATE TABLE IF NOT EXISTS autorole (
        guild_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        PRIMARY KEY (guild_id, role_id)
    )`);
    // Fishing: a member's amber, bait and daily streak; how often they caught each fish; and how
    // much amber each server's members earned and spent per week, to tune the game by.
    database.exec(`CREATE TABLE IF NOT EXISTS angler (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        amber INTEGER NOT NULL,
        bait INTEGER NOT NULL,
        bait_at INTEGER NOT NULL,
        streak INTEGER NOT NULL,
        last_day INTEGER NOT NULL,
        rods INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id)
    )`);
    database.exec(`CREATE TABLE IF NOT EXISTS catch (
        guild_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        fish_id TEXT NOT NULL,
        count INTEGER NOT NULL,
        PRIMARY KEY (guild_id, user_id, fish_id)
    )`);
    database.exec(`CREATE TABLE IF NOT EXISTS economy_week (
        guild_id TEXT NOT NULL,
        week INTEGER NOT NULL,
        earned INTEGER NOT NULL,
        spent INTEGER NOT NULL,
        PRIMARY KEY (guild_id, week)
    )`);

    const greetings = Object.fromEntries(
        GREETING_KINDS.map((kind) => [
            kind,
            {
                select: database.prepare(
                    `SELECT channel_id, message, ping FROM ${kind} WHERE guild_id = ?`,
                ),
                save: database.prepare(`INSERT INTO ${kind} VALUES (?, ?, ?, ?)
                    ON CONFLICT (guild_id)
                    DO UPDATE SET channel_id = excluded.channel_id, message = excluded.message,
                    ping = excluded.ping`),
                remove: database.prepare(`DELETE FROM ${kind} WHERE guild_id = ?`),
            },
        ]),
    ) as Record<
        GreetingKind,
        Record<"select" | "save" | "remove", ReturnType<DatabaseSync["prepare"]>>
    >;
    const selectRoles = database.prepare("SELECT role_id FROM autorole WHERE guild_id = ?");
    const addRole = database.prepare("INSERT OR IGNORE INTO autorole VALUES (?, ?)");
    const removeRole = database.prepare("DELETE FROM autorole WHERE guild_id = ? AND role_id = ?");
    const addWarning = database.prepare(
        `INSERT INTO warning (guild_id, user_id, moderator_id, reason, created_at)
            VALUES (?, ?, ?, ?, ?)`,
    );
    const selectWarnings =
        database.prepare(`SELECT id, moderator_id, reason, created_at FROM warning
        WHERE guild_id = ? AND user_id = ? ORDER BY id DESC`);
    const selectWarningUser = database.prepare(
        "SELECT user_id FROM warning WHERE guild_id = ? AND id = ?",
    );
    const removeWarning = database.prepare(
        "DELETE FROM warning WHERE guild_id = ? AND id = ? RETURNING user_id",
    );
    const selectModlog = database.prepare(
        "SELECT channel_id, locale FROM modlog WHERE guild_id = ?",
    );
    const saveModlog = database.prepare(`INSERT INTO modlog (guild_id, channel_id, locale)
        VALUES (?, ?, ?)
        ON CONFLICT (guild_id) DO UPDATE SET channel_id = excluded.channel_id,
        locale = excluded.locale`);
    const removeModlog = database.prepare("DELETE FROM modlog WHERE guild_id = ?");
    const addXp = database.prepare(`INSERT INTO xp VALUES (?, ?, ?)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET total_xp = total_xp + excluded.total_xp
        RETURNING total_xp`);
    const selectXp = database.prepare("SELECT total_xp FROM xp WHERE guild_id = ? AND user_id = ?");
    const selectRank = database.prepare(
        "SELECT COUNT(*) AS above FROM xp WHERE guild_id = ? AND total_xp > ?",
    );
    const totalXp = (guildId: string, userId: string): number =>
        (selectXp.get(guildId, userId) as { total_xp: number } | undefined)?.total_xp ?? 0;
    const selectTicket = database.prepare(
        "SELECT thread_id FROM ticket WHERE guild_id = ? AND user_id = ?",
    );
    const saveTicket = database.prepare(`INSERT INTO ticket VALUES (?, ?, ?)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET thread_id = excluded.thread_id`);
    const closeTicket = database.prepare("DELETE FROM ticket WHERE thread_id = ?");
    const selectTicketPanel = database.prepare(
        "SELECT message_id FROM ticket_panel WHERE guild_id = ? AND channel_id = ?",
    );
    const saveTicketPanel = database.prepare(`INSERT INTO ticket_panel VALUES (?, ?, ?)
        ON CONFLICT (guild_id, channel_id) DO UPDATE SET message_id = excluded.message_id`);
    const resetXp = database.prepare("DELETE FROM xp WHERE guild_id = ? AND user_id = ?");
    const selectLevelUp = database.prepare("SELECT channel_id FROM level_up WHERE guild_id = ?");
    const saveLevelUp = database.prepare(`INSERT INTO level_up VALUES (?, ?)
        ON CONFLICT (guild_id) DO UPDATE SET channel_id = excluded.channel_id`);
    const removeLevelUp = database.prepare("DELETE FROM level_up WHERE guild_id = ?");
    const selectLevelRoles = database.prepare(
        "SELECT role_id, level FROM level_role WHERE guild_id = ? ORDER BY level, role_id",
    );
    const saveLevelRole = database.prepare(`INSERT INTO level_role VALUES (?, ?, ?)
        ON CONFLICT (guild_id, role_id) DO UPDATE SET level = excluded.level`);
    const removeLevelRole = database.prepare(
        "DELETE FROM level_role WHERE guild_id = ? AND role_id = ?",
    );
    const selectTop = database.prepare(
        `SELECT user_id, total_xp FROM xp WHERE guild_id = ?
            ORDER BY total_xp DESC, user_id LIMIT ?`,
    );
    const selectAngler = database.prepare(
        `SELECT amber, bait, bait_at AS baitAt, streak, last_day AS lastDay, rods FROM angler
            WHERE guild_id = ? AND user_id = ?`,
    );
    const saveAngler = database.prepare(`INSERT INTO angler VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (guild_id, user_id) DO UPDATE SET amber = excluded.amber,
        bait = excluded.bait, bait_at = excluded.bait_at, streak = excluded.streak,
        last_day = excluded.last_day, rods = excluded.rods`);
    const addCatch = database.prepare(`INSERT INTO catch VALUES (?, ?, ?, 1)
        ON CONFLICT (guild_id, user_id, fish_id) DO UPDATE SET count = count + 1`);
    const selectCatches = database.prepare(
        "SELECT fish_id, count FROM catch WHERE guild_id = ? AND user_id = ?",
    );
    const addWeek = database.prepare(`INSERT INTO economy_week VALUES (?, ?, ?, ?)
        ON CONFLICT (guild_id, week) DO UPDATE SET earned = earned + excluded.earned,
        spent = spent + excluded.spent`);

    // Every table keys its rows by server, so leaving a server can empty them all, those added
    // later included; the names come from SQLite itself, never from what someone typed.
    const tables = (
        database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
            name: string;
        }[]
    )
        .map(({ name }) => name)
        .filter((name) => !name.startsWith("sqlite_"));

    return {
        /** Writes a consistent copy of the whole database to `path`, which must not exist yet. */
        copyTo(path: string): void {
            database.prepare("VACUUM INTO ?").run(path);
        },
        /** Deletes everything Nexo keeps about a server, for when it is removed from it. */
        forgetServer(guildId: string): void {
            database.exec("BEGIN");
            try {
                for (const table of tables) {
                    database.prepare(`DELETE FROM ${table} WHERE guild_id = ?`).run(guildId);
                }
                database.exec("COMMIT");
            } catch (error) {
                database.exec("ROLLBACK");
                throw error;
            }
        },
        greeting(kind: GreetingKind, guildId: string): GreetingSettings | undefined {
            const row = greetings[kind].select.get(guildId) as GreetingRow | undefined;
            return row && { channelId: row.channel_id, message: row.message, ping: row.ping === 1 };
        },
        saveGreeting(kind: GreetingKind, guildId: string, settings: GreetingSettings): void {
            const { channelId, message, ping } = settings;
            greetings[kind].save.run(guildId, channelId, message, ping ? 1 : 0);
        },
        removeGreeting(kind: GreetingKind, guildId: string): void {
            greetings[kind].remove.run(guildId);
        },
        /** The roles new members get, by ID; deleted roles stay until someone removes them. */
        autoroles(guildId: string): string[] {
            return (selectRoles.all(guildId) as { role_id: string }[]).map((row) => row.role_id);
        },
        /** False when the role was in the list already. */
        addAutorole(guildId: string, roleId: string): boolean {
            return addRole.run(guildId, roleId).changes > 0;
        },
        /** False when the role was not in the list. */
        removeAutorole(guildId: string, roleId: string): boolean {
            return removeRole.run(guildId, roleId).changes > 0;
        },
        /** Keeps a warning and gives back its number. */
        addWarning(guildId: string, userId: string, moderatorId: string, reason: string): number {
            return Number(
                addWarning.run(guildId, userId, moderatorId, reason, Date.now()).lastInsertRowid,
            );
        },
        /** A member's warnings on a server, newest first. */
        warnings(guildId: string, userId: string): Warning[] {
            return (selectWarnings.all(guildId, userId) as WarningRow[]).map((row) => ({
                id: row.id,
                moderatorId: row.moderator_id,
                reason: row.reason,
                createdAt: new Date(row.created_at),
            }));
        },
        /** Whom a warning is for; undefined when the server has no such number. */
        warningUser(guildId: string, id: number): string | undefined {
            return (selectWarningUser.get(guildId, id) as { user_id: string } | undefined)?.user_id;
        },
        /** Whom the removed warning was for; undefined when the server has no such number. */
        removeWarning(guildId: string, id: number): string | undefined {
            return (removeWarning.get(guildId, id) as { user_id: string } | undefined)?.user_id;
        },
        /**
         * Where Nexo logs what moderators do, and in which language: that of whoever set it up,
         * for entries no moderator's language comes with. Undefined when it logs nothing.
         */
        modlog(guildId: string): { channelId: string; locale: Locale } | undefined {
            const row = selectModlog.get(guildId) as
                | { channel_id: string; locale: Locale }
                | undefined;
            return row && { channelId: row.channel_id, locale: row.locale };
        },
        saveModlog(guildId: string, channelId: string, locale: Locale): void {
            saveModlog.run(guildId, channelId, locale);
        },
        removeModlog(guildId: string): void {
            removeModlog.run(guildId);
        },
        /** The thread of a member's open ticket; undefined when they have none. */
        ticket(guildId: string, userId: string): string | undefined {
            const row = selectTicket.get(guildId, userId) as { thread_id: string } | undefined;
            return row?.thread_id;
        },
        /** Keeps a member's new ticket; an older one of theirs is forgotten. */
        saveTicket(guildId: string, userId: string, threadId: string): void {
            saveTicket.run(guildId, userId, threadId);
        },
        closeTicket(threadId: string): void {
            closeTicket.run(threadId);
        },
        /** The message with the ticket button in a channel; undefined when there is none. */
        ticketPanel(guildId: string, channelId: string): string | undefined {
            const row = selectTicketPanel.get(guildId, channelId) as
                | { message_id: string }
                | undefined;
            return row?.message_id;
        },
        saveTicketPanel(guildId: string, channelId: string, messageId: string): void {
            saveTicketPanel.run(guildId, channelId, messageId);
        },
        /** Takes a member off the leaderboard: their XP starts again at 0. */
        resetXp(guildId: string, userId: string): void {
            resetXp.run(guildId, userId);
        },
        /** Where level-up cards go: undefined where the member wrote (default), null nowhere. */
        levelUpChannel(guildId: string): string | null | undefined {
            const row = selectLevelUp.get(guildId) as { channel_id: string | null } | undefined;
            return row?.channel_id;
        },
        /** Sets where level-up cards go: a channel, null for nowhere, undefined for the default. */
        saveLevelUpChannel(guildId: string, channelId: string | null | undefined): void {
            if (channelId === undefined) removeLevelUp.run(guildId);
            else saveLevelUp.run(guildId, channelId);
        },
        /** The level roles of a server, lowest level first. */
        levelRoles(guildId: string): { roleId: string; level: number }[] {
            return (selectLevelRoles.all(guildId) as { role_id: string; level: number }[]).map(
                (row) => ({ roleId: row.role_id, level: row.level }),
            );
        },
        /** A role already in the list moves to the new level. */
        saveLevelRole(guildId: string, roleId: string, level: number): void {
            saveLevelRole.run(guildId, roleId, level);
        },
        /** False when the role was not in the list. */
        removeLevelRole(guildId: string, roleId: string): boolean {
            return removeLevelRole.run(guildId, roleId).changes > 0;
        },
        /** Adds XP to a member and gives back their new total. */
        addXp(guildId: string, userId: string, amount: number): number {
            return (addXp.get(guildId, userId, amount) as { total_xp: number }).total_xp;
        },
        /** A member's total XP on a server; 0 before their first message. */
        totalXp,
        /** A member's place on the leaderboard: 1 for the most XP; shared XP shares the place. */
        rank(guildId: string, userId: string): number {
            const above = selectRank.get(guildId, totalXp(guildId, userId)) as { above: number };
            return above.above + 1;
        },
        /** The members with the most XP on a server, most first. */
        leaderboard(guildId: string, limit: number): { userId: string; totalXp: number }[] {
            return (selectTop.all(guildId, limit) as { user_id: string; total_xp: number }[]).map(
                (row) => ({ userId: row.user_id, totalXp: row.total_xp }),
            );
        },
        /** A member's fishing state; undefined before their first cast. */
        angler(guildId: string, userId: string): Angler | undefined {
            return selectAngler.get(guildId, userId) as Angler | undefined;
        },
        saveAngler(guildId: string, userId: string, angler: Angler): void {
            const { amber, bait, baitAt, streak, lastDay, rods } = angler;
            saveAngler.run(guildId, userId, amber, bait, baitAt, streak, lastDay, rods);
        },
        addCatch(guildId: string, userId: string, fishId: string): void {
            addCatch.run(guildId, userId, fishId);
        },
        /** How often a member caught each fish, by fish ID. */
        catches(guildId: string, userId: string): Map<string, number> {
            const rows = selectCatches.all(guildId, userId) as { fish_id: string; count: number }[];
            return new Map(rows.map((row) => [row.fish_id, row.count]));
        },
        /** Counts amber a server's members earned and spent in week `week`. */
        addToWeek(guildId: string, week: number, earned: number, spent: number): void {
            addWeek.run(guildId, week, earned, spent);
        },
    };
}

export type Settings = ReturnType<typeof openSettings>;
