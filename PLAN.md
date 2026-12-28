# South Sudan guild loot app: implementation plan

A small web app for our WoW Forever guild, South Sudan. The project is called `south-sudan`. Officers paste the RCLootCouncil history after a 20-man raid. Members log in with Discord and see who got what, for what reason, and who else wanted it.

**For Claude Code:** work one phase at a time, in order. Stop at the end of each phase, show that its "Done when" list passes, and wait for a go-ahead. Check current library docs before writing integration code instead of relying on memory. Don't build anything listed under "Later" or "Not planned".

## 1. Scope

**In the first release**

- Discord login, with access based on server roles
- Import from RCLootCouncil, with a preview before saving
- Loot table grouped by date, and pages per player and item
- "Who else wanted it" accordion on each award
- Response settings, so differently named buttons count as the same thing
- Linking alts to a player
- Simple attendance, ticked off during import
- Item icons and tooltips from Wowhead

**Only 20-man raids and larger.** 10-man loot is decided on the spot, so it's left out by default. The two weekly 20-mans share one pool of people, who mix and bring alts. There are **no raid groups, rosters or separate raid pages**. Loot is simply grouped by date.

**Later** (section 11): Blizzard API pictures, wishlists, Discord posts

**Not planned:** a calculated loot score, raid signups, guild bank

## 2. Stack

| Part            | Choice                                                              |
| --------------- | ------------------------------------------------------------------- |
| App             | TanStack Start, TanStack Query, TanStack Table, TypeScript strict   |
| UI              | shadcn/ui, Tailwind                                                 |
| Database        | Postgres on Neon, Drizzle, drizzle-kit migrations                   |
| Validation      | Zod for imports, forms, server function inputs and env vars         |
| Login           | Better Auth, Discord provider                                       |
| Item icons      | Wowhead tooltip script. No API key                                  |
| Tests           | Vitest                                                              |
| Lint and format | Ultracite with Oxlint and Oxfmt, type-aware                         |
| Package manager | Bun. Node.js stays the runtime on Vercel                            |
| Hosting         | Vercel (Nitro plugin), functions and database in the same EU region |

Use standard Postgres features only, so the app can move to a self-hosted Docker setup later. Multi-row imports need real transactions, so pick a Neon driver that supports interactive transactions.

### Starting point

The project was created with the TanStack CLI (Vercel, shadcn, Table, Query, Drizzle, Neon and Better Auth add-ons). **Keep its structure and don't scaffold it again.** Remove demo code that isn't needed.

### Linting

Run this once the project has its dependencies. The command was tested with Ultracite 8.4.2:

```sh
bunx ultracite@latest init --yes --pm bun --linter oxlint --type-aware \
  --frameworks react tanstack drizzle vitest \
  --agents claude --hooks claude --integrations lefthook
```

It creates `oxlint.config.ts`, `oxfmt.config.ts` and `lefthook.yml`, adds its rules to `AGENTS.md`, and sets up a Claude Code hook that runs the fixer after each edit. It also adds the `check` and `fix` scripts.

- The hook covers formatting and safe fixes. Still run `bun run check` before calling a phase done.
- Create `CLAUDE.md` with the line `@AGENTS.md`, plus a pointer to this plan.
- Ignore the Drizzle migrations folder and `fixtures/` in both config files. Generated files such as `routeTree.gen.ts` are already ignored.
- Development happens on Windows and Oxfmt writes LF line endings, so add `.gitattributes` with `* text=auto eol=lf`.
- The generated starter code doesn't pass the strict rules yet. Fix or remove it in phase 1.
- Run tests with `bunx vitest run`. Plain `bun test` starts Bun's own test runner instead.
- Run `bun run check`, the type check and the tests in CI.
- Fix the code instead of disabling a rule. If a rule really doesn't fit, ask first.

## 3. In-game setup

**Everyone who acts as master looter** should do this before the next raid:

1. Use the **same buttons**. The sample shows one master looter with our names and one with the addon's defaults. Share settings through `/rc profile` or `/rc sync`.
2. Suggested set, in this order: `SUPER BIS`, `Mob type BIS`, `Upgrade`, `Offspec`, `Disenchant`. Set the **button text and the response text** for each one. They're separate fields, and the export contains the response text.
3. `/rc config` → Loot History: turn on **Send Session Responses** (off by default). Contender data can't be recovered for past raids.
4. Keep **Enable Loot History** and **Send History** on. The person who exports needs **Save Session Responses** on (on by default).

