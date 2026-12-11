# Lera's birthday card

A group birthday e-card for Lera from her CPS family, styled as an original retro cartoon
mystery called **The Mystery of the Missing CP Solver**. Each signer leaves an anonymous
clue. Lera flips a card to read the note and taps its magnifying glass to inspect the
signature. Solving the case takes her to the birthday party, where she discovers
she was the missing guest. The optional gift appears there.

## The three links

| Link | Who it is for |
|---|---|
| `/sign` | CPS members. Write a clue, preview it, save it, edit it later from the same phone. |
| `/` | Lera. Locked ("The case opens soon") until the card is released. |
| `/admin` | The organizer. Needs the admin key. Edit, hide or delete clues, set the gift link, close signing, release the card. |

Signers cannot read each other's clues before release. Their preview shows their own clue and
the rest as sealed.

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
On the big day, release the card and send Lera the main link.

## Run locally

```
npm install
npm run dev
```

Then open http://localhost:8788 (admin key: `dev-key`).

## Safety notes

- Notes are always rendered as plain text, never as HTML.
- Limits: name 40 characters, clue 500, 5 clues per hour per connection, 300 clues total.
- The admin key is never stored in the repo or in the page.
- All artwork is original. No characters or signature visuals from any show or film.
