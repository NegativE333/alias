(() => {
  const TRIGGER_KEYS = [" ", "Enter"];
  const DATE_MACRO_REGEX = /{{\s*date\s*}}/g;
  const CLIPBOARD_MACRO_REGEX = /{{\s*clipboard\s*}}/g;
  const TAB_MACRO_SPLIT_REGEX = /{{\s*tab\s*}}/gi;
  const ENTER_MACRO_REGEX = /{{\s*enter\s*}}/gi;

  let macros = [];
  let macroMap = new Map();

  // Load macros from storage
  function loadMacros() {
    chrome.storage.local.get({ macros: [] }, (data) => {
      macros = Array.isArray(data.macros) ? data.macros : [];
      rebuildMacroMap();
    });
  }

  function rebuildMacroMap() {
    macroMap.clear();
    for (const m of macros) {
      if (m && typeof m.shortcut === "string") {
        macroMap.set(m.shortcut, m.expansion || "");
      }
    }
  }

  // Sync macros when changed in popup
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.macros) {
      const newVal = changes.macros.newValue;
      if (Array.isArray(newVal)) {
        macros = newVal;
        rebuildMacroMap();
      }
    }
  });

  loadMacros();

  // Detect editable elements
  function isEditableElement(el) {
    if (!el) return false;

    if (el instanceof HTMLTextAreaElement) {
      return !el.readOnly && !el.disabled;
    }

    if (el instanceof HTMLInputElement) {
      const type = (el.type || "").toLowerCase();
      const textLikeTypes = ["text", "search", "email", "url", "tel", "password", ""];
      return textLikeTypes.includes(type) && !el.readOnly && !el.disabled;
    }

    if (el.isContentEditable) return true;

    return false;
  }

  // Resolve dynamic macros ({{date}}, {{clipboard}})
  function resolveTemplate(template) {
    if (typeof template !== "string") {
      return Promise.resolve("");
    }

    // Handle {{date}} (YYYY-MM-DD)
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    let result = template.replace(DATE_MACRO_REGEX, dateStr);

    // Handle {{clipboard}}
    if (!CLIPBOARD_MACRO_REGEX.test(result)) {
      return Promise.resolve(result);
    }

    const withClipboardPattern = /{{\s*clipboard\s*}}/g;

    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "READ_CLIPBOARD_TEXT" }, (response) => {
        const clipboardText = response && response.ok ? response.text || "" : "";
        const finalText = result.replace(withClipboardPattern, clipboardText);
        resolve(finalText);
      });
    });
  }

  // After text has been filled, optionally submit the surrounding form
  // when {{enter}} macro was used.
  function triggerEnterAction(field) {
    if (!field) return;
    let form = null;
    if (field.form) {
      form = field.form;
    } else if (typeof field.closest === "function") {
      form = field.closest("form");
    }
    if (!form) return;

    try {
      if (typeof form.requestSubmit === "function") {
        form.requestSubmit();
      } else {
        form.submit();
      }
    } catch (_) {
      // Swallow errors – we don't want to break the page if submit fails.
    }
  }

  // Main event handler
  function handleKeyDown(event) {
    const target = event.target;

    if (!isEditableElement(target)) return;

    const key = event.key;
    if (!TRIGGER_KEYS.includes(key)) return;

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const triggerChar = key === "Enter" ? "\n" : " ";

    if (macroMap.size === 0) return;

    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
      handlePlainInputExpansion(event, target, triggerChar);
    } else if (target.isContentEditable) {
      handleContentEditableExpansion(event, target, triggerChar);
    }
  }

  // Handle expansion in <input> / <textarea>
  function handlePlainInputExpansion(event, el, triggerChar) {
    const start = el.selectionStart;
    const end = el.selectionEnd;

    // FALLBACK: When selectionStart/End are null
    if (start == null || end == null) {
      const value = el.value || "";
      let matchedShortcut = null;
      let rawExpansion = "";

      for (const [shortcut, expansion] of macroMap.entries()) {
        if (typeof shortcut === "string" && shortcut.length > 0 && value.endsWith(shortcut)) {
          matchedShortcut = shortcut;
          rawExpansion = expansion || "";
          break;
        }
      }

      if (!matchedShortcut) return;

      function performExpansionFallback(finalExpansionRaw) {
        if (!document.activeElement || document.activeElement !== el) return;

        // Extract {{enter}} macro (if present) so we can optionally submit the form.
        const hasEnter = ENTER_MACRO_REGEX.test(finalExpansionRaw);
        // Remove {{enter}} from the expansion before processing
        let finalExpansion = finalExpansionRaw.replace(ENTER_MACRO_REGEX, "");

        const currentValue = el.value || "";

        // Support {{tab}} even in fallback mode.
        const segments = finalExpansion.split(TAB_MACRO_SPLIT_REGEX);
        
        // Clean up any remaining {{enter}} in segments (in case regex didn't catch it)
        for (let j = 0; j < segments.length; j++) {
          segments[j] = segments[j].replace(ENTER_MACRO_REGEX, "").trim();
        }

        // Helper for writing text into a field and notifying frameworks (overwrites existing value).
        function appendValueAndNotify(field, text) {
          if (!text || !(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
          
          // Focus the field
          field.focus();
          
          // Aggressively clear the field to overwrite autofilled content
          const currentLength = field.value ? field.value.length : 0;
          if (currentLength > 0) {
            field.setSelectionRange(0, currentLength);
            try {
              document.execCommand("delete", false);
            } catch (e) {
              field.value = "";
            }
          }
          
          // Set new value
          field.value = text;
          
          // Dispatch events for framework compatibility
          const inputEvent = new Event("input", { bubbles: true, cancelable: true });
          field.dispatchEvent(inputEvent);
        }

        // No {{tab}}: behave like original fallback (single field replace).
        if (segments.length === 1) {
          const newValue =
            currentValue.slice(0, -matchedShortcut.length) + finalExpansion + triggerChar;
          el.value = newValue;
          const inputEvent = new Event("input", { bubbles: true, cancelable: true });
          el.dispatchEvent(inputEvent);
          if (hasEnter) {
            triggerEnterAction(el);
          }
          return;
        }

        // With {{tab}}: fill multiple fields in sequence.
        const focusable = Array.from(document.querySelectorAll("input, textarea")).filter(
          isEditableElement
        );
        const currentIndex = focusable.indexOf(el);

        if (currentIndex === -1) {
          // If we can't determine a focus chain, fall back to single-field behavior.
          const newValue =
            currentValue.slice(0, -matchedShortcut.length) + finalExpansion + triggerChar;
          el.value = newValue;
          const inputEvent = new Event("input", { bubbles: true, cancelable: true });
          el.dispatchEvent(inputEvent);
          if (hasEnter) {
            triggerEnterAction(el);
          }
          return;
        }

        // First segment replaces the shortcut in the current field.
        const firstText =
          currentValue.slice(0, -matchedShortcut.length) +
          segments[0] +
          (segments.length === 1 ? triggerChar : "");
        el.value = firstText;
        const firstEvent = new Event("input", { bubbles: true, cancelable: true });
        el.dispatchEvent(firstEvent);

        let lastFieldUsed = el;

        // Fill subsequent fields.
        for (let i = 1; i < segments.length; i++) {
          const field = focusable[currentIndex + i];
          if (!field) break;
          
          const isLast = i === segments.length - 1;
          // Clean the segment text (already cleaned above, but ensure no extra whitespace)
          let text = segments[i].trim();
          text = text + (isLast ? triggerChar : "");
          
          appendValueAndNotify(field, text);
          lastFieldUsed = field;
        }

        if (hasEnter) {
          triggerEnterAction(lastFieldUsed);
        }
      }

      event.preventDefault();
      resolveTemplate(rawExpansion).then(performExpansionFallback);
      return;
    }

    // NORMAL MODE: When we have selection API
    if (start !== end) return;

    const caretPos = start;
    const value = el.value || "";
    const beforeCaret = value.slice(0, caretPos);

    let matchedShortcut = null;
    let rawExpansion = "";

    for (const [shortcut, expansion] of macroMap.entries()) {
      if (typeof shortcut === "string" && shortcut.length > 0 && beforeCaret.endsWith(shortcut)) {
        matchedShortcut = shortcut;
        rawExpansion = expansion || "";
        break;
      }
    }

    if (!matchedShortcut) return;

    const shortcutLength = matchedShortcut.length;
    const replaceFrom = caretPos - shortcutLength;
    const replaceTo = caretPos;

    // Helper for overwriting the entire value of a field.
    // Directly sets the value to ensure it overwrites autofilled content.
    function insertTextAtEnd(field, text) {
      if (!text) return;
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
      
      // Focus the field first
      field.focus();
      
      // Use requestAnimationFrame to ensure DOM is ready, then overwrite
      requestAnimationFrame(() => {
        // Directly set value to overwrite any existing content (including autofill)
        field.value = text;
        
        // Select all to show the new value is there, then move cursor to end
        field.setSelectionRange(text.length, text.length);
        
        // Dispatch input event for framework compatibility
        const inputEvent = new Event("input", { bubbles: true, cancelable: true });
        field.dispatchEvent(inputEvent);
        
        // Also dispatch change event for some frameworks
        const changeEvent = new Event("change", { bubbles: true, cancelable: true });
        field.dispatchEvent(changeEvent);
      });
    }

    function performExpansion(finalExpansionRaw) {
      if (!document.activeElement || document.activeElement !== el) return;

      const currentStart = el.selectionStart;
      const currentEnd = el.selectionEnd;
      if (currentStart !== caretPos || currentEnd !== caretPos) return;

      // Extract {{enter}} macro (if present) so we can optionally submit the form.
      const hasEnter = ENTER_MACRO_REGEX.test(finalExpansionRaw);
      // Remove {{enter}} from the expansion before processing
      let finalExpansion = finalExpansionRaw.replace(ENTER_MACRO_REGEX, "");

      // Check if this expansion uses the {{tab}} macro for multi-field filling.
      const segments = finalExpansion.split(TAB_MACRO_SPLIT_REGEX);
      
      // Clean up any remaining {{enter}} in segments (in case regex didn't catch it)
      for (let j = 0; j < segments.length; j++) {
        segments[j] = segments[j].replace(ENTER_MACRO_REGEX, "").trim();
      }

      // No {{tab}} present: behave like a normal single-field expansion.
      if (segments.length === 1) {
        el.setSelectionRange(replaceFrom, replaceTo);
        const textToInsert = finalExpansion + triggerChar;
        document.execCommand("insertText", false, textToInsert);
        if (hasEnter) {
          triggerEnterAction(el);
        }
        return;
      }

      // Multi-field expansion:
      // - First segment replaces the shortcut in the current field.
      // - Each {{tab}} moves to the next editable field and types the next segment.
      const focusable = Array.from(document.querySelectorAll("input, textarea"))
        .filter(isEditableElement);

      const currentIndex = focusable.indexOf(el);
      if (currentIndex === -1) {
        // Fallback: if we can't find a focus chain, just insert everything here.
        el.setSelectionRange(replaceFrom, replaceTo);
        const textToInsert = finalExpansion + triggerChar;
        document.execCommand("insertText", false, textToInsert);
        return;
      }

      // Replace in the current field (without the trigger char for intermediate fields).
      el.setSelectionRange(replaceFrom, replaceTo);
      const firstText = segments[0] + (segments.length === 1 ? triggerChar : "");
      document.execCommand("insertText", false, firstText);

      let lastFieldUsed = el;

      // Fill subsequent fields.
      for (let i = 1; i < segments.length; i++) {
        const field = focusable[currentIndex + i];
        if (!field) break;

        const isLastSegment = i === segments.length - 1;
        // Clean the segment text (remove any remaining macros)
        let text = segments[i].trim();
        text = text + (isLastSegment ? triggerChar : "");
        
        // Use setTimeout to ensure field is ready after focus
        setTimeout(() => {
          // Focus the field
          field.focus();
          
          // Select all existing content and delete it
          const currentLength = field.value ? field.value.length : 0;
          if (currentLength > 0) {
            field.setSelectionRange(0, currentLength);
            // Try to delete using execCommand for better compatibility
            try {
              document.execCommand("delete", false);
            } catch (e) {
              // Fallback: just clear the value
              field.value = "";
            }
          }
          
          // Set new value (this should overwrite any remaining content)
          field.value = text;
          
          // Set cursor to end
          field.setSelectionRange(text.length, text.length);
          
          // Dispatch events for framework compatibility
          const inputEvent = new Event("input", { bubbles: true, cancelable: true });
          field.dispatchEvent(inputEvent);
          const changeEvent = new Event("change", { bubbles: true, cancelable: true });
          field.dispatchEvent(changeEvent);
          
          // If this is the last field and we have {{enter}}, trigger form submission
          if (isLastSegment && hasEnter) {
            setTimeout(() => {
              triggerEnterAction(field);
            }, 50);
          }
        }, i * 50); // Small delay for each field to ensure proper sequencing
        
        lastFieldUsed = field;
      }
    }

    event.preventDefault();
    resolveTemplate(rawExpansion).then(performExpansion);
  }

  // Handle expansion in contenteditable
  function handleContentEditableExpansion(event, editableRoot, triggerChar) {
    const sel = document.getSelection();
    if (!sel || !sel.focusNode || !sel.isCollapsed) return;

    const focusNode = sel.focusNode;
    const focusOffset = sel.focusOffset;

    let textNode = null;
    let offsetInTextNode = focusOffset;

    if (focusNode.nodeType === Node.TEXT_NODE) {
      textNode = focusNode;
    } else if (focusNode.childNodes && focusNode.childNodes.length > 0) {
      const child = focusNode.childNodes[Math.max(0, focusOffset - 1)];
      if (child && child.nodeType === Node.TEXT_NODE) {
        textNode = child;
        offsetInTextNode = child.textContent.length;
      }
    }

    if (!textNode || typeof textNode.textContent !== "string") return;

    const text = textNode.textContent;
    const beforeCaret = text.slice(0, offsetInTextNode);
    let matchedShortcut = null;
    let rawExpansion = "";

    for (const [shortcut, expansion] of macroMap.entries()) {
      if (typeof shortcut === "string" && shortcut.length > 0 && beforeCaret.endsWith(shortcut)) {
        matchedShortcut = shortcut;
        rawExpansion = expansion || "";
        break;
      }
    }

    if (!matchedShortcut) return;

    const shortcutLength = matchedShortcut.length;
    const replaceFromOffset = offsetInTextNode - shortcutLength;
    const replaceToOffset = offsetInTextNode;

    function performExpansion(finalExpansion) {
      const currentSel = document.getSelection();
      if (!currentSel || !currentSel.focusNode) return;

      if (
        currentSel.focusNode !== textNode ||
        currentSel.focusOffset !== focusOffset ||
        !currentSel.isCollapsed
      ) {
        return;
      }

      const range = document.createRange();
      range.setStart(textNode, replaceFromOffset);
      range.setEnd(textNode, replaceToOffset);

      currentSel.removeAllRanges();
      currentSel.addRange(range);

      const textToInsert = finalExpansion + triggerChar;
      document.execCommand("insertText", false, textToInsert);
    }

    event.preventDefault();
    resolveTemplate(rawExpansion).then(performExpansion);
  }

  // Attach global listeners
  document.addEventListener("keydown", handleKeyDown, true);
  document.addEventListener("keydown", handleKeyDown, false);

  // Direct listeners for dynamic inputs
  document.addEventListener("focusin", (event) => {
    const el = event.target;
    if (isEditableElement(el) && !el.dataset.keysListenerAttached) {
      el.dataset.keysListenerAttached = "true";
      el.addEventListener("keydown", handleKeyDown, true);
    }
  }, true);
})();