After a raid: `/rc history` → **Player Export (new)** → Export → copy everything → paste into the app.

## 4. What the export contains

Based on the RCLootCouncil 3.26.4 source and a real JSON export from our guild (108 awards, 16 to 28 Dec 2026). A real Player Export hasn't been tested yet.

### Two accepted formats

Detect the format from the first character. Both use the same `id`, so they can be mixed.

|                             | Player Export (new), starts with `^1` | JSON, starts with `[`                  |
| --------------------------- | ------------------------------------- | -------------------------------------- |
| Who else wanted the item    | Yes                                   | **No**                                 |
| Instance and difficulty IDs | Yes                                   | No                                     |
| Replaced gear               | Item link with ID                     | Name only, such as `[Timbermaw Tunic]` |
| Armour type and slot        | No                                    | `subType`, `equipLoc` (localised text) |
| In-game filters             | Ignored, always full history          | Applied                                |

Recommend Player Export in the UI. JSON works for older raids. **Importing one format must never blank out data that came from the other**, so only compare and write fields the current format provides.

### What we learned from the sample

| Finding                                                                                                                                                                       | What the app does                                                               |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Two button sets, used by different master looters. Number 2 is `Mob type BIS` in one and `Offspec/Greed` in the other                                                         | Never treat a button number as having one fixed meaning (section 7)             |
| Disenchant is a normal button, not an award reason (`isAwardReason` is false on all 108)                                                                                      | Exclude by category, not by that flag                                           |
| 13 of 80 awards from the larger raids were disenchants                                                                                                                        | Leave them out of player totals, visible to officers only                       |
| Four awards say only `Response`, a placeholder. The addon sometimes loses the name                                                                                            | Use the number and that date's own labels                                       |
| Some winners had pressed Pass (`PASS`) or nothing (`WAIT`)                                                                                                                    | Category "No request", not counted, badge for officers to review                |
| **Boss is unreliable.** Loot is often handed out in one batch, so items land under the last boss. 11 items appear under more than one boss, and one "boss" is a player's name | Show it as "recorded boss" on details only. No boss filter, no grouping by boss |
| Hyjal Summit and Onyxia were run back to back on 27 Dec                                                                                                                       | Group by date, whatever the instance                                            |
| A 3-hour gap within one Hyjal raid on 16 Dec                                                                                                                                  | Never split a date because of a time gap                                        |
| Votes are 0 on every award                                                                                                                                                    | Hide votes when an award has none                                               |
| One player got the same item twice in one night, both as main spec                                                                                                            | Warn in the preview. Skip the warning for Disenchant and No request             |
| `date` and `time` are Prague time, rounded to the minute and up to 2 minutes off                                                                                              | Use the timestamp in `id`                                                       |
| Tier tokens, patterns and quest items have no slot                                                                                                                            | Slot is optional. Label tokens "Token"                                          |

### Fields per award

| Field                            | Notes                                                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `id`                             | `"<unix seconds>-<counter>"`. Unique key **and** the reliable timestamp                              |
| `player`, `class`                | "Firstname Surname", no realm. Class like `WARRIOR`                                                  |
| `itemID`, `itemName`             | JSON only. In Player Export, read them from `lootWon`: `Hitem:(\d+)` and `\|h[...]\|h`               |
| `response`, `responseID`         | Text and number at the time. The number can also be `PASS` or `WAIT`                                 |
| `isAwardReason`                  | String `"false"` in JSON, boolean in Player Export. Award reasons use separate numbering             |
| `typeCode`                       | Player Export only. Which button set for the item type. Missing means `default`                      |
| `instance`                       | "name-difficulty", such as `Hyjal Summit-20 Player`                                                  |
| `mapID`, `difficultyID`          | Player Export only                                                                                   |
| `boss`, `votes`, `note`, `owner` | `owner` is who looted the item, in the sample always the master looter. An empty note can be `false` |
| `sessionResponses`               | Player Export only, optional: `Map<playerName, {ilvl, roll, class, response, votes, note}>`          |

About `sessionResponses`:

- It includes the winner, but only with `ilvl` and `roll`. Skip the winner when listing contenders.
- People who passed or didn't answer are not included.
- `response` is only a number. See section 7.
- Field present with only the winner in it: recorded, and nobody else asked. Field missing: not recorded. Save this as `contenders_recorded`.

