document.addEventListener('DOMContentLoaded', () => {
  const macrosListEl = document.getElementById('macrosList');
  const macroCountEl = document.getElementById('macroCount');
  const shortcutInput = document.getElementById('shortcutInput');
  const expansionInput = document.getElementById('expansionInput');
  const addMacroForm = document.getElementById('addMacroForm');
  const clearAllBtn = document.getElementById('clearAllBtn');
  const recordToggle = document.getElementById('recordToggle');

  let macros = [];
  let isRecording = false;

  // Load macros from storage
  function loadMacros() {
    chrome.storage.local.get({ macros: [] }, (data) => {
      macros = Array.isArray(data.macros) ? data.macros : [];
      renderMacros();
      updateCount();
    });
  }

  // Save macros to storage
  function saveMacros(newMacros, callback) {
    chrome.storage.local.set({ macros: newMacros }, () => {
      macros = newMacros;
      renderMacros();
      updateCount();
      if (callback) callback();
    });
  }

  // Update macro count badge
  function updateCount() {
    if (macroCountEl) {
      macroCountEl.textContent = macros.length;
    }
  }

  // Render aliases/macros list
  function renderMacros() {
    macrosListEl.innerHTML = '';

    if (!macros.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No keys bound yet. Create your first alias above.';
      macrosListEl.appendChild(empty);
      return;
    }

    macros.forEach((macro, index) => {
      const item = document.createElement('div');
      item.className = 'macro-item';

      const content = document.createElement('div');
      content.className = 'macro-content';

      const shortcut = document.createElement('div');
      shortcut.className = 'macro-shortcut';
      shortcut.textContent = macro.shortcut;

      const expansion = document.createElement('div');
      expansion.className = 'macro-expansion';
      expansion.textContent = macro.expansion;
      expansion.title = macro.expansion;

      content.appendChild(shortcut);
      content.appendChild(expansion);

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'macro-delete';
      deleteBtn.type = 'button';
      deleteBtn.textContent = '×';
      deleteBtn.title = 'Delete alias';
      deleteBtn.addEventListener('click', () => deleteMacro(index));

      item.appendChild(content);
      item.appendChild(deleteBtn);

      macrosListEl.appendChild(item);
    });
  }

  // Delete a macro
  function deleteMacro(index) {
    const next = macros.filter((_, i) => i !== index);
    saveMacros(next);
  }

  // Clear all macros
  function clearAllMacros() {
    if (!macros.length) return;
    const confirmed = confirm(`Reset all ${macros.length} keys? This cannot be undone.`);
    if (!confirmed) return;
    saveMacros([]);
  }

  // Handle form submit (create / update alias)
  addMacroForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const shortcut = (shortcutInput.value || '').trim();
    const expansion = (expansionInput.value || '').trim();

    if (!shortcut || !expansion) {
      alert('Both shortcut and replacement text are required.');
      return;
    }

    if (!shortcut.startsWith('/')) {
      alert('Shortcuts must start with "/". Example: /email');
      return;
    }

    if (shortcut.length < 2) {
      alert('Shortcut must be at least 2 characters.');
      return;
    }

    const existingIndex = macros.findIndex((m) => m.shortcut === shortcut);

    if (existingIndex !== -1) {
      const overwrite = confirm(`Alias "${shortcut}" already exists. Overwrite it?`);
      if (!overwrite) return;

      const next = [...macros];
      next[existingIndex] = { shortcut, expansion };
      saveMacros(next, () => {
        shortcutInput.value = '';
        expansionInput.value = '';
        expansionInput.style.height = 'auto';
        shortcutInput.focus();
      });
      return;
    }

    const next = [...macros, { shortcut, expansion }];
    saveMacros(next, () => {
      shortcutInput.value = '';
      expansionInput.value = '';
      expansionInput.style.height = 'auto';
      shortcutInput.focus();
    });
  });

  // Clear All / Reset button
  clearAllBtn.addEventListener('click', (e) => {
    e.preventDefault();
    clearAllMacros();
  });

  // Small UX improvement: Enter in shortcut focuses expansion
  shortcutInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      expansionInput.focus();
    }
  });

  // Recording toggle
  if (recordToggle) {
    recordToggle.addEventListener('change', (e) => {
      isRecording = e.target.checked;
    });
  }

  // Handle special keys in expansion field when recording
  expansionInput.addEventListener('keydown', (e) => {
    // If recording is ON, handle Tab and Enter specially
    if (isRecording) {
      if (e.key === 'Tab') {
        e.preventDefault();
        insertTextAtCursor(expansionInput, '{{tab}}');
        return;
      }
      
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        insertTextAtCursor(expansionInput, '{{enter}}');
        return;
      }
    } else {
      // Normal behavior when not recording
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        addMacroForm.requestSubmit();
      }
    }
  });

  // Helper function to insert text at cursor position
  function insertTextAtCursor(textarea, text) {
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;
    
    textarea.value = value.substring(0, start) + text + value.substring(end);
    
    // Move cursor after inserted text
    const newPos = start + text.length;
    textarea.selectionStart = newPos;
    textarea.selectionEnd = newPos;
    
    // Auto-resize after insertion
    autoResizeTextarea(textarea);
    
    // Trigger input event for any listeners
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Auto-resize textarea (1-3 rows)
  function autoResizeTextarea(textarea) {
    // Reset height to auto to get accurate scrollHeight
    textarea.style.height = 'auto';
    
    // Calculate max height for 3 rows (line-height * 3 + padding)
    const lineHeight = parseFloat(getComputedStyle(textarea).lineHeight) || 18.2; // 13px * 1.4
    const padding = 24; // 12px top + 12px bottom
    const maxHeight = lineHeight * 3 + padding;
    
    // Set height based on content, but cap at maxHeight
    const scrollHeight = textarea.scrollHeight;
    textarea.style.height = Math.min(scrollHeight, maxHeight) + 'px';
  }

  // Auto-resize expansion input on input
  expansionInput.addEventListener('input', () => {
    autoResizeTextarea(expansionInput);
  });

  // Initial load
  loadMacros();
});

