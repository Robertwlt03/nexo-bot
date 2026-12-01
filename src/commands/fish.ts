import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
    ButtonBuilder,
    type ButtonInteraction,
    ButtonStyle,
    ContainerBuilder,
    InteractionContextType,
    type Locale,
    MessageFlags,
    SectionBuilder,
    SeparatorSpacingSize,
    SlashCommandBuilder,
    subtext,
    TextDisplayBuilder,
    TimestampStyles,
    time,
    userMention,
} from "discord.js";
import { CARD, card, drawn, NEXO_AMBER, PRIVATE_CARD } from "../card.ts";
import {
    AMBER_PER_RARITY,
    BAIT_MAX,
    baitNow,
    cast,
    daily,
    dayOf,
    FISH,
    type Fish,
    nextBaitAt,
    owns,
    ROD_PRICES,
    type Rod,
    SPOTS,
    STREAK_MAX,
    sizeOf,
    weekOf,
} from "../fishing.ts";
import { icon, iconButton } from "../icons.ts";
import { collectSoon, fishImage, fishPreview } from "../images.ts";
import type { Angler, Settings } from "../settings.ts";
import { en, type Texts, texts } from "../texts.ts";
import type { Command } from "./command.ts";

const PICTURES = fileURLToPath(new URL("../../assets/fish/", import.meta.url));

/** A fish as Raver drew it, shaded: a transparent PNG about 640 px wide. */
function fishPicture(fish: Fish): Buffer {
    return readFileSync(join(PICTURES, `${fish.id}.png`));
}

// Each picture of a fish is drawn once per kind and then sent as it is: sending takes 0.02 ms and
// no memory, drawing up to 50 ms and several MB. The folder is emptied once per start, so a
// changed drawing shows and restarts don't pile up files.
const DRAWN = join(tmpdir(), "nexo-fish");
let emptied = false;
function drawnOnce(name: string, draw: () => Buffer): Buffer {
    if (!emptied) {
        rmSync(DRAWN, { recursive: true, force: true });
        mkdirSync(DRAWN, { recursive: true });
        emptied = true;
    }
    const path = join(DRAWN, name);
    if (existsSync(path)) return readFileSync(path);
    const png = draw();
    writeFileSync(path, png);
    return png;
}

/** The fish lying where its size fits, for showing it in the channel. */
const fishOnWood = (fish: Fish) =>
    drawnOnce(`${fish.id}.png`, () => fishImage(fishPicture(fish), sizeOf(fish)));

/** The small square picture beside a catch on the member's card. */
const fishTile = (fish: Fish) =>
    drawnOnce(`${fish.id}-tile.png`, () => fishPreview(fishPicture(fish), fish.rarity));

/** A newcomer's state: full bait, nothing else; saved with their first cast. */
function newAngler(now: number): Angler {
    return { amber: 0, bait: BAIT_MAX, baitAt: now, streak: 0, lastDay: -1, rods: 0 };
}

/** A weight as the member's language writes it: 4.2 or 4,2. */
function kg(locale: Locale, value: number): string {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}

/** A bar of `filled` of `max` steps, such as bait or days of a streak; ▰▰▱ until synced. */
const bar = (filled: number, max: number) =>
    (icon("step_full").trim() || "▰").repeat(filled) +
    (icon("step_empty").trim() || "▱").repeat(max - filled);

/** A rarity as stars, one for common up to four for legendary, then its name. */
const stars = (t: Texts, rarity: Fish["rarity"]) =>
    `${"★".repeat(rarity + 1)}${"☆".repeat(3 - rarity)} ${t.rarityNames[rarity]}`;

/** Amber with its icon: the gem, or ◆ before the icons are synced. */
const amber = (amount: number | string) => `${icon("amber_stone") || "◆ "}**${amount}**`;

/** What the member has, at the foot of every card: bait as a bar and amber, then when the next
 * bait grows back. */
function status(t: Texts, angler: Angler, now: number): string {
    const { bait, at } = baitNow(angler.bait, angler.baitAt, now);
    const next = nextBaitAt(bait, at);
    const line = `${icon("bait")}${bar(bait, BAIT_MAX)}   ·   ${amber(angler.amber)}`;
    if (!next) return line;
    const when = time(Math.ceil(next / 1000), TimestampStyles.RelativeTime);
    return `${line}\n${subtext(t.fishNextBait(when))}`;
}

