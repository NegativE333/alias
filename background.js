
chrome.runtime.onInstalled.addListener(() => {
  // Optional: initialize storage structure if needed in the future.
  chrome.storage.local.get({ macros: [] }, (data) => {
    if (!Array.isArray(data.macros)) {
      chrome.storage.local.set({ macros: [] });
    }
  });
});

// Handle async clipboard reads for content scripts.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === "READ_CLIPBOARD_TEXT") {
    // Use the Clipboard API within the extension context.
    navigator.clipboard
      .readText()
      .then((text) => {
        sendResponse({ ok: true, text: text || "" });
      })
      .catch(() => {
        // If clipboard cannot be read, fail gracefully with an empty string.
        sendResponse({ ok: false, text: "" });
      });

    // Indicate that we'll respond asynchronously.
    return true;
  }
});

