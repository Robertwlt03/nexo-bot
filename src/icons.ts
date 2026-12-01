import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import type { ButtonBuilder, ClientApplication } from "discord.js";
import { NEXO_AMBER } from "./card.ts";
import { FISH, type FishId } from "./fishing.ts";
import { fishEmoji, ROD_COLORS, rodSvg } from "./images.ts";

/** Nexo's icons, all from Heroicons (outline, 24 px), by what they stand for. */
const ICONS = {
    general: "squares-2x2",
    server: "server-stack",
    members: "users",
    user: "user",
    picture: "photo",
    rank: "chart-bar",
    leaderboard: "trophy",
    levelup: "sparkles",
    welcome: "hand-raised",
    leave: "arrow-right-start-on-rectangle",
    autorole: "tag",
    setup: "cog-6-tooth",
    modlog: "clipboard-document-list",
    moderation: "shield-check",
    warn: "exclamation-triangle",
    timeout: "clock",
    ban: "no-symbol",
    undo: "check-circle",
    ticket: "ticket",
    closed: "lock-closed",
    bot: "cpu-chip",
    send: "paper-airplane",
    add: "plus-circle",
    games: "puzzle-piece",
    book: "book-open",
    shop: "shopping-bag",
} as const;

const AMBER = `#${NEXO_AMBER.toString(16).padStart(6, "0")}`;
const require = createRequire(import.meta.url);
const heroicon = (style: "outline" | "solid", name: string) =>
    readFileSync(require.resolve(`heroicons/24/${style}/${name}.svg`), "utf8");

/** An SVG as a 128 px PNG, the size Discord shows emojis sharpest at. */
function svgPng(svg: string): Buffer {
    // An icon has no text, so resvg needs no fonts: loading the system's would cost memory.
    const drawn = new Resvg(svg, {
        fitTo: { mode: "width", value: 128 },
        font: { loadSystemFonts: false },
    });
    return drawn.render().asPng();
}

/**
 * A piece of amber, the fishing game's currency: a rounded drop of old resin, warm and see-through,
 * lit from the top left.
 */
