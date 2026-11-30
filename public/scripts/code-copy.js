(() => {
  const blocks = document.querySelectorAll('#article-content .code-block');
  blocks.forEach((block) => {
    if (block.querySelector('.code-block-header')) return;
    const codeEl = block.querySelector('pre code');
    if (!codeEl) return;

    const language = block.getAttribute('data-language') || 'text';

    const header = document.createElement('div');
    header.className = 'code-block-header';

    const langLabel = document.createElement('span');
    langLabel.className = 'code-block-lang';
    langLabel.textContent = language;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'copy-code-btn';
    copyBtn.textContent = 'Copy Code';
    copyBtn.setAttribute('aria-label', `Copy ${language} code to clipboard`);

    copyBtn.addEventListener('click', async () => {
      const text = codeEl.textContent || '';
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = 'Copied!';
        copyBtn.classList.add('copied');
        window.setTimeout(() => {
          copyBtn.textContent = 'Copy Code';
          copyBtn.classList.remove('copied');
        }, 2000);
      } catch {
        copyBtn.textContent = 'Copy failed';
        window.setTimeout(() => {
          copyBtn.textContent = 'Copy Code';
        }, 2000);
      }
    });

    header.appendChild(langLabel);
    header.appendChild(copyBtn);
    block.insertBefore(header, block.firstChild);
  });
})();
