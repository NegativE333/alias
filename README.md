# Alias (Keys) – Privacy‑First Text Expander

Alias is a Manifest V3 Chrome extension that lets you define keyboard shortcuts (like `/email`) which expand into full text snippets anywhere on the web – including inputs, textareas, and most rich editors – without sending any of your data to a server.

All data is stored locally using `chrome.storage.local`. No tracking, no network.

---

## Features

- **Global shortcuts**: Works on most sites and apps (Gmail, Notion, GitHub, etc.).
- **Trigger keys**: Type a shortcut (e.g. `/email`) then press **Space** or **Enter** to expand.
- **Rich editor support**: Uses `document.execCommand('insertText')` and proper `InputEvent`s so React/Vue apps and undo history still work.
- **Dynamic macros**:
  - `{{date}}` → current date in `YYYY-MM-DD`
  - `{{clipboard}}` → current text from your clipboard
  - `{{tab}}` → jumps to the next input and continues typing (form filler)
- **Local‑only storage**: Snippets are saved in `chrome.storage.local` only.
- **Lean UI**: Minimal, keyboard‑friendly popup (“Alias”) to add, inspect, and reset shortcuts.

---

## Installation (Developer Mode)

1. Clone or download this folder to your machine.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top‑right toggle).
4. Click **Load unpacked**.
5. Select the `alias` folder (the one that contains `manifest.json`).

You should now see the **Alias** extension in your toolbar (pin it from the puzzle‑piece menu if needed).

---

## Using Alias

### 1. Create a shortcut ("key")

You can create shortcuts in two ways:

#### Method A: Manual entry

1. Click the **Alias** icon in the Chrome toolbar.
2. In the popup:
   - **SHORTCUT**: enter something like `/email` or `/addr`.
   - **EXPANSION**: enter the text it should expand to (e.g. `user@example.com`).
3. Press **Enter** or click **BIND KEY**.

#### Method B: Recording mode (for `{{tab}}` and `{{enter}}` macros)

If you want to create expansions with `{{tab}}` or `{{enter}}` macros without typing them manually:

1. Click the **Alias** icon in the Chrome toolbar.
2. Enter your **SHORTCUT** (e.g. `/signin`).
3. **Check the RECORD checkbox** next to EXPANSION label.
4. In the expansion field:
   - Type your text (e.g. `abc@n3xt.com`)
   - Press **Tab** → automatically inserts `{{tab}}`
   - Type more text (e.g. `pass114`)
   - Press **Enter** → automatically inserts `{{enter}}`
5. Click **BIND KEY** to save.

> When RECORD is on, Tab and Enter insert macros instead of their normal behavior. Shift+Enter still works for newlines.

The shortcut appears in the **REGISTRY** list. The counter in the header shows how many active keys you have.

### 2. Trigger a shortcut on a page

1. Focus any text field:
   - Standard `<input>` (text, email, search, etc.)
   - `<textarea>`
   - Many `contenteditable` editors (Gmail, Notion, Slack, etc.)
2. Type your shortcut exactly (for example):

   ```text
   hi my email is /email
   ```

3. Immediately press **Space** or **Enter**.

Alias will replace the `/email` part with your expansion (e.g. `hi my email is user@example.com `).

> Note: For dynamic editors, the extension tries to preserve caret position and undo history by using `execCommand('insertText')` and by dispatching `input` events rather than mutating `.value` directly.

### 3. Dynamic macros in expansions

In the **EXPANSION** field, you can use special placeholders:

- `{{date}}` – replaced with today’s date in ISO form:

  ```text
  Today is {{date}}
  → Today is 2026-02-10
  ```

- `{{clipboard}}` – replaced with the current clipboard text:

  ```text
  Pasted: {{clipboard}}
  ```

  > Chrome will ask for clipboard permission the first time this is used.

