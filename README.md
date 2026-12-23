# Recipes for xBloom

A small app for the Home Screen of an iPhone. It keeps your coffee in order and opens a recipe in the xBloom app with one tap.

- **Recipes**: your coffees with their recipes. A tap on a card shows the details, a tap on the arrow opens the recipe in xBloom. If your account does not have it yet, it is added first.
- **Beans**: what is at home, how many cups are left and until when, what to drink first, what to buy again.
- **Taste**: every cup with its stars, what you like, and what is not for you.

When a cup was not quite right, say what was wrong, and the app works out the next version. All versions of a recipe stay together on one card.

New recipes come from a recipe finder: a private page in Claude that looks up beans on the web. It hands them over as text to copy here.

## Put it on your Home Screen

1. Open the page in Safari and tap **Share**. If you don't see it, tap the menu button beside the address first.
2. Scroll down to **Add to Home Screen**, leave **Open as Web App** on, and tap **Add**.
3. Open **Recipes** from your Home Screen and sign in to xBloom once.

The storage of the Home Screen app is separate from Safari's. That is why it asks you to sign in even if you already did in Safari.

If you normally sign in with Google, Apple or a code, set a password in your profile in the xBloom app first.

## What is kept, and where

- Everything stays on this device: coffees, recipes, cups, photos. There is no server behind it. **Settings → Save a backup** puts all of it into one file that you can keep in Files or iCloud Drive.
- Your password goes straight from your phone to xBloom over HTTPS. It is never stored.
- The sign-in that xBloom returns is kept until you sign out. It is not part of a backup.
- Pages under the same address share that storage. On GitHub Pages that means everything else you host at `your-name.github.io`, so only put pages there that you trust.
- The page can contact `client-api.xbloom.com` and nothing else. Its content security policy enforces that.
- It reads your recipes and adds new ones. It has no code to change or delete a recipe in your account.

xBloom offers no public API. This uses the same requests and the same app address as xBloom's own app and pages, so it can stop working if xBloom changes them.

## How cups are counted

A page cannot see what the machine does. When you open a recipe from here and come back after a few minutes, that counts as a cup: its coffee is taken off the bag, and the app asks how it was. *I didn't brew it* takes it back.

## Put it online

It is a static page without a build step.

1. After a change, run `node tools/stamp.mjs`. It writes the list of files into `sw.js`, and phones use that to fetch the new version.
2. Upload everything to a GitHub repository.
3. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, pick `main` and save.

Phones fetch a new version in the background. It takes over the next time the app is left.

Tests need Node and Playwright. They drive the app on an emulated phone against a stand-in for xBloom, never the real thing:

```bash
node tests/flows.mjs && node tests/flows2.mjs && node tests/links.mjs && node tests/worker.mjs && node --test tests/*.test.mjs
```

`tests/audit.mjs` looks for cut-off words and small targets on every screen, `tests/feel.mjs` measures frames while things move.

| | |
|---|---|
| `js/start.js` | where it begins |
| `js/store.js`, `js/stock.js` | coffees, recipes, versions, cups, and how long beans last |
| `js/tune.js` | from "too bitter" to the next version |
| `js/taste.js` | what you like, and how it is told to the recipe finder |
| `js/packet.js` | the text that the recipe finder hands over |
| `js/account.js` | requests to xBloom |
| `js/ui.js`, `js/motion.js`, `app.css` | sheets, gestures, springs, looks |

## Credits

The request format was worked out by these open-source projects:
[Alshekhi/xbloom-py](https://github.com/Alshekhi/xbloom-py) (MIT),
[0xDonnie/xbloom-connector](https://github.com/0xDonnie/xbloom-connector) (MIT) and
[ensanbinadam/mizaj-xbloom](https://github.com/ensanbinadam/mizaj-xbloom) (MIT).

The rules for the next version follow the [coffee compass](https://www.baristahustle.com/) by Barista Hustle.

This page is not made or endorsed by xBloom.
