import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

// Nexo Wood, like the logo and the profile banner: walnut with fireflies, cream for names, a warm
// gray for labels, amber for what counts. The pictures hold names, numbers and their units only,
// so they suit every language.
const AMBER = "#E8A33D";
const DARK_WOOD = "#16110C";
const TRACK = "#4A3426";
const CREAM = "#F2E2C7";
const MUTED = "#AE9E87";
const WIDTH = 1100;

/** Walnut, from Nexo's earlier dashboard (Unsplash License, see assets/wood/CREDITS.md). */
const WALNUT = `data:image/jpeg;base64,${readFileSync(
    fileURLToPath(new URL("../assets/wood/walnut.jpg", import.meta.url)),
).toString("base64")}`;

/** The rods the shop sells, by rod (see fishing.ts): bamboo, carbon, gold. */
export const ROD_COLORS = ["#D9B36C", "#9AA3B0", "#F5C451"] as const;

/** A fishing rod in a 24 px box, its line hanging from the tip with a hook. */
export function rodSvg(color: string): string {
    return `<path d="M4.5 19.5 19.5 4.5" stroke="${color}" stroke-width="1.8"
            stroke-linecap="round"/>
        <path d="M3.5 20.5 7 17" stroke="#5A3A22" stroke-width="3" stroke-linecap="round"/>
        <circle cx="8.6" cy="15.4" r="2.3" fill="${color}" stroke="#2A1D14" stroke-width=".8"/>
        <path d="M19.5 4.5c.9 3 1 6.5.2 10.5" stroke="#E8E2D6" stroke-width=".7" fill="none"/>
        <path d="M19.7 15v1.6a1.5 1.5 0 0 1-3 0" stroke="#E8E2D6" stroke-width="1.1"
            stroke-linecap="round" fill="none"/>`;
}

/** Where the fireflies glow, as shares of the width and height; the same in every picture. */
const FIREFLIES = [
    [0.44, 0.18, 5],
    [0.55, 0.72, 4],
    [0.63, 0.3, 6],
    [0.71, 0.82, 4],
    [0.78, 0.12, 5],
    [0.84, 0.55, 6],
    [0.9, 0.28, 4],
    [0.95, 0.78, 5],
] as const;

// Geist draws Latin, Greek and Cyrillic; Noto Sans fills in what it lacks, such as small capitals
// (ʟᴇᴏɴ) and rarer accents.
const FONTS = [
    "Geist-Medium.ttf",
    "Geist-SemiBold.ttf",
    "Geist-Black.ttf",
    "NotoSans-SemiBold.ttf",
    "NotoSans-Black.ttf",
].map((file) => fileURLToPath(new URL(`../assets/fonts/${file}`, import.meta.url)));

function xml(text: string): string {
    return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** Emoji, and what joins, colors or tags them: the fonts Nexo loads have none. */
const EMOJI = /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}/gu;
const JOINERS = /[\u200d\ufe0e\ufe0f\u20e3]|[\u{e0020}-\u{e007f}]/gu;

/**
 * A name as Nexo can draw it: fancy letters made plain (𝓜𝓪𝔁 is Max), emoji left out, and the
 * fallback, such as the username, when nothing is left.
 */
export function drawableName(name: string, fallback: string): string {
    const plain = name.normalize("NFKC").replace(EMOJI, "").replace(JOINERS, "");
    return plain.replace(/\s+/g, " ").trim() || fallback;
}

/** A text's characters as people see them, so an accent stays with its letter. */
function graphemes(text: string): string[] {
    return [...new Intl.Segmenter().segment(text)].map(({ segment }) => segment);
}

/** A name that fits the picture: long ones end in an ellipsis. */
function fitted(name: string, max = 18): string {
    const letters = graphemes(name);
    return xml(letters.length > max ? `${letters.slice(0, max - 1).join("")}…` : name);
}

/** A member's picture as a data URL the renderer can embed; undefined if Discord won't send it. */
export async function avatarData(url: string): Promise<string | undefined> {
    try {
        // A picture that doesn't come within five seconds is left out; the initial stands in.
        const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
        if (!response.ok) return undefined;
        const bytes = Buffer.from(await response.arrayBuffer());
        return `data:image/png;base64,${bytes.toString("base64")}`;
    } catch {
        return undefined;
    }
}

