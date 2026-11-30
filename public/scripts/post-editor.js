(() => {
  const form = document.getElementById('post-editor-form');
  const titleInput = document.getElementById('post-title');
  const slugInput = document.getElementById('post-slug');
  const slugPreview = document.getElementById('slug-preview');
  const syncSlugBtn = document.getElementById('sync-slug-btn');
  const excerptInput = document.getElementById('post-excerpt');
  const excerptCounter = document.getElementById('excerpt-counter');
  const tagsInput = document.getElementById('post-tags');
  const tagsPreview = document.getElementById('tags-preview');
  const statusSelect = document.getElementById('post-status');
  const contentInput = document.getElementById('post-content');
  const previewOutput = document.getElementById('preview-output');
  const previewStatus = document.getElementById('preview-status');
  const statsEl = document.getElementById('editor-stats');
  const bannerEl = document.getElementById('editor-banner');
  const saveBtn = document.getElementById('editor-save-btn');
  const panesEl = document.getElementById('editor-panes');
  const writePane = document.getElementById('write-pane');
  const previewPane = document.getElementById('preview-pane');

  if (
    !(form instanceof HTMLFormElement) ||
    !(titleInput instanceof HTMLInputElement) ||
    !(slugInput instanceof HTMLInputElement) ||
    !(excerptInput instanceof HTMLTextAreaElement) ||
    !(tagsInput instanceof HTMLInputElement) ||
    !(statusSelect instanceof HTMLSelectElement) ||
    !(contentInput instanceof HTMLTextAreaElement)
  ) {
    return;
  }

  const mode = form.dataset.mode || 'create';
  const postId = form.dataset.postId || '';

  let slugManuallyEdited = mode === 'edit';
  let previewTimer;
  let previewController = null;

  const clientSlugify = (value) =>
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120);

  const normalizeClientTags = (value) => {
    const seen = new Set();
    const result = [];
    for (const raw of value.split(',')) {
      const tag = raw
        .trim()
        .toLowerCase()
        .replace(/[\s_]+/g, '-')
        .replace(/[^a-z0-9-]/g, '')
        .replace(/-+/g, '-')
        .replace(/^-+|-+$/g, '');
      if (tag && !seen.has(tag)) {
        seen.add(tag);
        result.push(tag);
      }
    }
    return result.slice(0, 10);
  };

  const updateSlugPreview = () => {
    if (!slugPreview) return;
    slugPreview.textContent = `/blog/${slugInput.value.trim() || 'your-slug'}`;
  };

  const renderTagPills = () => {
    if (!tagsPreview) return;
    tagsPreview.replaceChildren();
    const tags = normalizeClientTags(tagsInput.value);
    for (const tag of tags) {
      const span = document.createElement('span');
      span.className =
        'inline-flex items-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
      span.textContent = `#${tag}`;
      tagsPreview.appendChild(span);
    }
  };

  const updateExcerptCounter = () => {
    if (!excerptCounter) return;
    excerptCounter.textContent = `${excerptInput.value.length} / 500`;
  };

  const updateQuickStats = (wordCount, readingMinutes) => {
    if (!statsEl) return;
    if (typeof wordCount === 'number' && typeof readingMinutes === 'number') {
      statsEl.textContent = `${wordCount} words · ${readingMinutes} min read`;
      return;
    }
    const text = contentInput.value.trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const mins = Math.max(1, Math.ceil(words / 200));
    statsEl.textContent = `${words} words · ${mins} min read`;
  };

  const setBanner = (message, variant) => {
    if (!bannerEl) return;
    bannerEl.textContent = message;
    bannerEl.className =
      variant === 'error'
        ? 'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
        : 'rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300';
  };

  const clearErrors = () => {
    if (bannerEl) {
      bannerEl.classList.add('hidden');
      bannerEl.textContent = '';
    }
    for (const field of ['title', 'slug', 'status', 'excerpt', 'tags', 'content']) {
      const el = document.getElementById(`error-${field}`);
      if (el) {
        el.textContent = '';
        el.classList.add('hidden');
      }
    }
  };

  const showFieldErrors = (details) => {
    if (!details || typeof details !== 'object') return;
    for (const [field, messages] of Object.entries(details)) {
      const rootField = field.split('.')[0] || field;
      const el = document.getElementById(`error-${rootField}`);
      if (el && Array.isArray(messages) && messages[0]) {
        el.textContent = messages[0];
        el.classList.remove('hidden');
      }
    }
  };

  const fetchPreview = async () => {
    if (!previewOutput) return;
    const markdown = contentInput.value;

    if (!markdown.trim()) {
      previewOutput.replaceChildren();
      const emptyP = document.createElement('p');
      emptyP.className = 'text-sm text-zinc-400 italic';
      emptyP.textContent = 'Start typing Markdown to see the sanitized preview...';
      previewOutput.appendChild(emptyP);
      if (previewStatus) previewStatus.textContent = 'Ready';
      updateQuickStats(0, 1);
      return;
    }

    if (previewController) {
      previewController.abort();
    }
    previewController = new AbortController();
    if (previewStatus) previewStatus.textContent = 'Rendering...';

    try {
      const response = await fetch('/api/posts/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: markdown }),
        signal: previewController.signal,
      });

      if (!response.ok) {
        if (previewStatus) previewStatus.textContent = 'Preview error';
        return;
      }

      const data = await response.json();
      previewOutput.innerHTML = data.html || '';
      if (previewStatus) previewStatus.textContent = 'Synced';
      updateQuickStats(data.wordCount, data.readingTimeMinutes);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      if (previewStatus) previewStatus.textContent = 'Offline';
    }
  };

  const schedulePreview = () => {
    updateQuickStats();
    window.clearTimeout(previewTimer);
    previewTimer = window.setTimeout(() => {
      void fetchPreview();
    }, 250);
  };

  titleInput.addEventListener('input', () => {
    if (!slugManuallyEdited) {
      slugInput.value = clientSlugify(titleInput.value);
      updateSlugPreview();
    }
  });

  slugInput.addEventListener('input', () => {
    slugManuallyEdited = true;
    updateSlugPreview();
  });

  if (syncSlugBtn) {
    syncSlugBtn.addEventListener('click', () => {
      slugInput.value = clientSlugify(titleInput.value);
      slugManuallyEdited = false;
      updateSlugPreview();
    });
  }

  excerptInput.addEventListener('input', updateExcerptCounter);
  tagsInput.addEventListener('input', renderTagPills);
  contentInput.addEventListener('input', schedulePreview);

  const applyMarkdownSnippet = (tool) => {
    const start = contentInput.selectionStart;
    const end = contentInput.selectionEnd;
    const selected = contentInput.value.slice(start, end);
    let replacement = selected;
    let cursorOffset = 0;

    switch (tool) {
      case 'h2':
        replacement = `\n## ${selected || 'Section Heading'}\n`;
        break;
      case 'h3':
        replacement = `\n### ${selected || 'Subsection Heading'}\n`;
        break;
      case 'bold':
        replacement = `**${selected || 'bold text'}**`;
        cursorOffset = selected ? 0 : -2;
        break;
      case 'italic':
        replacement = `*${selected || 'italic text'}*`;
        cursorOffset = selected ? 0 : -1;
        break;
      case 'inline-code':
        replacement = `\`${selected || 'command'}\``;
        cursorOffset = selected ? 0 : -1;
        break;
      case 'code-block':
        replacement = `\n\`\`\`powershell\n${selected || '# Enter diagnostic command here'}\n\`\`\`\n`;
        break;
      case 'link':
        replacement = `[${selected || 'Link label'}](https://example.com)`;
        break;
      case 'quote':
        replacement = `\n> ${selected || 'Important troubleshooting note'}\n`;
        break;
      case 'list':
        replacement = `\n- ${selected || 'Checklist item'}\n`;
        break;
      default:
        return;
    }

    contentInput.setRangeText(replacement, start, end, 'end');
    if (cursorOffset !== 0) {
      const nextPos = contentInput.selectionEnd + cursorOffset;
      contentInput.setSelectionRange(nextPos, nextPos);
    }
    contentInput.focus();
    schedulePreview();
  };

  document.querySelectorAll('[data-md-tool]').forEach((btn) => {
    if (!(btn instanceof HTMLButtonElement)) return;
    btn.addEventListener('click', () => {
      const tool = btn.dataset.mdTool;
      if (tool) applyMarkdownSnippet(tool);
    });
  });

  const viewButtons = document.querySelectorAll('[data-view-mode]');
  const setViewMode = (view) => {
    viewButtons.forEach((btn) => {
      if (!(btn instanceof HTMLButtonElement)) return;
      const active = btn.dataset.viewMode === view;
      btn.className = active
        ? 'cursor-pointer rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white transition dark:bg-zinc-100 dark:text-zinc-950'
        : 'cursor-pointer rounded-md px-2.5 py-1 font-medium text-zinc-600 transition hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100';
    });

    if (!panesEl || !writePane || !previewPane) return;

    if (view === 'write') {
      panesEl.className = 'grid grid-cols-1';
      writePane.classList.remove('hidden');
      previewPane.classList.add('hidden');
    } else if (view === 'preview') {
      panesEl.className = 'grid grid-cols-1';
      writePane.classList.add('hidden');
      previewPane.classList.remove('hidden');
      void fetchPreview();
    } else {
      panesEl.className =
        'grid grid-cols-1 divide-y divide-zinc-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-zinc-800';
      writePane.classList.remove('hidden');
      previewPane.classList.remove('hidden');
      void fetchPreview();
    }
  };

  viewButtons.forEach((btn) => {
    if (!(btn instanceof HTMLButtonElement)) return;
    btn.addEventListener('click', () => {
      const view = btn.dataset.viewMode;
      if (view === 'write' || view === 'split' || view === 'preview') {
        setViewMode(view);
      }
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors();

    const payload = {
      title: titleInput.value.trim(),
      slug: slugInput.value.trim(),
      excerpt: excerptInput.value.trim(),
      tags: tagsInput.value,
      status: statusSelect.value,
      content: contentInput.value,
    };

    if (saveBtn instanceof HTMLButtonElement) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
    }

    try {
      const endpoint = mode === 'edit' ? `/api/posts/${encodeURIComponent(postId)}` : '/api/posts';
      const method = mode === 'edit' ? 'PUT' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setBanner(data?.error || 'Could not save article. Please check your inputs.', 'error');
        showFieldErrors(data?.details);
        return;
      }

      if (mode === 'create' && data?.post?.id) {
        window.location.href = `/admin/edit/${data.post.id}?saved=1`;
        return;
      }

      setBanner('Article saved successfully.', 'success');
    } catch {
      setBanner('Network error while saving article.', 'error');
    } finally {
      if (saveBtn instanceof HTMLButtonElement) {
        saveBtn.disabled = false;
        saveBtn.textContent = mode === 'edit' ? 'Save Changes' : 'Save Article';
      }
    }
  });

  const deleteTrigger = document.getElementById('editor-delete-trigger');
  const deleteDialog = document.getElementById('editor-delete-dialog');
  const deleteCancel = document.getElementById('editor-delete-cancel');
  const deleteConfirm = document.getElementById('editor-delete-confirm');

  if (deleteTrigger && deleteDialog instanceof HTMLDialogElement) {
    deleteTrigger.addEventListener('click', () => deleteDialog.showModal());
  }

  if (deleteCancel && deleteDialog instanceof HTMLDialogElement) {
    deleteCancel.addEventListener('click', () => deleteDialog.close());
  }

  if (deleteConfirm instanceof HTMLButtonElement) {
    deleteConfirm.addEventListener('click', async () => {
      if (!postId) return;
      deleteConfirm.disabled = true;
      deleteConfirm.textContent = 'Deleting...';

      try {
        const response = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
          setBanner(data?.error || 'Failed to delete article.', 'error');
          return;
        }

        window.location.href = '/admin';
      } catch {
        if (deleteDialog instanceof HTMLDialogElement) deleteDialog.close();
        setBanner('Network error while deleting article.', 'error');
      } finally {
        deleteConfirm.disabled = false;
        deleteConfirm.textContent = 'Delete Permanently';
      }
    });
  }

  renderTagPills();
  updateSlugPreview();
  updateExcerptCounter();
  updateQuickStats();

  if (new URLSearchParams(window.location.search).get('saved') === '1') {
    setBanner('Article created successfully.', 'success');
  }

  if (contentInput.value.trim()) {
    void fetchPreview();
  }
})();
