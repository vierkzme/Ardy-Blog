(() => {
  const form = document.getElementById('post-editor-form');
  const titleInput = document.getElementById('post-title');
  const slugInput = document.getElementById('post-slug');
  const slugPreview = document.getElementById('slug-preview');
  const syncSlugBtn = document.getElementById('sync-slug-btn');
  const excerptInput = document.getElementById('post-excerpt');
  const excerptCounter = document.getElementById('excerpt-counter');
  const coverImageInput = document.getElementById('post-cover-image');
  const coverFileInput = document.getElementById('cover-file-input');
  const coverUploadBtn = document.getElementById('cover-upload-btn');
  const coverRemoveBtn = document.getElementById('cover-remove-btn');
  const coverPreviewWrap = document.getElementById('cover-preview-wrap');
  const coverPreviewImg = document.getElementById('cover-preview-img');
  const tagsInput = document.getElementById('post-tags');
  const tagsPreview = document.getElementById('tags-preview');
  const statusSelect = document.getElementById('post-status');
  const contentInput = document.getElementById('post-content');
  const inlineFileInput = document.getElementById('inline-file-input');
  const inlineUploadBtn = document.getElementById('inline-upload-btn');
  const uploadStatusEl = document.getElementById('upload-status');
  const mediaDrawer = document.getElementById('media-drawer');
  const mediaGrid = document.getElementById('media-grid');
  const mediaStatus = document.getElementById('media-status');
  const mediaRefreshBtn = document.getElementById('media-refresh-btn');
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
    !(coverImageInput instanceof HTMLInputElement) ||
    !(tagsInput instanceof HTMLInputElement) ||
    !(statusSelect instanceof HTMLSelectElement) ||
    !(contentInput instanceof HTMLTextAreaElement)
  ) {
    return;
  }

  const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
  const INTERNAL_IMAGE_REGEX = /^\/api\/images\/[a-f0-9]{32}$/;
  const ALLOWED_UPLOAD_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
  ]);

  const mode = form.dataset.mode || 'create';
  const postId = form.dataset.postId || '';

  let slugManuallyEdited = mode === 'edit';
  let previewTimer;
  let previewController = null;
  let mediaLoadedOnce = false;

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

  const isSafePreviewImageUrl = (value) => {
    if (!value) return false;
    if (INTERNAL_IMAGE_REGEX.test(value)) return true;
    if (value.startsWith('//') || /[\s\r\n\0]/.test(value)) return false;
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const updateCoverPreview = () => {
    const value = coverImageInput.value.trim();
    if (coverRemoveBtn) {
      coverRemoveBtn.classList.toggle('hidden', value.length === 0);
    }
    if (!coverPreviewWrap || !(coverPreviewImg instanceof HTMLImageElement)) return;

    if (isSafePreviewImageUrl(value)) {
      coverPreviewImg.src = value;
      coverPreviewWrap.classList.remove('hidden');
    } else {
      coverPreviewImg.removeAttribute('src');
      coverPreviewWrap.classList.add('hidden');
    }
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

  const setUploadStatus = (message, isError = false) => {
    if (!uploadStatusEl) return;
    uploadStatusEl.textContent = message;
    uploadStatusEl.className = isError
      ? 'font-medium text-red-600 dark:text-red-400'
      : '';
  };

  const clearErrors = () => {
    if (bannerEl) {
      bannerEl.classList.add('hidden');
      bannerEl.textContent = '';
    }
    for (const field of [
      'title',
      'slug',
      'status',
      'excerpt',
      'coverImage',
      'tags',
      'content',
    ]) {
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

  const insertTextAtCursor = (snippet) => {
    const start = contentInput.selectionStart;
    const end = contentInput.selectionEnd;
    contentInput.setRangeText(snippet, start, end, 'end');
    contentInput.focus();
    schedulePreview();
  };

  const sanitizeAltText = (filename) =>
    filename
      .replace(/\.[^.]+$/, '')
      .replace(/[\[\]()\r\n]/g, ' ')
      .trim() || 'image';

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const uploadImageFile = async (file) => {
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
      throw new Error(
        'Unsupported image type. Please upload PNG, JPEG, WebP, or GIF.',
      );
    }
    if (file.size === 0) {
      throw new Error('Selected image file is empty.');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('Image exceeds the 2 MB maximum file size.');
    }

    const body = new FormData();
    body.append('file', file);

    const response = await fetch('/api/images', {
      method: 'POST',
      body,
    });

    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.image?.url) {
      throw new Error(data?.error || 'Image upload failed.');
    }

    return data.image;
  };

  const loadMediaLibrary = async () => {
    if (!mediaGrid) return;
    if (mediaStatus) mediaStatus.textContent = 'Loading uploaded images...';

    try {
      const response = await fetch('/api/images');
      const data = await response.json().catch(() => null);
      if (!response.ok || !Array.isArray(data?.images)) {
        if (mediaStatus) {
          mediaStatus.textContent = data?.error || 'Could not load uploaded images.';
        }
        return;
      }

      mediaGrid.replaceChildren();
      if (data.images.length === 0) {
        if (mediaStatus) {
          mediaStatus.textContent = 'No uploaded images yet.';
        }
        return;
      }

      if (mediaStatus) {
        mediaStatus.textContent = `Showing ${data.images.length} uploaded image(s).`;
      }

      for (const item of data.images) {
        if (!isSafePreviewImageUrl(item.url)) continue;

        const card = document.createElement('div');
        card.className =
          'flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950';

        const imgWrap = document.createElement('div');
        imgWrap.className = 'aspect-video w-full overflow-hidden bg-zinc-200/50 dark:bg-zinc-900';

        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.filename || 'Uploaded image';
        img.loading = 'lazy';
        img.className = 'h-full w-full object-cover';
        imgWrap.appendChild(img);

        const body = document.createElement('div');
        body.className = 'flex flex-1 flex-col justify-between gap-2 p-2.5';

        const meta = document.createElement('div');
        const nameEl = document.createElement('p');
        nameEl.className = 'truncate text-xs font-medium text-zinc-800 dark:text-zinc-200';
        nameEl.textContent = item.filename || item.id;

        const sizeEl = document.createElement('p');
        sizeEl.className = 'text-[11px] text-zinc-500 dark:text-zinc-400';
        sizeEl.textContent = formatBytes(Number(item.sizeBytes) || 0);

        meta.appendChild(nameEl);
        meta.appendChild(sizeEl);

        const actions = document.createElement('div');
        actions.className = 'flex flex-wrap gap-1';

        const insertBtn = document.createElement('button');
        insertBtn.type = 'button';
        insertBtn.textContent = 'Insert';
        insertBtn.className =
          'cursor-pointer rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800';
        insertBtn.addEventListener('click', () => {
          const alt = sanitizeAltText(item.filename || 'image');
          insertTextAtCursor(`\n![${alt}](${item.url})\n`);
        });

        const coverBtn = document.createElement('button');
        coverBtn.type = 'button';
        coverBtn.textContent = 'Set Cover';
        coverBtn.className =
          'cursor-pointer rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800';
        coverBtn.addEventListener('click', () => {
          coverImageInput.value = item.url;
          updateCoverPreview();
          setUploadStatus('Cover image updated.');
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = 'Delete';
        delBtn.className =
          'cursor-pointer rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 transition hover:bg-red-50 dark:border-red-900/60 dark:bg-zinc-900 dark:text-red-400 dark:hover:bg-red-950/50';
        delBtn.addEventListener('click', async () => {
          if (!window.confirm(`Delete "${item.filename || item.id}" permanently?`)) {
            return;
          }
          delBtn.disabled = true;
          delBtn.textContent = '...';
          try {
            const delRes = await fetch(`/api/images/${encodeURIComponent(item.id)}`, {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
            });
            if (!delRes.ok) {
              const errData = await delRes.json().catch(() => null);
              setBanner(errData?.error || 'Failed to delete image.', 'error');
              return;
            }
            if (coverImageInput.value.trim() === item.url) {
              coverImageInput.value = '';
              updateCoverPreview();
            }
            await loadMediaLibrary();
          } catch {
            setBanner('Network error while deleting image.', 'error');
          }
        });

        actions.appendChild(insertBtn);
        actions.appendChild(coverBtn);
        actions.appendChild(delBtn);

        body.appendChild(meta);
        body.appendChild(actions);
        card.appendChild(imgWrap);
        card.appendChild(body);
        mediaGrid.appendChild(card);
      }
    } catch {
      if (mediaStatus) mediaStatus.textContent = 'Network error while loading images.';
    }
  };

  const handleInlineFiles = async (files) => {
    const fileList = Array.from(files || []).filter((f) => f && f.size > 0);
    if (fileList.length === 0) return;

    if (inlineUploadBtn instanceof HTMLButtonElement) {
      inlineUploadBtn.disabled = true;
    }

    try {
      for (const file of fileList) {
        setUploadStatus(`Uploading "${file.name}"...`);
        const uploaded = await uploadImageFile(file);
        const alt = sanitizeAltText(uploaded.filename || file.name);
        insertTextAtCursor(`\n![${alt}](${uploaded.url})\n`);
        setUploadStatus(`Uploaded "${uploaded.filename}" and inserted into article.`);
      }
      if (mediaLoadedOnce || (mediaDrawer instanceof HTMLDetailsElement && mediaDrawer.open)) {
        await loadMediaLibrary();
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Image upload failed.';
      setUploadStatus(msg, true);
      setBanner(msg, 'error');
    } finally {
      if (inlineUploadBtn instanceof HTMLButtonElement) {
        inlineUploadBtn.disabled = false;
      }
    }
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
  coverImageInput.addEventListener('input', updateCoverPreview);
  tagsInput.addEventListener('input', renderTagPills);
  contentInput.addEventListener('input', schedulePreview);

  if (coverUploadBtn && coverFileInput instanceof HTMLInputElement) {
    coverUploadBtn.addEventListener('click', () => coverFileInput.click());
    coverFileInput.addEventListener('change', async () => {
      const file = coverFileInput.files?.[0];
      coverFileInput.value = '';
      if (!file) return;

      if (coverUploadBtn instanceof HTMLButtonElement) {
        coverUploadBtn.disabled = true;
        coverUploadBtn.textContent = 'Uploading...';
      }
      try {
        const uploaded = await uploadImageFile(file);
        coverImageInput.value = uploaded.url;
        updateCoverPreview();
        setUploadStatus(`Cover image "${uploaded.filename}" uploaded.`);
        if (mediaLoadedOnce || (mediaDrawer instanceof HTMLDetailsElement && mediaDrawer.open)) {
          await loadMediaLibrary();
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Cover upload failed.';
        setBanner(msg, 'error');
      } finally {
        if (coverUploadBtn instanceof HTMLButtonElement) {
          coverUploadBtn.disabled = false;
          coverUploadBtn.textContent = 'Upload Cover';
        }
      }
    });
  }

  if (coverRemoveBtn) {
    coverRemoveBtn.addEventListener('click', () => {
      coverImageInput.value = '';
      updateCoverPreview();
    });
  }

  if (inlineUploadBtn && inlineFileInput instanceof HTMLInputElement) {
    inlineUploadBtn.addEventListener('click', () => inlineFileInput.click());
    inlineFileInput.addEventListener('change', async () => {
      const files = inlineFileInput.files ? Array.from(inlineFileInput.files) : [];
      inlineFileInput.value = '';
      await handleInlineFiles(files);
    });
  }

  contentInput.addEventListener('paste', (event) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    const imageFiles = [];
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      event.preventDefault();
      void handleInlineFiles(imageFiles);
    }
  });

  contentInput.addEventListener('dragover', (event) => {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
    }
  });

  contentInput.addEventListener('drop', (event) => {
    const files = event.dataTransfer?.files;
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length > 0) {
      event.preventDefault();
      void handleInlineFiles(imageFiles);
    }
  });

  if (mediaDrawer instanceof HTMLDetailsElement) {
    mediaDrawer.addEventListener('toggle', () => {
      if (mediaDrawer.open && !mediaLoadedOnce) {
        mediaLoadedOnce = true;
        void loadMediaLibrary();
      }
    });
  }

  if (mediaRefreshBtn) {
    mediaRefreshBtn.addEventListener('click', () => {
      mediaLoadedOnce = true;
      void loadMediaLibrary();
    });
  }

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
      case 'image':
        replacement = `![${selected || 'Image description'}](https://example.com/image.png)`;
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
      coverImage: coverImageInput.value.trim() || null,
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
  updateCoverPreview();
  updateQuickStats();

  if (new URLSearchParams(window.location.search).get('saved') === '1') {
    setBanner('Article created successfully.', 'success');
  }

  if (contentInput.value.trim()) {
    void fetchPreview();
  }
})();
