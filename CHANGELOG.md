<p align="center">
  <img src="assets/banner-changelog.svg" alt="Changelog: every release of nexo-bot, newest first." width="100%">
</p>

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Removed

- `/ticket` and everything behind it: the panel, the ticket card with its close button, and the
  two tables that kept open tickets and panels, which Nexo now drops when it starts. Nexo has 20
  commands. Ticket threads already open stay in Discord as ordinary private threads; their
  buttons and the panel's now only answer that the command is gone, so delete the panel message.

## [0.1.0] - 2026-12-01

### Added

- The bot itself, rebuilt from scratch on Node.js 26 and discord.js 14, with its first slash
  commands: `/ping`, `/info` and `/help`, which answer in German or English.
- `/serverinfo`, `/userinfo` and `/avatar`: the server, a member and a member's profile picture.
- `/welcome`: a welcome card for new members in a channel, with the placeholders `{user}`,
  `{username}`, `{server}` and `{membercount}`. Needs the Server Members Intent.
- `/goodbye`: the same card when someone leaves, for every member, also those who joined before
  the bot started.
- `/autorole`: roles that new members get on joining. Nexo checks each role when it is added and
  names what stands in the way: @everyone, a role of an integration, a role not below the
  asker's own, Manage Roles, or a role above Nexo's own.
- Level and XP: 15 to 25 XP per message, at most every 20 seconds, a level-up card, `/rank` and
  `/leaderboard`.
- Moderation: `/warn`, `/warnings` and `/unwarn`, `/timeout` and `/untimeout`, `/kick`, `/ban` and
  `/unban`. Nexo refuses to act on the moderator, itself, the owner or anyone who ranks as high
  as the moderator, and writes the moderator's name into the audit log with the reason.
- `/modlog`: a channel where Nexo posts a card for every moderation command: the action, the
  member with their ID, the moderator, the reason, and the end of a timeout or a warning's
  number. Nexo answers the moderator first; if the card can't be posted, a private follow-up
  says why. A public log channel gets a note when it is set up.
- The mod log also shows kicks, bans, lifted bans and timeouts made in Discord itself, read from
  the audit log, in the language of whoever set up the mod log. Needs View Audit Log;
  `/modlog setup` says so when it is missing.
- `/ticket setup`: a card with a button that opens a ticket, a private thread only the member,
  the team (an optional role) and those who may manage threads see. One open ticket per member;
  a close button locks the thread. Setup names the permissions Nexo still lacks in the channel.
- `/fish`, a quiet fishing game: cast at the shore or on the open sea, 20 fish by Duane Raver
  to collect in a fish book, amber for each catch and a daily bonus, and bamboo, carbon and golden
  rods that show on the `/rank` picture. It plays privately on one card built like a game:
  the catch with its stars on top, bait and amber as bars at the foot, the fish book as a grid of
  fish and silhouettes, the shop with a buy button per rod. Any catch can be shown to the
  channel, lying on a small board, a long board or the dock, by its size.
- Nexo copies its database once a day into `backups/` beside it and keeps the last seven.

[Unreleased]: https://github.com/Robertwlt03/nexo-bot/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Robertwlt03/nexo-bot/releases/tag/v0.1.0

<p align="center">
  <img src="assets/banner-footer.svg" alt="nexo-bot, free and open source by Robert Walter" width="480">
</p>