/**
 * Lets V8 collect once the current work is done. A picture's memory, resvg's or that of a file
 * sent to Discord, goes back only then, and an idle Nexo rarely collects on its own: 40 pictures
 * in a row held 54 MB instead of 34, 400 shown fish 105 MB instead of 63. `make start` exposes gc.
 */
// ponytail: one full GC (a few ms) per picture; collect once per burst if a game draws many.
export function collectSoon(): void {
    setImmediate(() => globalThis.gc?.());
}

// ponytail: emoji are left out of names (drawableName); Chinese, Japanese and Korean still show
// as boxes. Add Noto Sans CJK (about 16 MB) to FONTS if members ask.
function png(svg: string): Buffer {
    const rendered = new Resvg(svg, {
        font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: "Geist" },
    });
    collectSoon();
    return rendered.render().asPng();
}

/**
 * The background every picture shares: walnut, darkened toward the text so it stays readable, a
 * warm glow behind the member and fireflies to the right; a goodbye has no fireflies and gray wood.
 */
function backdrop(height: number, glowX: number, leaving = false): string {
    const fireflies = leaving
        ? ""
        : FIREFLIES.map(
              ([x, y, r]) => `<circle cx="${x * WIDTH}" cy="${y * height}" r="${r * 3}"
                  fill="url(#firefly)"/><circle cx="${x * WIDTH}" cy="${y * height}" r="${r / 2}"
                  fill="#FFF3C4"/>`,
          ).join("");
    return `<defs>
        <linearGradient id="shade" x1="0" x2="1">
            <stop offset="0" stop-color="${DARK_WOOD}" stop-opacity=".35"/>
            <stop offset=".45" stop-color="${DARK_WOOD}" stop-opacity=".7"/>
            <stop offset="1" stop-color="${DARK_WOOD}" stop-opacity=".45"/></linearGradient>
        <radialGradient id="glow" cx="${glowX}" cy=".5" r=".5">
            <stop offset="0" stop-color="${AMBER}" stop-opacity="${leaving ? 0 : 0.25}"/>
            <stop offset="1" stop-color="${AMBER}" stop-opacity="0"/></radialGradient>
        <radialGradient id="firefly">
            <stop offset="0" stop-color="#F7D774" stop-opacity=".55"/>
            <stop offset="1" stop-color="#F7D774" stop-opacity="0"/></radialGradient>
        <filter id="gray"><feColorMatrix type="saturate" values="0"/></filter>
    </defs>
    <image href="${WALNUT}" width="${WIDTH}" height="${height}" preserveAspectRatio="xMidYMid slice"
        ${leaving ? `filter="url(#gray)"` : ""}/>
    <rect width="${WIDTH}" height="${height}" fill="url(#shade)"/>
    <rect width="${WIDTH}" height="${height}" fill="url(#glow)"/>
    ${fireflies}`;
}

/** A name or a number: heavy type. */
function value(x: number, y: number, size: number, color: string, content: string) {
    const at = `x="${x}" y="${y}" font-size="${size}"`;
    return `<text ${at} font-weight="900" fill="${color}">${content}</text>`;
}

/** A label: lighter type, spaced out. */
function label(x: number, y: number, size: number, color: string, content: string) {
    const at = `x="${x}" y="${y}" font-size="${size}" letter-spacing="${size / 5}"`;
    return `<text ${at} font-weight="600" fill="${color}">${content}</text>`;
}