Names: trim, normalise to Unicode NFC, match case-insensitively, keep accents (the sample has one).

### Decoding Player Export

AceSerializer-3.0 text, from `^1` to `^^`. Write the decoder as a pure TypeScript module that runs in both the browser and Node.

1. Replace every `||` with `|`. The addon doubles pipes on export. Input with single pipes must also work.
2. Remove control characters and spaces. Real spaces are stored as `` ~` ``.
3. Split into tokens: `^`, one type character, then data up to the next `^`.

| Token       | Meaning                          |
| ----------- | -------------------------------- |
| `^S`        | String                           |
| `^N`        | Number (may be a decimal)        |
| `^F` + `^f` | Float: mantissa × 2^exponent     |
| `^B` / `^b` | true / false                     |
| `^Z`        | nil                              |
| `^T` … `^t` | Table: alternating key and value |

String escapes: `~z` = char 30, `~{` = char 127, `~|` = `~`, `~}` = `^`. Any other `~X` = the character with code X − 64.

The result is `Map<playerName, entries[]>`. Lua arrays arrive as tables with keys 1, 2, 3. Decode tables to `Map`, never to plain objects with untrusted keys. Reject input that lacks `^1`, ends early, or has unknown tokens, with a clear message such as "The export looks cut off. Copy it again."

### Import flow

1. Officer pastes the text. **Decode in the browser**, because the full history grows every raid and Vercel limits request bodies to 4.5 MB by default.
2. Drop 10-man instances by default, using the size in the instance text. Say how many were skipped, with a switch to include them.
3. Group awards by date (section 6) with a checkbox each, so pugs can be left out. Remember ignored awards.
4. Compare with the database by `id`. Preview: new, changed, unchanged, missing, unknown names, warnings.
5. Officer ticks attendance and confirms. Send only new and changed rows, in batches of about 200.
6. The server checks the officer role, validates every row with Zod and upserts. Record the import and who did it.

**Missing entries.** When an item is re-awarded, the addon deletes the old entry and creates one with a new `id`. Only look for missing rows on dates included in this import. For JSON, limit that to the date and time range of the pasted data, because it may be filtered.

- Same date and item, old `id` gone and a new one present: label "Looks like a re-award", ticked for removal.
- Anything else missing: listed but **not** ticked, since that officer may have missed part of the night.
- Removal is a soft delete that can be undone.

If an existing `id` arrives with a different item, treat it as a conflict and show it. Don't overwrite silently.

## 5. Data model

| Table                 | Main columns                                                                                                                                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Better Auth tables    | Generated by its CLI                                                                                                                                                                                                                   |
| `players`             | id, display_name, main_character_id                                                                                                                                                                                                    |
| `characters`          | id, player_id, name, name_key (unique), class                                                                                                                                                                                          |
| `instances`           | id, name, size, map_id, difficulty_id, unique on (name, size)                                                                                                                                                                          |
| `raids`               | id, raid_date (unique)                                                                                                                                                                                                                 |
| `attendance`          | raid_id, character_id, status (present / bench), unique on (raid_id, character_id)                                                                                                                                                     |
| `items`               | item_id (primary key), name, sub_type, equip_loc                                                                                                                                                                                       |
| `awards`              | id, source_id (unique), raid_id, instance_id, character_id, item_id, recorded_boss, awarded_at, raw_response, response_id, is_award_reason, type_code, looted_by, votes, note, contenders_recorded, replaced_1, replaced_2, deleted_at |
| `award_contenders`    | award_id, character_id, raw_response_id, ilvl, roll, votes, note, unique on (award_id, character_id)                                                                                                                                   |
| `award_overrides`     | award_id (unique), category_id, excluded, reason, updated_by                                                                                                                                                                           |
| `ignored_awards`      | source_id                                                                                                                                                                                                                              |
| `response_categories` | id, name, color, sort_order, counts_as_loot, visible_to (members / officers)                                                                                                                                                           |
| `response_names`      | id, category_id, name, name_key (unique)                                                                                                                                                                                               |
| `button_labels`       | raid_id, looted_by, type_code, response_id, label, source (detected / manual)                                                                                                                                                          |
| `imports`             | id, created_by, created_at, format, counts, status                                                                                                                                                                                     |
| `audit_log`           | actor, action, entity, before, after, at                                                                                                                                                                                               |

Rules:

- `awarded_at` comes from the number in `id`, stored as `timestamptz`.
- `raid_date` uses Europe/Prague with a 06:00 cutoff, so a night past midnight stays one date.
- **Raw values are never edited.** Officer corrections go into `award_overrides`, so re-importing can't undo them.
- A new character gets its own player automatically. Create characters for contenders too.

## 6. Dates, alts and attendance

### Dates

A "raid" is only a date. Everything looted that night belongs to it, whatever the instance: 27 Dec covers both Hyjal Summit and Onyxia. There's no splitting, naming or merging. If the date already exists, an import adds to it.

The date exists for two reasons: headings in the loot table, and attendance.

### Alts

Officers link characters to one player in **Settings → Players** and choose a main. Never link automatically, but similar surnames or first names may be suggested.

- The overview has one row per **player**, expandable to characters.
- Counts are shown per character as well, since gear on an alt doesn't gear the main.
- Linking and unlinking changes only the grouping, never the awards.

### Attendance

One checklist per date, filled in during import and editable later.

- List everyone from the last four dates, plus anyone who appears in this date's awards.
- Pre-tick winners and contenders. **Everyone else needs a manual tick**: the export doesn't include people who passed on everything.
- Two statuses: present or bench. Both count as attended.
- Add missing people by pasting names, one per line.
- Show **raids attended** (dates), not a percentage. With two raids a week and changing line-ups, there's no fair "should have attended" number.
- Count per player: if someone brings a main and an alt on the same date, that counts once.
- A date without a checklist shows "Not recorded". Leave it out of per-raid figures.
- Re-importing never overwrites a saved checklist.

## 7. Response settings

The app has its own fixed set of values. Each one lists the RCLootCouncil button names it accepts.

### Config

`src/config/responses.ts`:

```ts
// App value -> names accepted from RCLootCouncil.
// Case and extra spaces are ignored, so "SUPER BIS" matches "Super BiS".
export const responses = {
  BiS: ['BiS', 'Super BiS', 'Mainspec/Need'],
  'Mob Type BiS': ['Mob Type BiS'],
  Upgrade: ['Upgrade', 'Minor Upgrade'],
  OS: ['OS', 'Offspec', 'Offspec/Greed', 'Button4'],
  Disenchant: ['Disenchant', 'DE', 'Button5'],
} as const

