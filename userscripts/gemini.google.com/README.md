# Gemini Auto-focus

This userscript keeps the Gemini prompt box focused, selects the 4 Neon model with Medium thinking each time a chat loads, and adds Ctrl+N and Ctrl+F shortcuts.

## What it does

- focuses the editor on page load and when the window regains focus (unless auto-focus is off, or
  you left the caret in another text field)
- once per page load and once per chat you open (new or existing), opens the model picker and
  selects the first option matching the model pattern
- default pattern is `Neon`, matched case-insensitively as a regex
- sets the thinking level to Medium, since Gemini starts every page load on Low; with
  auto-switch off the script never opens the picker, thinking level included
- typing in the editor, opening the picker yourself, or a restored draft cancels a pending
  switch instead of stealing your focus mid-sentence; a menu you opened is never toggled closed
- a model or thinking level you pick by hand sticks until you open another chat or reload; sending
  the first message of a new chat does not count as opening another chat
- waits up to 3 minutes for the picker, which can render late (especially in background tabs)
- re-applies after SPA navigation to another chat, with a 300 ms debounce
- restores the editor text and focus if the switch clears them, and keeps what you type while the
  picker is open
- Ctrl+N clicks the "New chat" link
- Ctrl+F clicks the "Search" button

## Settings

Available from the userscript manager menu:

- `Auto-switch model: ON/OFF` toggles model and thinking-level switching (stored as `autoSwitchEnabled`)
- `Auto-focus editor: ON/OFF` toggles focusing the prompt box on load and window focus (stored as `autoFocusEnabled`)
- `Share anonymous usage counts: ON/OFF` is off by default (stored as `usageOptIn`), see Usage counts below
- `Set model pattern (regex)...` changes the pattern (stored as `modelPatternV2`). A saved pattern
  wins over the `Neon` default; an empty entry is ignored, so there is no reset. Patterns saved
  before 1.7.0 (key `modelPattern`) are ignored, since the Argon model they pointed at is gone

## Usage counts

Off by default. If you turn on `Share anonymous usage counts` from the menu, the script tells us
at most once a day that it was used, and counts each time it switches the model or thinking level.
It sends the product, the platform (`userscript`), and the script version, in a body of exactly
`{slug, surface, event, version}`. The request carries no ids, account, page, or content, and no
cookies or referrer. Turning it off stops sending at
once, and nothing is saved for later. It also stays off when your browser sends Do Not Track or
Global Privacy Control.

The request goes to `growth.lbyte.app`, so the script declares `GM_xmlhttpRequest` and
`@connect growth.lbyte.app`. It never sends anything to another host.

### Limitations

- uses `GM_getValue`, `GM_setValue`, `GM_registerMenuCommand`, and `GM_xmlhttpRequest` (for the optional usage counts only), so it needs a userscript manager that supports them
- relies on Gemini's current `data-test-id` and `aria-label` attributes
- the option label carries its sub-line too (`Deeper analysis 4 Neon`), so keep the pattern to the
  model name; a pattern matching the sub-line picks whichever model shares that word