/** The top of a card: its text, with a picture beside it when there is one. */
function top(text: string, picture?: string) {
    const display = new TextDisplayBuilder().setContent(text);
    if (!picture) return (shown: ContainerBuilder) => shown.addTextDisplayComponents(display);
    const section = new SectionBuilder()
        .addTextDisplayComponents(display)
        .setThumbnailAccessory((thumbnail) => thumbnail.setURL(picture));
    return (shown: ContainerBuilder) => shown.addSectionComponents(section);
}

/** A fish's name, stars and weight, as the top of a card says it. */
function catchText(t: Texts, label: string, fish: Fish, weight: string, reward?: number) {
    const gain = reward === undefined ? "" : `   ·   ${amber(`+${reward}`)}`;
    return `${subtext(label.toUpperCase())}\n## ${t.fishNames[fish.id]}\n${stars(t, fish.rarity)}

**${weight} kg**${gain}`;
}

/**
 * The member's private fishing card: on top what this card is about, then at the foot what they
 * have, and the buttons to cast at the shore or on the sea, open the fish book or the shop.
 * `extra` adds a row of buttons, such as for sharing a catch.
 */
function fishingCard(
    t: Texts,
    angler: Angler,
    now: number,
    body: (shown: ContainerBuilder) => unknown,
    extra: ButtonBuilder[] = [],
): ContainerBuilder {
    const hasBait = baitNow(angler.bait, angler.baitAt, now).bait > 0;
    const shore = new ButtonBuilder()
        .setCustomId("fish:cast:shore")
        .setLabel(t.fishSpots.shore)
        .setStyle(ButtonStyle.Primary)
        .setDisabled(!hasBait);
    const sea = new ButtonBuilder()
        .setCustomId("fish:cast:sea")
        .setLabel(t.fishSpots.sea)
        .setStyle(ButtonStyle.Primary)
        .setDisabled(!hasBait);
    const book = new ButtonBuilder()
        .setCustomId("fish:book")
        .setLabel(t.fishBookButton)
        .setStyle(ButtonStyle.Secondary);
    const shop = new ButtonBuilder()
        .setCustomId("fish:shop")
        .setLabel(t.fishShopButton)
        .setStyle(ButtonStyle.Secondary);
    const shown = new ContainerBuilder().setAccentColor(NEXO_AMBER);
    body(shown);
    shown
        .addSeparatorComponents((line) => line.setSpacing(SeparatorSpacingSize.Large))
        .addTextDisplayComponents((display) => display.setContent(status(t, angler, now)))
        .addSeparatorComponents((gap) => gap.setDivider(false))
        .addActionRowComponents((row) =>
            row.addComponents(
                iconButton(shore, "shore"),
                iconButton(sea, "sea"),
                iconButton(book, "book"),
                iconButton(shop, "shop"),
            ),
        );
    if (extra.length > 0) shown.addActionRowComponents((row) => row.addComponents(...extra));
    return shown;
}

/**
 * The fish book: per spot a bar of how many kinds the member caught, then every kind as its
 * picture, or as its silhouette while still uncaught.
 */
function book(t: Texts, caught: Map<string, number>) {
    return (shown: ContainerBuilder) => {
        shown.addTextDisplayComponents((display) =>
            display.setContent(`## ${icon("book")}${t.fishBookButton}`),
        );
        for (const spot of SPOTS) {
            shown.addSeparatorComponents((gap) => gap.setDivider(false));
            const fish = FISH.filter((one) => one.spot === spot);
            const found = fish.filter(({ id }) => caught.has(id)).length;
            const pictures = fish.map((one) => {
                const n = FISH.indexOf(one);
                return caught.has(one.id) ? icon(`fish_${one.id}`) : icon(`unknown_${n}`);
            });
            // In a heading, Discord draws emojis at the heading's size: large enough to tell
            // the fish apart, where text size shows specks.
            const rows = [pictures.slice(0, 5), pictures.slice(5)]
                .map((row) => `# ${row.join("")}`)
                .join("\n");
            const progress = `${bar(found, fish.length)} ${found}/${fish.length}`;
            const head = `### ${t.fishSpots[spot]}   ${progress}`;
            shown.addTextDisplayComponents((display) => display.setContent(`${head}\n${rows}`));
        }
    };
}

