document.addEventListener('DOMContentLoaded', () => {
  const macrosListEl = document.getElementById('macrosList');
  const macroCountEl = document.getElementById('macroCount');
  const shortcutInput = document.getElementById('shortcutInput');
  const expansionInput = document.getElementById('expansionInput');
  const addMacroForm = document.getElementById('addMacroForm');
  const clearAllBtn = document.getElementById('clearAllBtn');

  let macros = [];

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
        shortcutInput.focus();
      });
      return;
    }

    const next = [...macros, { shortcut, expansion }];
    saveMacros(next, () => {
      shortcutInput.value = '';
      expansionInput.value = '';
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

  // Enter in expansion submits the form (Shift+Enter allowed for newline if needed)
  expansionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      addMacroForm.requestSubmit();
    }
  });

  // Initial load
  loadMacros();
});

