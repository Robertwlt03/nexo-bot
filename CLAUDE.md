<p align="center">
  <img src="assets/banner-claude.svg" alt="Working notes: how Claude works in nexo-bot." width="100%">
</p>

## Toolchain

- Node.js 26, which runs the TypeScript in `src/` directly in development (type stripping):
  imports name the `.ts` file, and only syntax that can be erased is allowed (`erasableSyntaxOnly`).
  A server runs the JavaScript `make build` makes in `dist/` (tsc rewrites the imports to `.js`).
- discord.js 14, pnpm, Biome for format and lint, Vitest for tests.
- Lines at most 100 characters (`.editorconfig`, `biome.json`).

## Commands

- `make` lists the commands in the `Makefile`; most run the pnpm script of the same name.
- Run the bot: `make dev` (restarts on changes); settings in `.env`
- On a server: `make build`, then `make start`, which runs Node without pnpm (a second process
  costs about 18 MB; the flags live in the `Makefile`). Keep memory in mind:
  the free hosting plan holds about 100 MB, and Nexo needs about 55 MB idle. The heap is capped
  at 64 MB (it uses about 24 MB); raise `--max-old-space-size` when a feature needs more, or Node
  stops with "heap out of memory". After each picture Nexo runs `gc` (exposed by `make start`),
  since resvg's memory only goes back when V8 collects; measure a change with many pictures.
- All checks: `make check` (Biome and TypeScript) and `make test` (Vitest); `make verify` adds
  the build, as CI runs it
- Fix formatting: `make format`
- Repository checks, as CI runs them: `check-pipeline` (check-pipeline.toml)

## Hard rules

- English everywhere in code and docs. What members see is in `src/texts.ts` (English) and
  `src/translations/de.ts` (German); a command shows them through `texts(interaction.locale)`.
- Commands are English for everyone: names, subcommands, options, their descriptions and choices
  come from `commandTexts`, with no translations, so nobody sees a mix of languages. What Nexo
  answers follows each member's language, `/help`'s descriptions too (`commandDescriptions`).
- One small step at a time: each command is tried on Robert's test server before the next one.
- No privileged intents unless a feature needs one, and then say which and why. Today: Server
  Members (`GuildMembers`), for welcome, goodbye and automatic roles; it is turned on in the
  Developer Portal.
- Read the docs of the versions in use (the installed typings first) before using an API; avoid
  what they mark deprecated, such as `ephemeral: true` (use `flags: MessageFlags.Ephemeral`).
- Never commit `.env` or a token.
- Discord checks only that someone has a permission, never the role order. So whenever Nexo acts
  on Discord for someone, it checks that the target (a member or a role) ranks below that
  person, as Discord's own settings would: `moderationProblem` for moderation, `autoroleProblem`
  for automatic roles. Otherwise anyone could use Nexo to reach above their own rank.

## Message design

- Nexo Wood, like the logo and the profile banner: walnut with fireflies in the pictures, cream
  for names, a warm gray for labels, and Nexo's amber (`NEXO_AMBER`) as the one accent. Every
  card has the amber edge; nothing gets its own color, and no emoji colors a message.
- Every card is a Components V2 container (`MessageFlags.IsComponentsV2`), built in
  `src/card.ts`: a heading, then the facts as a small gray uppercase label above each value
  (`facts`), then subtext (`-#`) for what matters least. No embeds: they can't hold buttons, and
  mentions in them never notify.
- Icons are Heroicons (outline) in amber, uploaded as the app's own emojis (`src/icons.ts`) and
  put in front of a heading with `icon()`. No Unicode emoji in what Nexo writes.
- A picture Nexo draws (`src/images.ts`, rendered with resvg in the Geist font, Noto Sans as
  fallback, from `assets/fonts`, on the walnut from `assets/wood`) shows data, never decoration: the
  member's picture, names, numbers and their units (Level, XP). It holds no other words, so it suits
  every language, and the text below doesn't repeat what it shows. Names go through `drawableName`,
  so emoji never show as boxes. The smallest text is 36 px, readable on a phone.
- Something Nexo can do right away is a button on the message (`customId` = `command:what`,
  handled by the command's `button`). A link is a link button, never a markdown link. A hint to a
  command that needs input is a clickable command mention (`commandMention`), never `/command` in
  code format.
- Each piece of information appears once per message: no mention above a card that mentions the
  same person, no heading that repeats the text below it, no footer that repeats a line of a list,
  no timestamp Discord shows anyway.
- Discord shows text only left-aligned; structure comes from headings, labels, dividers and a
  picture beside the text.
- Mentions never notify unless the message is meant to (the client's `allowedMentions` is
  `{ parse: [] }`); a message that should notify names exactly whom.
- An answer only the asker needs, such as `/help` or their own place, is private.

## Where things go

- Entry point: `src/main.ts`; settings: `src/config.ts`
- Commands: one file each in `src/commands/`, listed in `src/commands/index.ts`
- Answer cards: `src/card.ts`; texts: `src/texts.ts` and `src/translations/`
- Each server's settings: `src/settings.ts` (SQLite), copied daily by `src/backup.ts`; welcome and
  goodbye: `src/greeting.ts`; automatic roles: `src/autorole.ts`; tickets: `src/commands/ticket.ts`;
  moderation checks: `src/moderation.ts`; mod log: `src/modlog.ts`; posting in a server's channel:
  `src/channel.ts`; level math: `src/leveling.ts`; earning XP, level roles and level-up cards:
  `src/levelup.ts`; icons, Heroicons and Nexo's own emojis (amber, bait, fish): `src/icons.ts`;
  Nexo's drawn pictures: `src/images.ts`; fishing rules and numbers: `src/fishing.ts`, its command:
  `src/commands/fish.ts`
- Tests: `tests/`; README graphics: `assets/`; fish pictures: `assets/fish/` (credits there);
  fonts for Nexo's pictures: `assets/fonts/`
  (Geist, license in `OFL.txt`; Noto Sans for the letters Geist lacks, license in `OFL-Noto.txt`)

## Before every commit

Run `make verify` and `check-pipeline`, and add a line to `CHANGELOG.md` for anything
a member or a server admin notices.

## Git

- Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:` …).
- A release is a tag `vX.Y.Z` that matches `CHANGELOG.md` and `package.json`.

<p align="center">
  <img src="assets/banner-claude-footer.svg" alt="nexo-bot, built with Claude Code" width="480">
</p>