/** A ring around (x, y); `share` draws only that part of it, from the top, clockwise. */
function ring(x: number, y: number, r: number, color: string, width: number, share = 1) {
    const length = 2 * Math.PI * r;
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}"
        stroke-width="${width}" stroke-linecap="round" transform="rotate(-90 ${x} ${y})"
        stroke-dasharray="${share * length} ${length}"/>`;
}

/** The member's picture in a circle, or their initial when there is none. */
function portrait(
    x: number,
    y: number,
    r: number,
    avatar: string | undefined,
    name: string,
    gray = false,
) {
    const box = `x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"`;
    const initial = xml(name.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? "?");
    const inside = avatar
        ? `<image href="${avatar}" ${box}${gray ? ` filter="url(#gray)"` : ""}/>`
        : `<rect ${box} fill="${TRACK}"${gray ? ` filter="url(#gray)"` : ""}/><text x="${x}" y="${y + r * 0.35}"
            text-anchor="middle" font-size="${r}" font-weight="900"
            fill="${gray ? MUTED : AMBER}">${initial}</text>`;
    return `<clipPath id="face"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>
        <g clip-path="url(#face)">${inside}</g>`;
}

/**
 * The picture on top of a welcome or a goodbye: the member's picture in an amber ring, the server
 * as a small label, the name large; a welcome adds the member's number, a goodbye turns gray.
 */
export function greetingImage(options: {
    avatar: string | undefined;
    name: string;
    server: string;
    number?: number;
}): Buffer {
    const { avatar, name, server, number } = options;
    const leaving = number === undefined;
    const accent = leaving ? TRACK : AMBER;
    const big = leaving
        ? ""
        : `<text x="1050" y="310" text-anchor="end" font-size="120" font-weight="900"
            fill="${AMBER}">#${number}</text>`;
    return png(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="360">
        ${backdrop(360, 0.22, leaving)}
        <g opacity=".3">${ring(240, 180, 128, accent, 2)}</g>
        ${ring(240, 180, 112, accent, 5)}
        ${portrait(240, 180, 100, avatar, name, leaving)}
        ${label(420, 130, 36, MUTED, fitted(drawableName(server, "").toUpperCase(), 20))}
        ${value(418, 208, 62, leaving ? MUTED : CREAM, fitted(name))}
        <rect x="420" y="236" width="64" height="5" rx="2.5" fill="${accent}"/>
        ${big}
    </svg>`);
}

/**
 * The /rank picture: the ring around the member's picture fills toward the next level; the place
 * on the leaderboard stands large on the right, as the member number does on a welcome. "Level"
 * and "XP" read the same in every language Nexo speaks, so they are the only words.
 */
export function rankImage(options: {
    avatar: string | undefined;
    name: string;
    level: number;
    place: number;
    totalXp: number;
    xp: number;
    needed: number;
    /** The best rod the member bought with amber; shown above the place. */
    rod?: 0 | 1 | 2;
}): Buffer {
    const { avatar, name, level, place, totalXp, xp, needed, rod } = options;
    const cup =
        rod === undefined
            ? ""
            : `<g transform="translate(974 36) scale(3.4)">${rodSvg(ROD_COLORS[rod])}</g>`;
    const stat = (x: number, name: string, shown: string, color: string) =>
        label(x, 214, 36, MUTED, name) + value(x, 280, 52, color, shown);
    return png(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="320">
        ${backdrop(320, 0.14)}
        ${ring(160, 160, 104, TRACK, 12)}
        ${ring(160, 160, 104, AMBER, 12, Math.min(1, xp / needed))}
        ${portrait(160, 160, 84, avatar, name)}
        ${value(320, 92, 50, CREAM, fitted(name))}
        ${label(322, 144, 36, MUTED, `${xp} / ${needed} XP`)}
        ${stat(322, "LEVEL", String(level), AMBER)}
        ${stat(580, "XP", String(totalXp), CREAM)}
        <text x="1050" y="280" text-anchor="end" font-size="110" font-weight="900"
            fill="${CREAM}">#${place}</text>
        ${cup}
    </svg>`);
}

/** A board with a handle and its hole, from (x0, y0) to (x1, y1), the handle reaching to `end`. */
function boardPath(x0: number, y0: number, x1: number, y1: number, end: number): string {
    const r = 26;
    const mid = (y0 + y1) / 2;
    const half = Math.min(40, (y1 - y0) / 4);
    const cap = end - half;
    return `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${mid - half}H${cap}
        A${half} ${half} 0 0 1 ${cap} ${mid + half}H${x1}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}
        H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z
        M${cap - 13} ${mid}A13 13 0 1 0 ${cap + 13} ${mid}A13 13 0 1 0 ${cap - 13} ${mid}Z`;
}

