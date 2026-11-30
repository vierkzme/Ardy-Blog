(() => {
  const feedbackEl = document.getElementById('dashboard-feedback');
  const dialog = document.getElementById('delete-confirm-dialog');
  const targetTitleEl = document.getElementById('delete-target-title');
  const cancelBtn = document.getElementById('delete-cancel-btn');
  const confirmBtn = document.getElementById('delete-confirm-btn');

  let pendingDeleteId = null;

  const showFeedback = (message, type) => {
    if (!feedbackEl) return;
    feedbackEl.textContent = message;
    feedbackEl.className =
      type === 'error'
        ? 'mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
        : 'mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300';
  };

  document.querySelectorAll('[data-action="toggle-status"]').forEach((btn) => {
    if (!(btn instanceof HTMLButtonElement)) return;
    btn.addEventListener('click', async () => {
      const postId = btn.dataset.postId;
      const nextStatus = btn.dataset.nextStatus;
      if (!postId || !nextStatus) return;

      btn.disabled = true;
      const originalText = btn.textContent;
      btn.textContent = 'Updating...';

      try {
        const response = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          showFeedback(data?.error || 'Failed to update article status.', 'error');
          btn.disabled = false;
          btn.textContent = originalText;
          return;
        }

        window.location.reload();
      } catch {
        showFeedback('Network error while updating article status.', 'error');
        btn.disabled = false;
        btn.textContent = originalText;
      }
    });
  });

  document.querySelectorAll('[data-action="delete-post"]').forEach((btn) => {
    if (!(btn instanceof HTMLButtonElement)) return;
    btn.addEventListener('click', () => {
      pendingDeleteId = btn.dataset.postId || null;
      if (targetTitleEl) {
        targetTitleEl.textContent = `"${btn.dataset.postTitle || 'this article'}"`;
      }
      if (dialog instanceof HTMLDialogElement) {
        dialog.showModal();
      }
    });
  });

  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      pendingDeleteId = null;
      if (dialog instanceof HTMLDialogElement) {
        dialog.close();
      }
    });
  }

  if (confirmBtn instanceof HTMLButtonElement) {
    confirmBtn.addEventListener('click', async () => {
      if (!pendingDeleteId) return;

      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Deleting...';

      try {
        const response = await fetch(`/api/posts/${encodeURIComponent(pendingDeleteId)}`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok) {
          const data = await response.json().catch(() => null);
          if (dialog instanceof HTMLDialogElement) dialog.close();
          showFeedback(data?.error || 'Failed to delete article.', 'error');
          return;
        }

        window.location.reload();
      } catch {
        if (dialog instanceof HTMLDialogElement) dialog.close();
        showFeedback('Network error while deleting article.', 'error');
      } finally {
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Delete Permanently';
        pendingDeleteId = null;
      }
    });
  }
})();
