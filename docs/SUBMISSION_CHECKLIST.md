# Submission checklist

Checked December 31, 2026 against the [official rules](https://joinaigamejam.com/#/rules) and [entry terms](https://joinaigamejam.com/#/terms). The terms are provisional. Recheck both before submitting.

## Kickoff and evidence

- [ ] Wait until **January 1, 2027 at 00:00 CST** (`2027-01-01T06:00:00Z`) for design documents, project prompts, prototypes, game code, menus, levels, bespoke assets and the itch.io listing. Earlier preparation may include broad brainstorming, learning tools, collecting licensed general resources and recruiting teammates.
- [ ] Start a new game. Retain dated [JAM_LOG.md](../JAM_LOG.md) entries, Git history, screenshots and exports for private verification.

## Team and consent

- [ ] Confirm each creator is at least 18, of legal age locally, eligible and entering only one game. Each needs a Discord account created before December 1, 2026 at midnight Central.
- [ ] Each creator signs in through Discord and links Twitch. Once entries open, use private team codes in [My entry](https://joinaigamejam.com/#/submit) so everyone accepts the final terms individually.
- [ ] Choose a representative. Only that person authorizes the itch.io account that owns the game. Verify every member and consent **before first submission**, when the roster locks.

## Build and playthrough from January 1

- [ ] Play through a working Windows PC or browser build from a clear beginning to a clear ending. Confirm at least 30 minutes of gameplay. Keep play free throughout the event.
- [ ] Test dependencies and livestream suitability. Exclude credential collection, undisclosed tracking, hidden downloads, malware and requests to disable security software.
- [ ] Verify one standalone ZIP with at most 512 MiB compressed, 2 GiB unpacked, 10,000 entries and 512 MiB per file. Use stored or Deflate entries with at most 200× expansion per file and overall. Exclude passwords, nested archives, disk images and file links, including symlinks. Include the playable export for browser entries. Set the ZIP as the free main download and leave the demo flag off.

## Private release procedure for this repository

- [ ] Run `npm run build` and `npm run package:itch`. Test the extracted `release/game-html5.zip`. Compare `sha256sum release/game-html5.zip` with `zip.sha256` in `release/manifest.json` before upload.
  - Custom ZIP paths default to a private sibling named `<outputZip>.manifest.json` (for example, `first.zip.manifest.json`). Use `--manifest path` to choose another location. The packager replaces only a recognized manifest for the same ZIP filename unless you explicitly pass `--overwrite-manifest`.
- [ ] Archive the tested pair privately per revision before packaging again. Keep the manifest outside the ZIP and off itch.io. Never rebuild a submitted revision.

## Public page and trailer from January 1

- [ ] Publish a new public itch.io page dated January 1, 2027 or later. Upload only the exact tested ZIP directly to itch.io for free. No external downloads. Confirm the address before submission because it locks.
- [ ] Provide cover art and a YouTube or Vimeo trailer of at least 60 seconds with at least 30 seconds of unedited gameplay. Play the embed to verify duration and enter unedited seconds as a whole number.
- [ ] Remove download links, QR codes, external instructions and DM requests from the trailer, description, thumbnail, cover, overlays and end cards.

## Community and playtesting

- [ ] Do not recruit playtesters from the jam Discord, even by DM. Keep builds, archives, installers, store pages and download links out of that Discord. Feedback on footage is allowed.

## Disclosures and submission

- [ ] Reconcile [credits and disclosures](../CREDITS_AND_DISCLOSURES.md) against shipped files. Verify rights, notices, collaborators, credits and substantial reuse. Report all AI tools and uses across code, art, writing and audio. Check reused AI-assisted work before selecting **None**.
- [ ] Supply title, developer or team, credits, private contact, page, description, genre, controls, setup and playtime. Use designated URL fields and add a channel for the creator award if applicable.
- [ ] Review the [final terms](https://joinaigamejam.com/#/terms) and submit through [My entry](https://joinaigamejam.com/#/submit) by **January 28, 2027 at 11:59 PM CST** (`2027-01-29T05:59:59Z`). A local draft does not count.
- [ ] After submission, add the jam verification code to the public itch.io description for ownership review. Keep the upload unchanged for repeat fingerprint checks. Any edit or new build of the same game needs fresh scanning and approval. After the deadline, critical fixes require organizer authorization.