/** A cutting board seen from above: its edge below it, lit from the top left, on the table. */
function board(d: string): string {
    return `<g filter="url(#lift)"><path d="${d}" transform="translate(0 10)" fill-rule="evenodd"
            fill="#120B06"/></g>
        <g clip-path="url(#board)">
            <image href="${WALNUT}" width="${WIDTH}" height="360"
                preserveAspectRatio="xMidYMid slice"/>
            <rect width="${WIDTH}" height="360" fill="url(#light)"/>
        </g>
        <path d="${d}" fill="none" stroke="url(#rim)" stroke-width="3"/>`;
}

/**
 * The dock's rows of planks, top to bottom: where each row starts and how wide it is, and where
 * its planks butt together, staggered as on a real dock.
 */
const ROWS = [
    { y: 0, h: 66, joints: [380, 860] },
    { y: 70, h: 72, joints: [620] },
    { y: 146, h: 68, joints: [240, 760] },
    { y: 218, h: 70, joints: [470, 990] },
    { y: 292, h: 68, joints: [140, 690] },
] as const;

/** How used each plank looks, in turn: as laid, worn dark, weathered gray, newly replaced. */
const PLANK_TONES = [
    "",
    `fill="#0E0906" opacity=".4"`,
    `fill="#8A8076" opacity=".34"`,
    `fill="#E8C9A0" opacity=".24"`,
    `fill="#0E0906" opacity=".18"`,
];

/**
 * The planks of a dock across the whole picture: rows of different widths, their planks butted
 * together at staggered joints, some worn, some weathered, some new, each nailed at both ends.
 * The walnut is drawn twice, as it is and turned around a little larger, every other plank
 * showing the turned one, so neighbors differ and its crack doesn't run through every row.
 * Drawing it per plank cost 24 MB more and three times the time.
 */
function dock(): string {
    const planks = ROWS.flatMap(({ y, h, joints }) =>
        [0, ...joints].map((x0, i) => ({ x0, x1: [...joints, WIDTH + 2][i] as number, y, h })),
    );
    const box = ({ x0, x1, y, h }: (typeof planks)[number]) =>
        `x="${x0 + 2}" y="${y}" width="${x1 - x0 - 3}" height="${h}" rx="3"`;
    const clip = (id: string, turn: number) =>
        `<clipPath id="${id}">${planks
            .filter((_, n) => n % 2 === turn)
            .map((plank) => `<rect ${box(plank)}/>`)
            .join("")}</clipPath>`;
    const tones = planks
        .map((plank, n) => {
            const tone = PLANK_TONES[(n * 3) % PLANK_TONES.length];
            return tone ? `<rect ${box(plank)} ${tone}/>` : "";
        })
        .join("");
    const edges = planks
        .map((plank) => {
            const { x0, x1, y, h } = plank;
            const nails = [x0 + 16, x1 - 16]
                .flatMap((x) => [y + h * 0.3, y + h * 0.7].map((ny) => [x, ny] as const))
                .map(
                    ([x, ny]) => `<circle cx="${x}" cy="${ny}" r="3.5" fill="#0E0906"/>
                        <circle cx="${x - 1}" cy="${ny - 1}" r="1.2" fill="#7A6A5A"/>`,
                )
                .join("");
            return `<rect ${box(plank)} fill="none" stroke="#0E0906" stroke-opacity=".6"/>${nails}`;
        })
        .join("");
    return `${clip("even", 0)}${clip("odd", 1)}
        <image href="${WALNUT}" width="${WIDTH}" height="360" clip-path="url(#even)"
            preserveAspectRatio="xMidYMid slice"/>
        <g clip-path="url(#odd)"><image href="${WALNUT}" x="-420" y="-80" width="1600"
            height="493" transform="rotate(180 ${WIDTH / 2} 180)"/></g>
        ${tones}${edges}`;
}

/**
 * A caught fish, for showing it off, at a size you can see: a small one on a small board, a
 * bigger one on a long board, the biggest on the planks of the dock. The pictures come shaded,
 * with their shadow (assets/fish/cut.py), so drawing needs no filter on the fish: a filter there
 * cost 18 MB. It holds no words, so one picture per kind of fish serves every member and
 * language.
 */
