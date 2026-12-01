// The fishing game's rules, without Discord: what bites where, bait, the daily bonus and what the
// shop sells. Every number here is a first guess; the weekly totals (economy_week) tell whether
// members earn too much or too little.

/** Where a member casts: the shore always gives a fish, the open sea rarer ones or nothing. */
export const SPOTS = ["shore", "sea"] as const;
export type Spot = (typeof SPOTS)[number];

/** Common, rare, epic, legendary, as an index into RARITY_NAMES and AMBER_PER_RARITY. */
export type Rarity = 0 | 1 | 2 | 3;

/** The fish, drawn by Duane Raver (public domain, see assets/fish/CREDITS.md); weights in kg. */
export const FISH = [
    { id: "pumpkinseed", spot: "shore", rarity: 0, kg: [0.1, 0.5] },
    { id: "whiteCrappie", spot: "shore", rarity: 0, kg: [0.1, 1.5] },
    { id: "commonCarp", spot: "shore", rarity: 0, kg: [2, 20] },
    { id: "channelCatfish", spot: "shore", rarity: 0, kg: [1, 15] },
    { id: "largemouthBass", spot: "shore", rarity: 1, kg: [0.5, 5] },
    { id: "brownTrout", spot: "shore", rarity: 1, kg: [0.5, 8] },
    { id: "smallmouthBass", spot: "shore", rarity: 1, kg: [0.5, 4] },
    { id: "rainbowTrout", spot: "shore", rarity: 2, kg: [0.5, 7] },
    { id: "muskellunge", spot: "shore", rarity: 2, kg: [5, 25] },
    { id: "atlanticSturgeon", spot: "shore", rarity: 3, kg: [30, 150] },
    { id: "blackSeaBass", spot: "sea", rarity: 0, kg: [0.5, 4] },
    { id: "spinyDogfish", spot: "sea", rarity: 0, kg: [2, 9] },
    { id: "nurseShark", spot: "sea", rarity: 0, kg: [30, 110] },
    { id: "greatBarracuda", spot: "sea", rarity: 1, kg: [2, 20] },
    { id: "lemonShark", spot: "sea", rarity: 1, kg: [50, 180] },
    { id: "snowyGrouper", spot: "sea", rarity: 1, kg: [5, 30] },
    { id: "greatHammerhead", spot: "sea", rarity: 2, kg: [100, 450] },
    { id: "sailfish", spot: "sea", rarity: 2, kg: [20, 90] },
    { id: "swordfish", spot: "sea", rarity: 2, kg: [50, 400] },
    { id: "whiteShark", spot: "sea", rarity: 3, kg: [500, 1500] },
] as const satisfies readonly { id: string; spot: Spot; rarity: Rarity; kg: [number, number] }[];
export type Fish = (typeof FISH)[number];
export type FishId = Fish["id"];

/** How likely each rarity bites, once something bites; the sea's odds lean rarer. */
const ODDS: Record<Spot, readonly number[]> = {
    shore: [0.6, 0.3, 0.09, 0.01],
    sea: [0.4, 0.35, 0.2, 0.05],
};
/** How often nothing bites on the open sea; the shore always gives a fish. */
const SEA_MISS = 0.3;

/** Amber a fish brings by rarity: about 8.5 a cast at the shore, about 11 on the sea. */
export const AMBER_PER_RARITY = [3, 10, 30, 100] as const;

/** A member holds at most this much bait, and gets one more every BAIT_EVERY_MS. */
export const BAIT_MAX = 5;
export const BAIT_EVERY_MS = 2 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
export const STREAK_MAX = 7;

/** The rods the shop sells, by bit in a member's rods; each shows on /rank. */
export const ROD_PRICES = [300, 1500, 5000] as const;
export type Rod = 0 | 1 | 2;

/** The rarity a roll between 0 and 1 lands on; rounding can leave it past the last share. */
function rarityFor(odds: readonly number[], roll: number): Rarity {
    let sum = 0;
    for (const [rarity, share] of odds.entries()) {
        sum += share;
        if (roll < sum) return rarity as Rarity;
    }
    return 3;
}

/**
 * What a cast at `spot` brings: a fish and its weight, or nothing. A member's very first cast
 * always brings a rare fish, so they see what fishing is about.
 */
export function cast(
    spot: Spot,
    first: boolean,
    random: () => number = Math.random,
): { fish: Fish; kg: number } | undefined {
    if (!first && spot === "sea" && random() < SEA_MISS) return undefined;
    const rarity = first ? 1 : rarityFor(ODDS[spot], random());
    const pool = FISH.filter((fish) => fish.spot === spot && fish.rarity === rarity);
    const fish = pool[Math.floor(random() * pool.length)] as Fish;
    const [min, max] = fish.kg;
    return { fish, kg: Math.round((min + random() * (max - min)) * 10) / 10 };
}

/** A member's bait now, with what grew back since `bait` was counted at `at`. */
export function baitNow(bait: number, at: number, now: number): { bait: number; at: number } {
    const grown = Math.max(0, Math.floor((now - at) / BAIT_EVERY_MS));
    if (bait + grown >= BAIT_MAX) return { bait: BAIT_MAX, at: now };
    return { bait: bait + grown, at: at + grown * BAIT_EVERY_MS };
}

/** When the next bait grows back; undefined when the member's bait is full. */
export function nextBaitAt(bait: number, at: number): number | undefined {
    return bait >= BAIT_MAX ? undefined : at + BAIT_EVERY_MS;
}

/** The day number a time falls on, counted in UTC; the daily bonus comes once per day. */
export function dayOf(now: number): number {
    return Math.floor(now / DAY_MS);
}

/** The week number a time falls on, for the weekly totals of amber. */
export function weekOf(now: number): number {
    return Math.floor(dayOf(now) / 7);
}

/**
 * The daily bonus on the first cast of a day: each day played adds a step, up to STREAK_MAX, and
 * each day missed takes one away, so a holiday costs a little, never everything. Undefined when
 * the member had it today already; `lastDay` is undefined before their first day.
 */
export function daily(
    streak: number,
    lastDay: number | undefined,
    today: number,
): { streak: number; bonus: number } | undefined {
    if (lastDay === today) return undefined;
    const missed = lastDay === undefined ? 0 : today - lastDay - 1;
    const step = Math.min(STREAK_MAX, Math.max(1, streak - missed + 1));
    return { streak: step, bonus: 20 + 5 * (step - 1) };
}

/**
 * How big a kind of fish shows when shown off, by its middle weight: small ones on a small board,
 * up to 40 kg on a long board, bigger ones on the dock.
 */
export function sizeOf(fish: Fish): "small" | "medium" | "large" {
    const kg = (fish.kg[0] + fish.kg[1]) / 2;
    return kg < 3 ? "small" : kg < 40 ? "medium" : "large";
}

/** Whether a member's rods, as bits, hold this one. */
export function owns(rods: number, rod: number): boolean {
    return (rods & (1 << rod)) !== 0;
}

/** The best rod a member owns, for /rank; undefined when they own none. */
export function bestRod(rods: number): Rod | undefined {
    return ([2, 1, 0] as const).find((rod) => owns(rods, rod));
}
