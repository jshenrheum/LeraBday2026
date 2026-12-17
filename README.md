# Lera's birthday card

A group birthday e-card for Lera from her CPS family, styled as an original retro cartoon
mystery called **The Mystery of the Missing CP Solver**. Each signer chooses a memory
or a happy birthday wish. Lera flips each memory clue and uses its magnifying glass
to discover who wrote it. Solving the case takes her to her own surprise party, where
she can read the signed birthday wishes and open the optional gift.

## The three links

| Link | Who it is for |
|---|---|
| `/sign` | CPS members. Choose a memory clue or a birthday wish, preview it and edit it later on the same device. |
| `/` | Lera. Locked ("The case opens soon") until the card is released. |
| `/admin` | The organizer. Needs the admin key. Edit or reclassify notes, hide or delete them, set the gift link, close signing and release the card. |

Before release, signers can preview their own contribution. Other contributors’ messages
and names stay sealed. Notes submitted before the two choices were introduced appear
as memory clues until the signer or organizer changes their type.

## How it is built

- `public/` contains the site’s HTML, styles, artwork, and JavaScript. No build step.
- `functions/api/` is the API (Cloudflare Pages Functions). `lib/core.js` holds shared helpers.
- Data lives in a Cloudflare D1 database. The tables are created on first use.
- `public/config.js`: set `window.CARD_DEMO = true` for a preview with example clues that saves nothing.

## Cloudflare deployment

The connected Worker serves `public/` and sends API requests to the handlers in
`functions/api/` through `worker.js`. Pull requests use Cloudflare’s preview URL
with sample messages. Preview signing is simulated within the browser tab.

Production uses the `DB` binding in `wrangler.jsonc`. On the first production
deploy, Wrangler can provision the database. If using an existing database,
set its `database_id` on the binding before deploying.

Set the production Worker secret `ADMIN_KEY` to a private value for organizer
access. In `/admin`, check that signing is open and share `/sign` with the group.
The main card is scheduled through the `releaseAt` setting in the D1 settings table, stored as an ISO UTC timestamp. After the scheduled moment, the next request atomically releases the card and consumes the schedule. A manual reseal afterward remains in effect. Send Lera the main link; it does not require a passcode.

## Run locally

```
npm install
npm run dev
```

Then open http://localhost:8788 (admin key: `dev-key`).

## Safety notes

- Notes are always rendered as plain text, never as HTML.
- Limits: name 40 characters, note 500, 5 notes per hour per connection, 300 notes total.
- The admin key is never stored in the repo or in the page.
- All artwork is original. No characters or signature visuals from any show or film.