const AMBER_STONE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <defs><radialGradient id="resin" cx=".38" cy=".32" r=".75">
        <stop offset="0" stop-color="#FFE08A"/><stop offset=".45" stop-color="#F0A32E"/>
        <stop offset="1" stop-color="#8C4A0E"/></radialGradient></defs>
    <path d="M10.6 2.6c4.3-.7 9.3 2.8 9.9 8 .7 5.6-3 11-8.6 11.3-5.2.3-9.2-3.6-8.9-8.9
        .2-5 3-9.7 7.6-10.4z" fill="url(#resin)" stroke="#7A3F0A" stroke-width=".6"/>
    <ellipse cx="9" cy="7.6" rx="3" ry="1.6" fill="#FFF6D8" opacity=".75"
        transform="rotate(-32 9 7.6)"/>
    <circle cx="14.6" cy="15.4" r=".9" fill="#7A3F0A" opacity=".55"/></svg>`;

/** A fish hook, for bait. */
const HOOK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
    stroke="${AMBER}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="15" cy="3.5" r="1.5"/><path d="M15 5v9a5 5 0 0 1-10 0v-3l3 3"/></svg>`;

/**
 * Simple white line icons for the colored buttons: amber on Discord's blue or green has a
 * contrast of about 2:1, white about 4.6:1 and 4.9:1, above the 3:1 icons need (WCAG 1.4.11).
 * Amber stays on the gray buttons, at about 3.7:1.
 */
const whiteLines = (paths: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
    fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round">${paths}</svg>`;

/** One step of a bar, such as bait left: filled in amber, empty in Discord's gray. */
const step = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <rect x="2" y="7" width="20" height="10" rx="3" fill="${color}"/></svg>`;

const fishPicture = (id: FishId) =>
    readFileSync(fileURLToPath(new URL(`../assets/fish/${id}.png`, import.meta.url)));

/**
 * Nexo's own drawings beside the Heroicons: amber, bait, the three rods, each fish, and a
 * silhouette per fish for the fish book, named by number so it doesn't give the fish away.
 */
const DRAWINGS = {
    amber_stone: () => svgPng(AMBER_STONE),
    bait: () => svgPng(HOOK),
    // The shore: a fish; the open sea: a shark's fin over waves; sharing: a paper plane.
    shore: () =>
        svgPng(
            whiteLines(`<path d="M2.5 12c3-4.5 9-5.5 13.5-2l4.5-3.5v11L16 14c-4.5 3.5-10.5
            2.5-13.5-2z"/><circle cx="7" cy="11.2" r=".6" fill="#FFFFFF"/>`),
        ),
    sea: () =>
        svgPng(
            whiteLines(`<path d="M6 15c1.5-5 4.5-9 9.5-10.5C14.5 8 14.5 11.5 16.5 15"/>
            <path d="M2 19.5c1.7 0 1.7-1.5 3.3-1.5s1.7 1.5 3.4 1.5 1.6-1.5 3.3-1.5 1.7 1.5 3.3
            1.5 1.7-1.5 3.4-1.5 1.6 1.5 3.3 1.5"/>`),
        ),
    send_white: () =>
        svgPng(heroicon("outline", "paper-airplane").replaceAll("currentColor", "#FFFFFF")),
    step_full: () => svgPng(step(AMBER)),
    step_empty: () => svgPng(step("#4E5058")),
    ...Object.fromEntries(
        ROD_COLORS.map((color, rod) => [
            `rod${rod}`,
            () =>
                svgPng(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                ${rodSvg(color)}</svg>`),
        ]),
    ),
    ...Object.fromEntries(
        FISH.flatMap(({ id }, n) => [
            [`fish_${id}`, () => fishEmoji(fishPicture(id), false)],
            [`unknown_${n}`, () => fishEmoji(fishPicture(id), true)],
        ]),
    ),
} as Record<
    | "amber_stone"
    | "bait"
    | "shore"
    | "sea"
    | "send_white"
    | "step_full"
    | "step_empty"
    | `rod${0 | 1 | 2}`
    | `fish_${FishId}`
    | `unknown_${number}`,
    () => Buffer
>;

export type IconName = keyof typeof ICONS | keyof typeof DRAWINGS;

// ponytail: an emoji is uploaded once by name, so a changed drawing needs a new name (or the old
// emoji deleted in the Developer Portal) to reach Discord.
const PREFIX = "nexo_";
const ids = new Map<IconName, string>();

/** An icon as the PNG Discord gets: a Heroicon in Nexo's amber, or one of Nexo's drawings. */
export function iconPng(name: IconName): Buffer {
    if (name in ICONS) {
        const svg = heroicon("outline", ICONS[name as keyof typeof ICONS]);
        return svgPng(svg.replaceAll("currentColor", AMBER));
    }
    return (DRAWINGS[name as keyof typeof DRAWINGS] as () => Buffer)();
}

/** Uploads the icons the app doesn't have yet as its own emojis, and keeps every icon's ID. */
export async function syncIcons(application: ClientApplication): Promise<void> {
    const existing = await application.emojis.fetch();
    const names = [...Object.keys(ICONS), ...Object.keys(DRAWINGS)] as IconName[];
    for (const name of names) {
        const found = existing.find((emoji) => emoji.name === `${PREFIX}${name}`);
        // One upload that fails costs that icon until the next start, not the ones after it.
        const emoji =
            found ??
            (await application.emojis
                .create({ attachment: iconPng(name), name: `${PREFIX}${name}` })
                .catch((error: unknown) => console.error(`Could not upload ${name}:`, error)));
        if (emoji) ids.set(name, emoji.id);
    }
}

/** A button with an icon in front of its label; before the icons are synced, the label alone. */
export function iconButton(button: ButtonBuilder, name: IconName): ButtonBuilder {
    const id = ids.get(name);
    return id ? button.setEmoji({ id, name: `${PREFIX}${name}` }) : button;
}

/** An icon to put in front of a text; nothing before the icons are synced. */
export function icon(name: IconName): string {
    const id = ids.get(name);
    return id ? `<:${PREFIX}${name}:${id}> ` : "";
}