/** The shop: each rod with its price and a button that buys it, says it's yours or how
 * much amber is still missing. */
function shop(t: Texts, angler: Angler, bought?: string) {
    return (shown: ContainerBuilder) => {
        const hint = bought ? `**${bought}**` : subtext(t.fishShopHint);
        shown.addTextDisplayComponents((display) =>
            display.setContent(`## ${icon("shop")}${t.fishShopButton}\n${hint}`),
        );
        ROD_PRICES.forEach((price, rod) => {
            const owned = owns(angler.rods, rod);
            const missing = price - angler.amber;
            const buy = new ButtonBuilder()
                .setCustomId(`fish:buy:${rod}`)
                .setStyle(owned ? ButtonStyle.Secondary : ButtonStyle.Success)
                .setLabel(owned ? t.fishOwned : t.fishBuy)
                .setDisabled(owned || missing > 0);
            const left = !owned && missing > 0 ? ` · ${t.fishMissing(missing)}` : "";
            const text = `${icon(`rod${rod as Rod}`)}**${t.rodNames[rod as Rod]}**
${amber(price)}${left}`;
            shown.addSeparatorComponents((gap) => gap.setDivider(false));
            shown.addSectionComponents((section) =>
                section
                    .addTextDisplayComponents((display) => display.setContent(text))
                    .setButtonAccessory(buy),
            );
        });
    };
}

/** One cast at `spot`: takes a bait, rolls the catch, adds the daily bonus, and keeps it all. */
function castAt(
    interaction: ButtonInteraction<"cached">,
    settings: Settings,
    spot: (typeof SPOTS)[number],
) {
    const t = texts(interaction.locale);
    const { guildId, user } = interaction;
    const now = Date.now();
    const before = settings.angler(guildId, user.id);
    const angler = before ?? newAngler(now);
    const { bait, at } = baitNow(angler.bait, angler.baitAt, now);
    if (bait === 0) {
        return interaction.update({
            components: [
                fishingCard(
                    t,
                    angler,
                    now,
                    top(`## ${t.fishNoBaitTitle}\n${subtext(t.fishNoBait)}`),
                ),
            ],
            files: [],
            attachments: [],
        });
    }
    // Everything from reading the member's state to saving it runs without waiting, so two
    // quick clicks are counted one after the other and never spend the same bait twice.
    const caught = cast(spot, before === undefined);
    const today = dayOf(now);
    const bonus = daily(angler.streak, before?.lastDay, today);
    const earned = (caught ? AMBER_PER_RARITY[caught.fish.rarity] : 0) + (bonus?.bonus ?? 0);
    const after: Angler = {
        ...angler,
        amber: angler.amber + earned,
        bait: bait - 1,
        baitAt: at,
        streak: bonus?.streak ?? angler.streak,
        lastDay: today,
    };
    settings.saveAngler(guildId, user.id, after);
    if (caught) settings.addCatch(guildId, user.id, caught.fish.id);
    settings.addToWeek(guildId, weekOf(now), earned, 0);

    const weight = caught && kg(interaction.locale, caught.kg);
    const lines = [
        caught
            ? catchText(
                  t,
                  t.fishCaughtLabel,
                  caught.fish,
                  weight as string,
                  AMBER_PER_RARITY[caught.fish.rarity],
              )
            : `## ${t.fishNothingTitle}\n${subtext(t.fishNothing)}`,
        ...(bonus
            ? [subtext(`${t.fishDaily(bonus.bonus)} · ${bar(bonus.streak, STREAK_MAX)}`)]
            : []),
        ...(before ? [] : [subtext(t.fishFirst)]),
    ];
    // Any catch can be shown to the channel, at the member's click; the button carries what.
    const share = caught
        ? [
              iconButton(
                  new ButtonBuilder()
                      .setCustomId(`fish:share:${caught.fish.id}:${Math.round(caught.kg * 10)}`)
                      .setLabel(t.fishShareButton)
                      .setStyle(ButtonStyle.Success),
                  "send_white",
              ),
          ]
        : [];
    const picture = caught && drawn("fish.png", fishTile(caught.fish));
    return interaction.update({
        components: [fishingCard(t, after, now, top(lines.join("\n\n"), picture?.url), share)],
        files: picture ? [picture.file] : [],
        attachments: [],
    });
}

