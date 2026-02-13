document.addEventListener('DOMContentLoaded', () => {
  const macrosListEl = document.getElementById('macrosList');
  const macroCountEl = document.getElementById('macroCount');
  const shortcutInput = document.getElementById('shortcutInput');
  const expansionInput = document.getElementById('expansionInput');
  const addMacroForm = document.getElementById('addMacroForm');
  const clearAllBtn = document.getElementById('clearAllBtn');
  const recordToggle = document.getElementById('recordToggle');
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importModal = document.getElementById('importModal');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const importInput = document.getElementById('importInput');
  const loadJsonBtn = document.getElementById('loadJsonBtn');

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
      if (chrome.runtime.lastError) {
        alert('Error saving data: ' + chrome.runtime.lastError.message);
        return;
      }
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
    if (!macros.length) {
      alert('No keys to reset.');
      return;
    }
    
    const countBeforeReset = macros.length;
    
    saveMacros([], () => {
      alert(`All ${countBeforeReset} key(s) have been reset.`);
    });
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
  if (clearAllBtn) {
    clearAllBtn.addEventListener('click', (e) => {
      e.preventDefault();
      clearAllMacros();
    });
  }

  // Export button - Copy JSON to clipboard
  exportBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    
    if (macros.length === 0) {
      alert('No keys to export. Add some shortcuts first.');
      return;
    }

    const jsonString = JSON.stringify(macros, null, 2);
    
    try {
      await navigator.clipboard.writeText(jsonString);
      
      // Visual feedback
      const originalText = exportBtn.textContent;
      exportBtn.textContent = 'COPIED!';
      exportBtn.style.color = 'var(--text-main)';
      
      setTimeout(() => {
        exportBtn.textContent = originalText;
        exportBtn.style.color = '';
      }, 2000);
    } catch (err) {
      alert('Failed to copy. Please try again.');
    }
  });

  // Import button - Show modal
  if (importBtn) {
    importBtn.addEventListener('click', (e) => {
      e.preventDefault();
      importModal.style.display = 'flex';
      importInput.value = '';
      importInput.focus();
    });
  }

  // Close modal button
  closeModalBtn.addEventListener('click', () => {
    importModal.style.display = 'none';
  });

  // Close modal on background click
  importModal.addEventListener('click', (e) => {
    if (e.target === importModal) {
      importModal.style.display = 'none';
    }
  });

  // Close modal on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && importModal.style.display === 'flex') {
      importModal.style.display = 'none';
    }
  });

  // Load JSON button - Parse and import keys
  if (loadJsonBtn) {
    loadJsonBtn.addEventListener('click', (e) => {
      e.preventDefault();
      
      const jsonText = importInput.value.trim();
      
      if (!jsonText) {
        alert('Please paste JSON data first.');
        return;
      }

      try {
        const parsed = JSON.parse(jsonText);
        
        // Validate structure
        if (!Array.isArray(parsed)) {
          alert('Invalid format: JSON must be an array of objects.');
          return;
        }

        // Validate each item
        const isValid = parsed.every(item => 
          item && 
          typeof item === 'object' && 
          typeof item.shortcut === 'string' && 
          typeof item.expansion === 'string' &&
          item.shortcut.startsWith('/')
        );

        if (!isValid) {
          alert('Invalid format: Each item must have "shortcut" (starting with /) and "expansion" fields.');
          return;
        }

        // Merge: Keep existing keys, add new ones, overwrite duplicates
        const merged = [...macros];
        
        parsed.forEach(newItem => {
          const existingIndex = merged.findIndex(m => m.shortcut === newItem.shortcut);
          if (existingIndex !== -1) {
            merged[existingIndex] = newItem; // Overwrite
          } else {
            merged.push(newItem); // Add new
          }
        });

        // Save merged data (no confirmation needed - user can see registry before importing)
        saveMacros(merged, () => {
          importModal.style.display = 'none';
          importInput.value = '';
          
          // Show success feedback
          const addedCount = parsed.length;
          const totalCount = merged.length;
          const wasAdded = totalCount - macros.length;
          const wasUpdated = addedCount - wasAdded;
          
          let successMsg = `Import complete!\n\n`;
          if (wasAdded > 0) successMsg += `• Added: ${wasAdded} new key(s)\n`;
          if (wasUpdated > 0) successMsg += `• Updated: ${wasUpdated} existing key(s)\n`;
          successMsg += `\nTotal keys: ${totalCount}`;
          
          alert(successMsg);
        });

      } catch (err) {
        alert('Invalid JSON format. Please check your input and try again.\n\nError: ' + err.message);
      }
    });
  }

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