- `{{tab}}` – fills multiple fields in sequence:

  ```text
  Shortcut: /signup
  Expansion: John{{tab}}Doe{{tab}}john.doe@example.com
  ```

  If you type `/signup` in the first field and press Space:

  - First field → `John`
  - Next field → `Doe`
  - Next field → `john.doe@example.com `

  This works best on simple forms made of `<input>` / `<textarea>` elements that follow normal tab order.

You can mix macros with normal text:

```text
Daily log – {{date}} – {{clipboard}}
```

---

## Managing Keys

### Edit / overwrite a key

1. Open the Alias popup.
2. Enter an existing shortcut in **SHORTCUT** (e.g. `/email`).
3. Change the **EXPANSION**.
4. Bind again. You’ll be asked to confirm overwriting the existing key.

### Delete a single key

1. Open the Alias popup.
2. In the **REGISTRY** list, click the small `×` on the row you want to remove.

### Reset all data

1. Open the Alias popup.
2. Click **RESET_DATA** in the footer.
3. Confirm the dialog. All stored shortcuts are removed from `chrome.storage.local`.

### Export keys (backup)

1. Open the Alias popup.
2. Click **EXPORT** in the footer.
3. All your keys are copied to clipboard as JSON.
4. Save this JSON to a text file for backup or sharing.

Example exported JSON:

```json
[
  {
    "shortcut": "/email",
    "expansion": "user@example.com"
  },
  {
    "shortcut": "/signup",
    "expansion": "John{{tab}}Doe{{tab}}john@example.com"
  }
]
```

### Import keys (restore)

1. Open the Alias popup.
2. Click **IMPORT** in the footer.
3. A modal will appear with a text area.
4. Paste your JSON data (must be an array of objects with `shortcut` and `expansion` fields).
5. Click **LOAD KEYS**.
6. If you have existing keys, the import will merge them (duplicates are overwritten).

> Tip: You can press **Escape** to close the import modal.

---

## How It Works (High‑Level)

- **Popup (`popup.html` / `popup.js`)**
  - Renders the Alias UI.
  - Reads and writes an array of `{ shortcut, expansion }` objects in `chrome.storage.local` under the key `macros`.
  - Handles add/update/delete/reset interactions.

- **Content script (`content.js`)**
  - Injected into all pages via `manifest.json`.
  - On keydown:
    - Checks if the event target is editable.
    - If the key is Space or Enter and a shortcut sits directly before the caret, it:
      - Prevents the default key.
      - Replaces just the shortcut region with the resolved expansion + the trigger key.
  - Uses:
    - `execCommand('insertText')` for inputs, textareas, and many contenteditables.
    - Fallback logic for environments where `selectionStart/selectionEnd` are missing (some `type="email"` / `type="search"` fields).

- **Background (`background.js`)**
  - Listens for `READ_CLIPBOARD_TEXT` messages.
  - Uses `navigator.clipboard.readText()` to resolve `{{clipboard}}` macros.

---

## Permissions

The extension declares:

- `storage` – To persist your shortcuts in `chrome.storage.local`.
- `clipboardRead` – To resolve the `{{clipboard}}` macro on demand.

No other permissions (like host permissions or network access) are used.

---

## Troubleshooting

- **Shortcut doesn’t expand:**
  - Confirm the shortcut exists in the Alias popup and is typed exactly (including the leading `/`).
  - Make sure you press **Space** or **Enter** immediately after the shortcut.
  - Some highly restricted pages (Chrome Web Store, `chrome://` URLs, etc.) do not allow content scripts.

- **Doesn’t work in a specific app (e.g. a custom editor):**
  - Try another site to confirm the extension works generally.
  - Some editors with heavy DOM virtualization may require a page‑specific strategy; the current implementation targets the most common patterns.

---

## Development Notes

- Manifest V3, no build steps, pure JS/HTML/CSS.
- All script files:
  - `manifest.json`
  - `background.js`
  - `content.js`
  - `popup.html`
  - `popup.js`
  - `styles.css`

You can edit any of these directly and reload the extension from `chrome://extensions` to iterate on behavior or styling.