// Only for values that differ from the default:
// counts as loot, visible to members.
export const responseOptions = {
  Disenchant: { countsAsLoot: false, visibleTo: 'officers' },
}
```

This file only fills an empty database. After that, **admins and officers edit everything in the app** under **Settings → Responses**, and no deploy is needed. Later changes to the file must not overwrite what was set in the app.

- One card per app value, with its accepted names as removable tags and a box to add more
- Add a new app value, or merge two
- Per value: name, colour, order, "Counts as loot", and "Visible to: members / officers"
- A list of **unknown names** found in imports, each with a count and a dropdown to assign it

Rules:

- A name can belong to only one app value. Moving it asks for confirmation.
- Before saving, show the effect, such as "9 awards change from Unknown to OS".
- An app value that's still in use can't be deleted, only merged into another one.
- If someone else saved changes in the meantime, show that instead of overwriting them.
- Every change goes into the audit log with who, when, and the old and new value.
- Only an admin can reset everything to the defaults in the file.
- Work out the app value when reading, not when importing, so a change instantly fixes all old loot.
- An officer's correction on a single award beats the config.
- Unknown names never block an import. The award shows the raw name with an "Unknown" badge.

### Disenchant

- Officers only by default, and never part of anyone's totals.
- Officers get a "Show disenchants" switch, off by default.
- To show it to everyone, change "Visible to" in settings.
- Members' responses must not contain hidden awards at all, and contenders who chose a hidden value are left out too. Filter on the server.

### When the winner didn't press a button

`PASS`, `WAIT` and other statuses become a built-in value, **No request**: officers only, not counted, with a badge for review. An officer can set the right value on that award, and it then appears for everyone.

### Numbers without a name

Contenders are saved only as a button number, and the addon sometimes stores just `Response` for a winner. In both cases:

1. Look at awards from the **same date with the same looter** and `type_code`. If a winner used that number and has a real name, use that name.
2. Otherwise use the closest date with the same looter.
3. Otherwise show "Button 2 (unknown)" and list it in settings for an officer to name.

Never borrow a name from a different looter, because number 2 is `Mob type BIS` for one and `Offspec/Greed` for the other. Ignore award reasons and placeholders when learning names. Save results in `button_labels`; a manual entry beats a detected one.

## 8. Access

|                                                                     | Member       | Officer              | Admin                |
| ------------------------------------------------------------------- | ------------ | -------------------- | -------------------- |
| Loot, reasons, player and item pages                                | Yes          | Yes                  | Yes                  |
| Disenchant and No request awards                                    | No (setting) | Yes, behind a switch | Yes, behind a switch |
| Who else wanted it: name, category, item level, roll                | Yes          | Yes                  | Yes                  |
| Attendance                                                          | Yes          | Yes                  | Yes                  |
| Notes and votes, for winners and contenders                         | **Never**    | Yes                  | Yes                  |
| Import, attendance edits, corrections, alts, audit log              | No           | Yes                  | Yes                  |
| **Response settings and visibility**                                | No           | **Yes**              | **Yes**              |
| Undo a whole import, delete permanently, reset settings to defaults | No           | No                   | Yes                  |

- **Admin** is set by Discord user ID in `DISCORD_ADMIN_USER_IDS`, not by a role. A role change on Discord can't lock the admin out, and nobody can become admin through a role.
- Discord scopes: `identify`, `guilds.members.read`. No bot.
- Role check: `GET /users/@me/guilds/{guildId}/member` with the user's token, which returns role IDs. Match IDs, not names.
- Cache roles for 5 minutes. If Discord is down, keep read access for up to 1 hour on the last known role, and block all writes.
- Someone with none of these sees a "no access" page.
- Discord can return no email for some accounts. Handle that in Better Auth's profile mapping.
- **Every server function checks access itself.** Hiding a button isn't protection.
- Members' responses must not contain votes or notes at all. Use separate query shapes per role, and check the server-rendered page data as well.
- A setting `contenders_visible_to` (members / officers), default members, enforced on the server.

Env vars, validated with Zod at startup: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_GUILD_ID`, `DISCORD_ADMIN_USER_IDS`, `DISCORD_OFFICER_ROLE_IDS`, `DISCORD_MEMBER_ROLE_IDS`.

