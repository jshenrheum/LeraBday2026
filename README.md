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

## Deploy on Cloudflare Pages

1. In Cloudflare, create a Pages project connected to this GitHub repo.
   Build command: none. Build output directory: `public`.
2. Create a D1 database (any name) and bind it to the Pages project as **`DB`**.
3. Add a secret named **`ADMIN_KEY`** with a long random value. This is the admin password.
4. Redeploy so the binding and secret take effect.
5. Open `/admin`, enter the key, and check that signing is open.

On the big day: open `/admin`, tick "Card is released", save, and send Lera the main link.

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
