// Signing in to xBloom. The same form is used by the links from Claude and inside the app.

import { signIn } from './account.js';
import { html } from './ui.js';

/** What comes after signing in. Set by whoever shows the form. */
export const entered = { run() {} };
export const signInForm = (message = '') => html`<form class="enter" id="sign-in">
  <label><span>Email</span><input name="email" type="email" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
  <label><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
  <p class="bad" role="alert">${message}</p>
  <button class="btn solid grow">Sign in to xBloom</button>
  <p class="fine">Your password goes only to xBloom and is not kept. This device stays signed in until you sign out. This app is not made by xBloom.</p>
  <details><summary>I sign in with Google, Apple or a code</summary><p class="fine">Set a password in your profile in the xBloom app first. Then sign in here with your email and that password.</p></details></form>`;

let busy = false;
addEventListener('submit', async e => {
  if (e.target.id !== 'sign-in') return;
  e.preventDefault();
  if (busy) return;
  busy = true;
  const form = e.target, button = form.querySelector('.btn'), bad = form.querySelector('.bad');
  button.disabled = true; button.textContent = 'Signing in'; bad.textContent = '';
  try {
    await signIn(form.email.value.trim(), form.password.value);
    form.reset();
    entered.run();
  } catch (err) {
    if (!err.kind) console.error(err);
    bad.textContent = err.kind ? err.message : 'Something went wrong on this page. Try again.';
  } finally { busy = false; button.disabled = false; button.textContent = 'Sign in to xBloom'; }
});
