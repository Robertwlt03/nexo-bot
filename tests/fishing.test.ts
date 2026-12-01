import { existsSync } from "node:fs";
import { Locale } from "discord.js";
import { describe, expect, it } from "vitest";
import {
    AMBER_PER_RARITY,
    BAIT_EVERY_MS,
    BAIT_MAX,
    baitNow,
    bestRod,
    cast,
    daily,
    FISH,
    type Fish,
    nextBaitAt,
    SPOTS,
    sizeOf,
} from "../src/fishing.ts";
import { texts } from "../src/texts.ts";

/** A random source that gives these numbers in turn. */
const rolls = (...values: number[]) => {
    let next = 0;
    return () => values[next++ % values.length] as number;
};

describe("fishing", () => {
    it("has ten fish per spot, each rarity, a picture and a name in every language", () => {
        for (const spot of SPOTS) {
            const fish = FISH.filter((one) => one.spot === spot);
            expect(fish).toHaveLength(10);
            expect(new Set(fish.map(({ rarity }) => rarity))).toEqual(new Set([0, 1, 2, 3]));
        }
        for (const { id } of FISH) expect(existsSync(`assets/fish/${id}.png`), id).toBe(true);
        for (const locale of [Locale.EnglishUS, Locale.German]) {
            const names = texts(locale).fishNames;
            for (const { id } of FISH) expect(names[id], id).toBeTruthy();
        }
    });

    it("gives a rare fish on the very first cast, even on the open sea", () => {
        const first = cast("sea", true, rolls(0));
        expect(first?.fish.rarity).toBe(1);
        expect(first?.fish.spot).toBe("sea");
    });

    it("lets the open sea miss and the shore never", () => {
        expect(cast("sea", false, rolls(0.1))).toBeUndefined();
        expect(cast("shore", false, rolls(0.1))).toBeDefined();
    });

    it("lands on the rarity the roll falls into, legendary past the last share", () => {
        expect(cast("shore", false, rolls(0.59, 0))?.fish.rarity).toBe(0);
        expect(cast("shore", false, rolls(0.61, 0))?.fish.rarity).toBe(1);
        expect(cast("shore", false, rolls(0.995, 0))?.fish.rarity).toBe(3);
        expect(cast("shore", false, rolls(0.9999999, 0))?.fish.rarity).toBe(3);
    });

    it("weighs a fish within its kind's range", () => {
        for (const roll of [0, 0.5, 0.999]) {
            const caught = cast("shore", false, rolls(0.5, 0, roll));
            const [min, max] = caught?.fish.kg ?? [0, 0];
            expect(caught?.kg).toBeGreaterThanOrEqual(min);
            expect(caught?.kg).toBeLessThanOrEqual(max);
        }
    });

    it("pays about 8.5 amber a cast at the shore and about 11 on the sea", () => {
        const average = (odds: number[], hit: number) =>
            hit *
            odds.reduce((sum, share, rarity) => sum + share * (AMBER_PER_RARITY[rarity] ?? 0), 0);
        expect(average([0.6, 0.3, 0.09, 0.01], 1)).toBeCloseTo(8.5);
        expect(average([0.4, 0.35, 0.2, 0.05], 0.7)).toBeCloseTo(11, 0);
    });

    it("grows bait back every two hours up to the maximum", () => {
        expect(baitNow(0, 0, BAIT_EVERY_MS - 1)).toEqual({ bait: 0, at: 0 });
        expect(baitNow(0, 0, 2.5 * BAIT_EVERY_MS)).toEqual({ bait: 2, at: 2 * BAIT_EVERY_MS });
        expect(baitNow(4, 0, 9 * BAIT_EVERY_MS)).toEqual({
            bait: BAIT_MAX,
            at: 9 * BAIT_EVERY_MS,
        });
        expect(nextBaitAt(2, 100)).toBe(100 + BAIT_EVERY_MS);
        expect(nextBaitAt(BAIT_MAX, 100)).toBeUndefined();
    });

    it("adds a daily step per day played, takes one per day missed, between 1 and 7", () => {
        expect(daily(0, undefined, 10)).toEqual({ streak: 1, bonus: 20 });
        expect(daily(3, 10, 10)).toBeUndefined();
        expect(daily(3, 9, 10)).toEqual({ streak: 4, bonus: 35 });
        expect(daily(7, 9, 10)).toEqual({ streak: 7, bonus: 50 });
        expect(daily(5, 7, 10)).toEqual({ streak: 4, bonus: 35 });
        expect(daily(2, 1, 10)).toEqual({ streak: 1, bonus: 20 });
    });

    it("lays small fish on a small board, bigger on a long one, the biggest on the dock", () => {
        const size = (id: string) => sizeOf(FISH.find((fish) => fish.id === id) as Fish);
        expect(size("pumpkinseed")).toBe("small");
        expect(size("commonCarp")).toBe("medium");
        expect(size("whiteShark")).toBe("large");
    });

    it("shows the best rod a member owns", () => {
        expect(bestRod(0)).toBeUndefined();
        expect(bestRod(0b001)).toBe(0);
        expect(bestRod(0b011)).toBe(1);
        expect(bestRod(0b101)).toBe(2);
    });
});