## 9. Pages

| Page                      | Content                                                                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Overview** `/`          | One row per player: BiS, Mob Type BiS, Upgrade, OS, raids attended, BiS + Upgrade per raid, date of last BiS or Upgrade. Expands to characters                                                               |
| **Loot** `/loot`          | All awards, newest first, with a heading per date. An officer or member can copy a date's list for Discord. Filters: player, class, item, item type, instance, category, date range. Filters live in the URL |
| **Player** `/players/$id` | Counts and attendance, timeline of awards per character, replaced gear, items they wanted but didn't get                                                                                                     |
| **Item** `/items/$id`     | Everyone who got it, and everyone who wanted it and still hasn't                                                                                                                                             |
| **Import** `/import`      | Officers and admin. Paste, choose dates, preview, tick attendance, confirm                                                                                                                                   |
| **Settings** `/settings`  | Officers and admin. Responses, players and alts, visibility, audit log                                                                                                                                       |

- **Who else wanted it** is an accordion on each award, used the same way on every page.
  - Closed by default, with a count such as "3 others wanted this".
  - Open: name in class colour, category, item level and roll, sorted by category and then roll. Officers also see votes and notes.
  - Data recorded but nobody else asked: "Nobody else wanted this". No data: "Not recorded". Never mix these up.
- Notes appear only for officers, everywhere.
- "Wanted but didn't get" only covers raids with contender data. Say so on the page.
- Must work on a phone, since people will check it during raids.

### Item icons and tooltips

Use Wowhead's tooltip script. No Blizzard API is needed.

- Load `https://wow.zamimg.com/js/tooltips.js` with icons and quality colours on, and link renaming off.
- Link items to `https://www.wowhead.com/forever/item=<id>`, the same address the addon uses.
- Wowhead's own help page doesn't list `forever`, but other sites use it. Two of our items were found there, a new one (278500) and an old one (17966). Check all items from the sample in phase 5.
- The script scans the page on load, so refresh it after client-side navigation and when table rows change.
- Always show the item name from our own database, so everything still works if the script is blocked or down.
- Don't use Blizzard's item API: reports about Forever items conflict, and many IDs return 404.

