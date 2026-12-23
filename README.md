# xBloom helper

A small web page that opens a recipe straight in the xBloom app.
If your xBloom account does not have the recipe yet, the page adds it first.
Your recipe book opens this page by itself when you tap a recipe. A page inside Claude may not start an app, and this one may.

Opened by itself, the page lists the recipes in your xBloom account.
On the Home Screen of an iPhone that list is an app of its own, and a tap on a recipe goes to xBloom without Safari.

## Put it on your Home Screen

1. Open the page in Safari and tap **Share**. If you don't see it, tap the menu button beside the address first.
2. Scroll down to **Add to Home Screen**, leave **Open as Web App** on, and tap **Add**.
3. Open **Recipes** from your Home Screen and sign in to xBloom once.

The app keeps the last list, so it is there at once, and it refreshes each time you open it.
Its storage is separate from Safari's. That is why it asks you to sign in even if you already did in Safari.

## Put it online

1. Put `index.html`, `bridge.js`, `app.webmanifest`, `icon.png` and `icon-512.png` in a GitHub repository.
2. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, pick `main` and save.
3. Copy the address it shows. In the recipe book, open **Settings → Straight into xBloom**, paste it and tap **Turn on**.

Recipes that xBloom already has open without signing in.
The first time you open one that is not in xBloom yet, sign in with your xBloom email and password.
If you normally sign in with Google, Apple or a code, set a password in your profile in the xBloom app first.

## What it does with your account

- Your password goes straight from your phone to xBloom over HTTPS. It is never stored.
- The sign-in xBloom returns and the last list of recipes are kept on this device only, until you sign out. Pages under the same address share that storage. On GitHub Pages that means everything else you host at `your-name.github.io`, so only put pages there that you trust.
- Safari may forget the sign-in when you don't use the page for a week. The Home Screen app keeps it.
- The page can contact `client-api.xbloom.com` and nothing else. Its content security policy enforces that.
- It reads your recipes and adds new ones. It has no code to change or delete a recipe.
- A recipe that is already in your account is opened, not added again.

xBloom offers no public API. This uses the same requests and the same app address as xBloom's own app and pages, so it can stop working if xBloom changes them.

## Credits

The request format was worked out by these open-source projects:
[Alshekhi/xbloom-py](https://github.com/Alshekhi/xbloom-py) (MIT),
[0xDonnie/xbloom-connector](https://github.com/0xDonnie/xbloom-connector) (MIT) and
[ensanbinadam/mizaj-xbloom](https://github.com/ensanbinadam/mizaj-xbloom) (MIT).
This page is not made or endorsed by xBloom.