/** /fish: cast at the shore or on the open sea, collect fish, earn amber, buy rods. */
export const fish: Command = {
    data: new SlashCommandBuilder()
        .setName("fish")
        .setDescription(en.commandDescriptions.fish)
        .setContexts(InteractionContextType.Guild),

    run(interaction, { settings }) {
        const t = texts(interaction.locale);
        if (!interaction.inCachedGuild()) {
            return interaction.reply({ content: t.serverOnly, flags: MessageFlags.Ephemeral });
        }
        const now = Date.now();
        const angler = settings.angler(interaction.guildId, interaction.user.id);
        const text = `## ${icon("games")}${t.fishTitle}\n${angler ? t.fishPick : t.fishWelcome}`;
        // Only for the member: casting in a channel everyone reads would drown the talk there.
        return interaction.reply({
            components: [fishingCard(t, angler ?? newAngler(now), now, top(text))],
            flags: PRIVATE_CARD,
        });
    },

    // The card is private, so only the member who opened it clicks its buttons.
    async button(interaction, { settings }, what) {
        const t = texts(interaction.locale);
        if (!interaction.inCachedGuild()) {
            return interaction.reply({ content: t.serverOnly, flags: MessageFlags.Ephemeral });
        }
        const { guildId, user } = interaction;
        const [action, arg, kgTenths] = what.split(":");
        const now = Date.now();
        const angler = settings.angler(guildId, user.id) ?? newAngler(now);
        const answer = (body: (shown: ContainerBuilder) => unknown) =>
            interaction.update({
                components: [fishingCard(t, angler, now, body)],
                files: [],
                attachments: [],
            });
        const pick = top(`## ${icon("games")}${t.fishTitle}\n${t.fishPick}`);
        switch (action) {
            case "cast": {
                const spot = SPOTS.find((one) => one === arg);
                return spot ? castAt(interaction, settings, spot) : answer(pick);
            }
            case "book":
                return answer(book(t, settings.catches(guildId, user.id)));
            case "shop":
                return answer(shop(t, angler));
            case "buy": {
                const rod = Number(arg) as Rod;
                const price = ROD_PRICES[rod];
                if (price === undefined || owns(angler.rods, rod) || angler.amber < price) {
                    return answer(shop(t, angler));
                }
                angler.amber -= price;
                angler.rods |= 1 << rod;
                settings.saveAngler(guildId, user.id, angler);
                settings.addToWeek(guildId, weekOf(now), 0, price);
                return answer(shop(t, angler, t.rodBought(t.rodNames[rod])));
            }
            case "share": {
                // Only a fish the member really caught, and only once from this card.
                const shown = FISH.find(({ id }) => id === arg);
                if (!shown || !settings.catches(guildId, user.id).has(shown.id)) {
                    return answer(pick);
                }
                const facts = [
                    t.fishNames[shown.id],
                    kg(interaction.locale, Number(kgTenths ?? 0) / 10),
                    t.rarityNames[shown.rarity],
                ] as const;
                // The member's card keeps the catch and its picture; only the button goes.
                const preview = drawn("fish.png", fishTile(shown));
                const label = t.fishSharedLabel;
                await interaction.update({
                    components: [
                        fishingCard(
                            t,
                            angler,
                            now,
                            top(catchText(t, label, shown, facts[1]), preview.url),
                        ),
                    ],
                    files: [preview.file],
                    attachments: [],
                });
                const picture = drawn("catch.png", fishOnWood(shown));
                const text = t.fishShow(userMention(user.id), ...facts);
                await interaction.followUp({
                    components: [card(null, text, { top: picture.url })],
                    files: [picture.file],
                    flags: CARD,
                });
                return collectSoon();
            }
            default:
                return answer(pick);
        }
    },
};