export function fishImage(picture: Buffer, size: "small" | "medium" | "large"): Buffer {
    const fish = `data:image/png;base64,${picture.toString("base64")}`;
    const surfaces = {
        small: { d: boardPath(330, 70, 770, 290, 850), fish: [380, 95, 340, 170] },
        medium: { d: boardPath(40, 28, 900, 332, 1060), fish: [90, 50, 760, 260] },
        large: { d: "", fish: [30, 20, 1040, 320] },
    } as const;
    const {
        d,
        fish: [x, y, w, h],
    } = surfaces[size];
    return png(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="360">
        <defs>
            <radialGradient id="table" r=".75">
                <stop offset="0" stop-color="${TRACK}"/>
                <stop offset="1" stop-color="${DARK_WOOD}"/></radialGradient>
            <radialGradient id="light" cx=".2" cy="0" r="1.1">
                <stop offset="0" stop-color="#FFF3C4" stop-opacity=".16"/>
                <stop offset="1" stop-color="${DARK_WOOD}" stop-opacity=".45"/></radialGradient>
            <linearGradient id="rim" x2="0" y2="1">
                <stop offset="0" stop-color="#FFE7B8" stop-opacity=".45"/>
                <stop offset=".5" stop-color="#FFE7B8" stop-opacity="0"/></linearGradient>
            <clipPath id="board"><path d="${d}" clip-rule="evenodd"/></clipPath>
            <filter id="lift" x="-10%" y="-20%" width="120%" height="160%">
                <feGaussianBlur stdDeviation="10"/></filter>
        </defs>
        <rect width="${WIDTH}" height="360" fill="url(#table)"/>
        ${d ? board(d) : dock()}
        <image href="${fish}" x="${x}" y="${y}" width="${w}" height="${h}"
            preserveAspectRatio="xMidYMid meet"/>
    </svg>`);
}

/**
 * A fish as large as it fits into a square of `size` px, less `margin` on each side: a long fish
 * lies across it, head up, so it shows larger. Discord crops small pictures to a square.
 */
function fishInSquare(picture: Buffer, size: number, margin: number): string {
    // A PNG states its width and height at bytes 16 and 20.
    const [w, h] = [picture.readUInt32BE(16), picture.readUInt32BE(20)];
    const angle = w > 2 * h ? 38 : 0;
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
    const box = size - 2 * margin;
    const scale = Math.min(box / (w * cos + h * sin), box / (w * sin + h * cos));
    const [fw, fh, c] = [w * scale, h * scale, size / 2];
    return `<image href="data:image/png;base64,${picture.toString("base64")}" x="${c - fw / 2}"
        y="${c - fh / 2}" width="${fw}" height="${fh}" transform="rotate(${angle} ${c} ${c})"/>`;
}

/**
 * The small picture beside a catch: the fish as large as it fits, before a glow of Nexo's amber
 * that grows brighter the rarer it is.
 */
export function fishPreview(picture: Buffer, rarity: 0 | 1 | 2 | 3): Buffer {
    return png(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
        <defs><radialGradient id="glow" r=".5">
            <stop offset="0" stop-color="${AMBER}" stop-opacity="${0.22 + rarity * 0.12}"/>
            <stop offset="1" stop-color="${AMBER}" stop-opacity="0"/></radialGradient></defs>
        <circle cx="128" cy="128" r="128" fill="url(#glow)"/>
        ${fishInSquare(picture, 256, 4)}
    </svg>`);
}

/**
 * A fish as a 128 px emoji for the fish book; one not caught yet is its dark silhouette, so the
 * book shows what is still out there without telling what.
 */
export function fishEmoji(picture: Buffer, unknown: boolean): Buffer {
    const shadow = `<filter id="shadow"><feFlood flood-color="#4E5058"/>
        <feComposite in2="SourceAlpha" operator="in"/></filter>`;
    return png(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">
        ${unknown ? `<defs>${shadow}</defs><g filter="url(#shadow)">` : "<g>"}
        ${fishInSquare(picture, 128, 2)}</g>
    </svg>`);
}
