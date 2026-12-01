import type { ButtonInteraction, ContainerBuilder } from "discord.js";
import { describe, expect, it } from "vitest";
import { fish } from "../src/commands/fish.ts";
import { BAIT_MAX } from "../src/fishing.ts";
import { openSettings } from "../src/settings.ts";
import { en } from "../src/texts.ts";
import { textOf } from "./text-of.ts";

type Sent = { components: ContainerBuilder[]; files?: unknown[] };

/** A click on a /fish button by Lena on a server, and what Nexo answered. */
function clicker() {
    const settings = openSettings(":memory:");
    const updates: Sent[] = [];
    const followUps: Sent[] = [];
    const click = async (what: string) => {
        const interaction = {
            locale: "en-US",
            guildId: "server",
            user: { id: "lena" },
            inCachedGuild: () => true,
            update: async (answer: Sent) => updates.push(answer),
            followUp: async (answer: Sent) => followUps.push(answer),
        } as unknown as ButtonInteraction;
        await fish.button?.(interaction, { settings }, what);
        return textOf(updates.at(-1)?.components[0] as ContainerBuilder);
    };
    return { settings, updates, followUps, click };
}

describe("/fish", () => {
    it("spends one bait a cast, shows the catch and stops when the bait is gone", async () => {
        const { settings, updates, click } = clicker();
        const first = await click("cast:shore");
        expect(first).toContain(en.fishFirst);
        expect(first).toContain(en.fishDaily(20));
        expect(first).toContain("★★☆☆ Rare");
        expect(updates.at(-1)?.files).toHaveLength(1);
        for (let cast = 1; cast < BAIT_MAX; cast++) await click("cast:shore");
        const before = settings.angler("server", "lena");
        expect(before?.bait).toBe(0);
        expect(await click("cast:sea")).toContain(en.fishNoBaitTitle);
        expect(settings.angler("server", "lena")).toEqual(before);
        const caught = [...settings.catches("server", "lena").values()];
        expect(caught.reduce((sum, count) => sum + count, 0)).toBe(BAIT_MAX);
    });

    it("lays out the fish book and the shop", async () => {
        const { settings, click } = clicker();
        settings.addCatch("server", "lena", "pumpkinseed");
        const book = await click("book");
        expect(book).toContain(`### ${en.fishSpots.shore}   ▰▱▱▱▱▱▱▱▱▱ 1/10`);
        expect(book).toContain(`### ${en.fishSpots.sea}   ▱▱▱▱▱▱▱▱▱▱ 0/10`);
        settings.saveAngler("server", "lena", {
            amber: 158,
            bait: 5,
            baitAt: 0,
            streak: 1,
            lastDay: 1,
            rods: 0,
        });
        expect(await click("shop")).toContain(en.fishMissing(142));
    });

    it("sells a rod once, only for enough amber", async () => {
        const { settings, click } = clicker();
        const angler = { amber: 299, bait: 5, baitAt: 0, streak: 1, lastDay: 1, rods: 0 };
        settings.saveAngler("server", "lena", angler);
        await click("buy:0");
        expect(settings.angler("server", "lena")).toEqual(angler);
        settings.saveAngler("server", "lena", { ...angler, amber: 350 });
        expect(await click("buy:0")).toContain("The Bamboo rod is yours.");
        await click("buy:0");
        expect(settings.angler("server", "lena")).toMatchObject({ amber: 50, rods: 1 });
    });

    it("shows only a fish the member caught to the channel, on wood", async () => {
        const { settings, updates, followUps, click } = clicker();
        await click("share:whiteShark:9876");
        expect(followUps).toHaveLength(0);
        settings.addCatch("server", "lena", "whiteShark");
        const card = await click("share:whiteShark:9876");
        expect(card).toContain(en.fishSharedLabel.toUpperCase());
        expect(card).toContain("## White shark");
        expect(card).toContain("**987.6 kg**");
        expect(updates.at(-1)?.files).toHaveLength(1);
        expect(textOf(followUps[0]?.components[0] as ContainerBuilder)).toContain(
            "caught: **White shark**! 987.6 kg · Legendary",
        );
        expect(followUps[0]?.files).toHaveLength(1);
    });
});