## 10. Phases

**Phase 1: Foundation.** Project setup, Ultracite, Drizzle schema and migrations, env validation, Discord login, role checks, deploy.
Done when:

- [ ] `bun run check` passes locally and in CI
- [ ] Admin, officer, member and outsider test accounts each see the right thing on the deployed site
- [ ] Calling an officer-only server function as a member is refused

**Phase 2: Import.** Both formats, grouping by date, preview, saving, re-import.
Done when:

- [ ] The JSON sample matches the numbers in appendix A
- [ ] The Player Export fixture in appendix B decodes to the expected values, with double and single pipes
- [ ] Cut-off and random text give a clear error
- [ ] Importing the same export twice changes nothing
- [ ] JSON after Player Export doesn't remove contenders or replaced item IDs
- [ ] A re-award is detected, and a partial export doesn't remove anything by default
- [ ] A **real Player Export** from our guild imports correctly

**Phase 3: Responses.** Config file, settings page, name and number matching, unknown names, Disenchant visibility.
Done when:

- [ ] The sample gives the totals in appendix A, with no unknown names
- [ ] An officer and an admin can both edit values and names in the app, and a member is refused by the server
- [ ] A redeploy keeps settings changed in the app
- [ ] Moving a name to another value updates old awards without a re-import
- [ ] Number 2 resolves differently for the two looters in the sample
- [ ] The four `Response` awards resolve to 2 × BiS, 1 × Mob Type BiS, 1 × Upgrade (two are from 10-mans, so include those in the test)
- [ ] A member can't get disenchants from the server until the setting changes

**Phase 4: Alts and attendance.**
Done when:

- [ ] Linking an alt combines the player row and keeps separate character counts, and unlinking restores it
- [ ] A main and an alt on one date count as one raid attended
- [ ] Two officers importing the same night end up with one date
- [ ] Re-importing keeps saved checklists as they were

**Phase 5: Views.** Overview, loot table, player and item pages, contenders, corrections, icons.
Done when:

- [ ] Totals match a hand count of one real date
- [ ] The accordion shows the right one of its three states, and works on a phone
- [ ] Icons and tooltips still work after changing page and filtering a table
- [ ] A correction survives a re-import and appears in the audit log
- [ ] Member responses, including server-rendered data, contain no votes or notes

## 11. Later

1. **Blizzard API**, only for character portraits, linked to the same `characters` rows by name.
   - Reported working by developers, but not officially documented: namespace `profile-forever-eu`, path `/profile/wow/character/{name}-{surname}/character-media`, no realm.
   - Get each slug from the guild roster endpoint, because accent handling is unconfirmed.
   - Add a separate `character_profiles` table (character_id, slug, avatar_url, refreshed_at). Refresh daily, and never call the API while rendering a page.
   - Some players return 404 because of a Battle.net privacy setting. Fall back to a class icon.
2. **Discord post** after each import, through a webhook.
3. **Wishlists**, ticked off automatically by awards.

## 12. To confirm

The plan uses the default until someone changes it.

| Question                                                                | Default                                                   |
| ----------------------------------------------------------------------- | --------------------------------------------------------- |
| Is `Mainspec/Need` the same as BiS?                                     | Yes. It was button 1 on 27 Dec, and notes on it say "bis" |
| Which characters belong to the same player?                             | Officers link them in the app                             |
| Which Discord user ID is admin, and which roles are officer and member? | Needed for phase 1                                        |

## Appendix A: real JSON sample

Save the guild's JSON export as `fixtures/history.json`. It contains real character names and private notes, so **replace names and notes before committing it to a public repo**.

| Check                                          | Expected                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| All awards / characters                        | 108 / 26                                                             |
| Skipped as 10-man (The Barrow Deeps)           | 28                                                                   |
| Imported awards / characters / different items | 80 / 26 / 62                                                         |
| Dates                                          | 2: 16 Dec with 32 awards, 27 Dec with 48 (39 Hyjal Summit, 9 Onyxia) |
| BiS / Mob Type BiS / Upgrade / OS              | 35 / 5 / 13 / 12                                                     |
| Disenchant / No request                        | 13 / 2                                                               |
| Unknown names                                  | 0                                                                    |
| Visible to members                             | 65                                                                   |
| Contenders                                     | Not recorded on any award                                            |

Awards after midnight on 28 Dec belong to 27 Dec.

## Appendix B: Player Export fixture

Made with the addon's own serializer using invented players and items. Store it as `fixtures/player-export.txt`.

```text
^1^T^SMira~`Kestrel^T^N1^T^SmapID^N9001^Sdate^S2026/12/23^Sclass^SPALADIN^SiSubClass^N1^SgroupSize^N20^Sboss^STest~`Boss~`Two^Stime^S00:14:55^SiClass^N4^Sid^S1797981295-4^Sowner^SAldren~`Voss^Sresponse^SUpgrade^StypeCode^Sdefault^SdifficultyID^N4^SlootWon^S||cffa335ee||Hitem:900002::::::::60:::::||h[Lightwoven~`Hood]||h||r^Svotes^N0^Scolor^T^N1^N1^N2^N0.5^N3^N0^N4^N1^t^SresponseID^N2^SisAwardReason^b^Sinstance^SExample~`Raid-20~`Player^t^N2^T^SmapID^N9001^StypeCode^Sdefault^Sowner^SAldren~`Voss^Sdate^S2026/12/23^Sclass^SPALADIN^SisAwardReason^B^SgroupSize^N20^Sinstance^SExample~`Raid-20~`Player^Sboss^STest~`Boss~`Two^SlootWon^S||cffa335ee||Hitem:900003::::::::60:::::||h[Cracked~`Totem]||h||r^Sresponse^SDisenchant^SdifficultyID^N4^SresponseID^N1^Sid^S1797981601-5^Stime^S00:20:01^t^t^SAldren~`Voss^T^N1^T^SmapID^N9001^Sdate^S2026/12/16^Sclass^SWARRIOR^SiSubClass^N8^SgroupSize^N10^Sboss^STest~`Boss~`One^Stime^S21:42:10^SiClass^N2^SsessionResponses^T^SAldren~`Voss^T^Silvl^N66^Sroll^N88^t^STomáš~`Dvořák^T^Sroll^N12^Sclass^SWARRIOR^Silvl^N60.5^Sresponse^N1^t^SMira~`Kestrel^T^Svotes^N1^Silvl^N63^Snote^Sminor~`for~`me^Sclass^SPALADIN^Sroll^N41^Sresponse^N2^t^t^SitemReplaced1^S||cffa335ee||Hitem:900010::::::::60:::::||h[Old~`Sword]||h||r^Sid^S1797453730-0^Sowner^SAldren~`Voss^StypeCode^Sdefault^Sresponse^SBIS^Snote^Slast~`"slot",~`100%~`||~`pls~`~}~||^SdifficultyID^N3^SlootWon^S||cffa335ee||Hitem:900001::::::::60:::::||h[Emberforged~`Greatblade]||h||r^Svotes^N3^Scolor^T^N1^N0^N2^N1^N3^N0^N4^N1^t^SresponseID^N1^SisAwardReason^b^Sinstance^SExample~`Raid-10~`Player^t^t^t^^
```

Expected result:

| source_id      | Winner                 | Item                          | Response                     | Contenders                                                                                     |
| -------------- | ---------------------- | ----------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------- |
| `1797453730-0` | Aldren Voss (WARRIOR)  | 900001 Emberforged Greatblade | `BIS`, button 1              | Mira Kestrel (button 2, ilvl 63, roll 41, 1 vote), Tomáš Dvořák (button 1, ilvl 60.5, roll 12) |
| `1797981295-4` | Mira Kestrel (PALADIN) | 900002 Lightwoven Hood        | `Upgrade`, button 2          | Not recorded                                                                                   |
| `1797981601-5` | Mira Kestrel (PALADIN) | 900003 Cracked Totem          | `Disenchant`, award reason 1 | Not recorded                                                                                   |

- The first award's note decodes to exactly `last "slot", 100% | pls ^~`.
- The first award is at 2026-12-16 21:42:10 Europe/Prague.
- The other two are just after midnight on 23 December, so their `raid_date` is **2026-12-22**.
- In the first award, Tomáš's button 1 resolves to `BIS` from the winner's text. Mira's button 2 resolves to `Upgrade` from the second award, because both dates have the same looter.
- 10-man awards are skipped by default, so turn on the switch to import the first award.
