/**
 * UI Module for La Cale Torrent Validator
 * Renders the validation panel
 */

const ValidatorUI = {
  panel: null,
  toggleBtn: null,
  isHidden: false,
  scrollHandler: null,

  /**
   * Initialize and render the UI
   * @param {Object} results Validation results
   */
  render(results) {
    // Remove existing panel if any
    this.remove();

    // Load hidden state from localStorage
    this.isHidden = localStorage.getItem('lc-validator-hidden') === 'true';

    // Create main panel
    this.panel = document.createElement('div');
    this.panel.id = 'lc-validator-panel';
    this.panel.className = 'lc-validator-panel' + (this.isHidden ? ' lc-hidden' : '');

    // Build panel content
    this.panel.innerHTML = this.buildPanelHTML(results);

    // Add to page
    document.body.appendChild(this.panel);

    // Create toggle button
    this.createToggleButton();

    // Apply body class for content push
    this.updateBodyClass();

    // Setup scroll listener for dynamic positioning
    this.setupScrollListener();

    // Attach event listeners
    this.attachEventListeners(results);
  },

  /**
   * Remove the panel and toggle button
   */
  remove() {
    const existing = document.getElementById('lc-validator-panel');
    if (existing) {
      existing.remove();
    }
    const existingBtn = document.getElementById('lc-validator-toggle-btn');
    if (existingBtn) {
      existingBtn.remove();
    }
    // Remove body class
    document.body.classList.remove('lc-validator-open');
    // Remove scroll listener
    if (this.scrollHandler) {
      window.removeEventListener('scroll', this.scrollHandler);
      this.scrollHandler = null;
    }
    this.panel = null;
    this.toggleBtn = null;
  },

  /**
   * Create the toggle button
   */
  createToggleButton() {
    this.toggleBtn = document.createElement('button');
    this.toggleBtn.id = 'lc-validator-toggle-btn';
    this.toggleBtn.className = 'lc-validator-toggle-btn' + (this.isHidden ? ' lc-panel-hidden' : '');
    this.toggleBtn.title = this.isHidden ? 'Ouvrir le validateur' : 'Fermer le validateur';
    this.toggleBtn.innerHTML = '<span class="lc-toggle-icon">❯</span>';

    this.toggleBtn.addEventListener('click', () => this.togglePanel());

    document.body.appendChild(this.toggleBtn);
  },

  /**
   * Toggle panel visibility
   */
  togglePanel() {
    this.isHidden = !this.isHidden;

    // Update panel
    if (this.panel) {
      this.panel.classList.toggle('lc-hidden', this.isHidden);
    }

    // Update toggle button
    if (this.toggleBtn) {
      this.toggleBtn.classList.toggle('lc-panel-hidden', this.isHidden);
      this.toggleBtn.title = this.isHidden ? 'Ouvrir le validateur' : 'Fermer le validateur';
    }

    // Update body class to push page content
    document.body.classList.toggle('lc-validator-open', !this.isHidden);

    // Save state to localStorage
    localStorage.setItem('lc-validator-hidden', this.isHidden);
  },

  /**
   * Apply body class based on current state
   */
  updateBodyClass() {
    document.body.classList.toggle('lc-validator-open', !this.isHidden);
  },

  /**
   * Update panel position based on scroll
   */
  updatePanelPosition() {
    if (!this.panel || !this.toggleBtn) return;

    // Header height (sticky) + margin
    const headerHeight = 96; // 64px header + 32px margin
    // Extra offset when at top of page (freeleech banner + padding)
    const topOffset = 132;
    // Threshold where the extra content has scrolled away
    const scrollThreshold = topOffset - headerHeight;

    const scrollY = window.scrollY;
    let newTop;

    if (scrollY >= scrollThreshold) {
      // Scrolled past the banner/padding, stick to header
      newTop = headerHeight;
    } else {
      // At top, account for banner and padding
      newTop = topOffset - scrollY;
    }

    this.panel.style.top = `${newTop}px`;
    this.panel.style.height = `calc(100vh - ${newTop}px)`;
    this.toggleBtn.style.top = '50%';
  },

  /**
   * Setup scroll listener
   */
  setupScrollListener() {
    // Remove existing listener if any
    if (this.scrollHandler) {
      window.removeEventListener('scroll', this.scrollHandler);
    }

    // Create handler
    this.scrollHandler = () => this.updatePanelPosition();

    // Attach listener
    window.addEventListener('scroll', this.scrollHandler, { passive: true });

    // Initial position update
    this.updatePanelPosition();
  },

  /**
   * Build panel HTML
   * @param {Object} results Validation results
   * @returns {string} HTML string
   */
  buildPanelHTML(results) {
    const overallStatus = this.getOverallStatus(results);

    return `
      <div class="lc-validator-header">
        <span class="lc-validator-title">Validation Report</span>
      </div>

      <div class="lc-validator-content" id="lc-validator-content">
        <div class="lc-validator-status lc-status-${overallStatus}">
          ${this.getStatusIcon(overallStatus)} ${this.getStatusText(overallStatus)}
        </div>

        <div class="lc-validator-checklist">
          ${this.buildChecklistItem('Titre', results.title)}
          ${this.buildChecklistItem('Tags', results.tags)}
          ${this.buildChecklistItem('NFO', results.nfo)}
          ${this.buildChecklistItem('Prez', results.description)}
          ${this.buildChecklistItem('Fichiers', results.files)}
        </div>

        ${this.buildIssuesAndMessageSection(results)}

        ${this.buildTechnicalDetailsSection(results)}

        <div class="lc-validator-footer">
          <button id="lc-refresh-btn" class="lc-validator-refresh-btn">Rafraîchir</button>
        </div>
      </div>
    `;
  },

  /**
   * Build a checklist item
   * @param {string} label Item label
   * @param {Object} result Validation result for this item
   * @returns {string} HTML string
   */
  buildChecklistItem(label, result) {
    const status = result ? result.status : STATUS.WARNING;
    const icon = this.getStatusIcon(status);
    const statusClass = status === STATUS.OK ? 'lc-item-ok' : status === STATUS.WARNING ? 'lc-item-warning' : 'lc-item-error';

    return `
      <div class="lc-validator-check-item ${statusClass}" data-check="${label.toLowerCase()}">
        <span class="lc-validator-check-icon">${icon}</span>
        <span class="lc-validator-check-label">${label}</span>
        <span class="lc-validator-check-status lc-status-${status}">
          ${status === STATUS.OK ? 'OK' : status === STATUS.WARNING ? 'Attention' : 'Erreur'}
        </span>
      </div>
    `;
  },

  /**
   * Build details content
   * @param {Object} results All validation results
   * @returns {string} HTML string
   */
  buildDetailsContent(results) {
    const sections = [];

    // Issues and warnings first
    const allIssues = this.collectAllIssues(results);
    if (allIssues.length > 0) {
      sections.push(`
        <div class="lc-detail-group lc-issues-list">
          <div class="lc-detail-title">Problèmes détectés</div>
          <ul class="lc-detail-issues">
            ${allIssues.map(issue => `<li class="lc-issue-${issue.type}">${issue.text}</li>`).join('')}
          </ul>
        </div>
      `);
    }

    // Title details
    if (results.title && results.title.parsed) {
      sections.push(`
        <div class="lc-detail-group">
          <div class="lc-detail-title">Titre analysé</div>
          <div class="lc-detail-content">${TitleValidator.getSummary(results.title.parsed)}</div>
        </div>
      `);
    }

    // NFO details
    if (results.nfo && results.nfo.parsed) {
      sections.push(`
        <div class="lc-detail-group">
          <div class="lc-detail-title">NFO détecté</div>
          <div class="lc-detail-content">${NFOValidator.getSummary(results.nfo)}</div>
        </div>
      `);
    }

    // Tags details
    if (results.tags) {
      sections.push(`
        <div class="lc-detail-group">
          <div class="lc-detail-title">Tags détectés</div>
          <div class="lc-detail-content">${TagsValidator.getSummary(results.tags)}</div>
        </div>
      `);
    }

    // Files details
    if (results.files) {
      sections.push(`
        <div class="lc-detail-group">
          <div class="lc-detail-title">Fichiers</div>
          <div class="lc-detail-content">${FilesValidator.getSummary(results.files)}</div>
        </div>
      `);
    }

    return sections.join('') || '<div class="lc-no-details">Aucun détail disponible</div>';
  },

  /**
   * Build the issues and message section combined
   * Shows detected problems and message to copy
   * @param {Object} results Validation results
   * @returns {string} HTML string or empty string
   */
  buildIssuesAndMessageSection(results) {
    const allIssues = this.collectAllIssues(results);
    const message = MessageGenerator.generate(results, results.title?.parsed?.raw || '');

    // Don't show section if no issues
    if (allIssues.length === 0 && !message) {
      return '';
    }

    let issuesList = '';
    if (allIssues.length > 0) {
      issuesList = `
        <div class="lc-issues-list">
          <div class="lc-detail-title">Problèmes détectés</div>
          <ul class="lc-detail-issues">
            ${allIssues.map(issue => `<li class="lc-issue-${issue.type}">${issue.text}</li>`).join('')}
          </ul>
        </div>
      `;
    }

    let messageBlock = '';
    if (message) {
      messageBlock = `
        <div class="lc-message-block">
          <div class="lc-detail-title">Message</div>
          <textarea id="lc-message-textarea" class="lc-validator-textarea" readonly>${message}</textarea>
          <button id="lc-copy-btn" class="lc-validator-copy-btn">Copier le message</button>
        </div>
      `;
    }

    return `
      <div class="lc-validator-section lc-issues-section" id="lc-section-issues">
        <div class="lc-validator-section-header" data-section="issues">
          <span>Validation</span>
          <span class="lc-validator-toggle">▼</span>
        </div>
        <div class="lc-validator-section-content" id="lc-issues-content">
          ${issuesList}
          ${messageBlock}
        </div>
      </div>
    `;
  },

  /**
   * Build the technical details section
   * Shows parsed title, NFO info, tags, files
   * @param {Object} results Validation results
   * @returns {string} HTML string
   */
  buildTechnicalDetailsSection(results) {
    const sections = [];

    // Title details
    if (results.title && results.title.parsed) {
      sections.push(`
        <div class="lc-detail-group" data-check="titre">
          <div class="lc-detail-title">Titre analysé</div>
          <div class="lc-detail-content">${TitleValidator.getSummary(results.title.parsed)}</div>
        </div>
      `);
    }

    // NFO details
    if (results.nfo && results.nfo.parsed) {
      sections.push(`
        <div class="lc-detail-group" data-check="nfo">
          <div class="lc-detail-title">NFO détecté</div>
          <div class="lc-detail-content">${NFOValidator.getSummary(results.nfo)}</div>
        </div>
      `);
    }

    // Tags details
    if (results.tags) {
      sections.push(`
        <div class="lc-detail-group" data-check="tags">
          <div class="lc-detail-title">Tags détectés</div>
          <div class="lc-detail-content">${TagsValidator.getSummary(results.tags)}</div>
        </div>
      `);
    }

    // Files details
    if (results.files) {
      sections.push(`
        <div class="lc-detail-group" data-check="fichiers">
          <div class="lc-detail-title">Fichiers</div>
          <div class="lc-detail-content">${FilesValidator.getSummary(results.files)}</div>
        </div>
      `);
    }

    if (sections.length === 0) {
      return '';
    }

    return `
      <div class="lc-validator-section lc-details-section" id="lc-section-details">
        <div class="lc-validator-section-header" data-section="details">
          <span>Détails techniques</span>
          <span class="lc-validator-toggle">▼</span>
        </div>
        <div class="lc-validator-section-content" id="lc-details-content">
          ${sections.join('')}
        </div>
      </div>
    `;
  },

  /**
   * Build the message section (only if there are issues)
   * @param {Object} results Validation results
   * @returns {string} HTML string or empty string
   * @deprecated Use buildIssuesAndMessageSection instead
   */
  buildMessageSection(results) {
    const message = MessageGenerator.generate(results, results.title?.parsed?.raw || '');

    // Don't show message section if no issues
    if (!message) {
      return '';
    }

    return `
      <div class="lc-validator-section" id="lc-section-message">
        <div class="lc-validator-section-header" data-section="message">
          <span>Message</span>
          <span class="lc-validator-toggle">▼</span>
        </div>
        <div class="lc-validator-section-content" id="lc-message-content">
          <textarea id="lc-message-textarea" class="lc-validator-textarea" readonly>${message}</textarea>
          <button id="lc-copy-btn" class="lc-validator-copy-btn">Copier le message</button>
        </div>
      </div>
    `;
  },

  /**
   * Collect all issues and warnings from results
   * @param {Object} results All validation results
   * @returns {Array} Array of issues with formatted text including category prefix
   */
  collectAllIssues(results) {
    const issues = [];

    // Category labels for display
    const categoryLabels = {
      title: 'Titre',
      tags: 'Tags',
      nfo: 'NFO',
      description: 'Prez',
      files: 'Fichiers'
    };

    for (const [key, result] of Object.entries(results)) {
      if (!result) continue;

      const label = categoryLabels[key] || key;

      if (result.issues) {
        for (const issue of result.issues) {
          issues.push({ type: 'error', category: key, text: `${label} : ${issue}` });
        }
      }
      if (result.warnings) {
        for (const warning of result.warnings) {
          issues.push({ type: 'warning', category: key, text: `${label} : ${warning}` });
        }
      }
    }

    return issues;
  },

  /**
   * Get overall status from all results
   * @param {Object} results All validation results
   * @returns {string} Overall status
   */
  getOverallStatus(results) {
    let hasError = false;
    let hasWarning = false;

    for (const result of Object.values(results)) {
      if (result?.status === STATUS.ERROR) hasError = true;
      if (result?.status === STATUS.WARNING) hasWarning = true;
    }

    if (hasError) return STATUS.ERROR;
    if (hasWarning) return STATUS.WARNING;
    return STATUS.OK;
  },

  /**
   * Get status icon
   * @param {string} status Status value
   * @returns {string} Emoji icon
   */
  getStatusIcon(status) {
    switch (status) {
      case STATUS.OK: return '🟢';
      case STATUS.WARNING: return '🟡';
      case STATUS.ERROR: return '🔴';
      default: return '⚪';
    }
  },

  /**
   * Get status text
   * @param {string} status Status value
   * @returns {string} Status text
   */
  getStatusText(status) {
    switch (status) {
      case STATUS.OK: return 'Validation réussie';
      case STATUS.WARNING: return 'Avertissements détectés';
      case STATUS.ERROR: return 'Erreurs à corriger';
      default: return 'Statut inconnu';
    }
  },

  /**
   * Attach event listeners
   * @param {Object} results Validation results (for refresh)
   */
  attachEventListeners(results) {
    // Copy button
    const copyBtn = document.getElementById('lc-copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => this.copyMessage());
    }

    // Refresh button
    const refreshBtn = document.getElementById('lc-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        // Dispatch custom event for refresh
        document.dispatchEvent(new CustomEvent('lc-validator-refresh'));
      });
    }

    // Section toggles
    const sectionHeaders = document.querySelectorAll('.lc-validator-section-header');
    sectionHeaders.forEach(header => {
      header.addEventListener('click', () => {
        const section = header.getAttribute('data-section');
        this.toggleSection(section);
      });
    });

    // Checklist item clicks (show details)
    const checkItems = document.querySelectorAll('.lc-validator-check-item');
    checkItems.forEach(item => {
      item.addEventListener('click', () => {
        const check = item.getAttribute('data-check');
        this.highlightDetails(check);
      });
    });
  },

  /**
   * Toggle section visibility
   * @param {string} section Section name
   */
  toggleSection(section) {
    const sectionEl = document.getElementById(`lc-section-${section}`);
    const header = document.querySelector(`[data-section="${section}"]`);

    if (sectionEl && header) {
      const isCollapsed = sectionEl.classList.contains('collapsed');
      sectionEl.classList.toggle('collapsed');
      const toggle = header.querySelector('.lc-validator-toggle');
      if (toggle) {
        toggle.textContent = isCollapsed ? '▼' : '▶';
      }
    }
  },

  /**
   * Copy message to clipboard
   */
  copyMessage() {
    const textarea = document.getElementById('lc-message-textarea');
    const copyBtn = document.getElementById('lc-copy-btn');

    if (textarea) {
      navigator.clipboard.writeText(textarea.value).then(() => {
        if (copyBtn) {
          const originalText = copyBtn.textContent;
          copyBtn.textContent = 'Copié !';
          copyBtn.classList.add('lc-copied');
          setTimeout(() => {
            copyBtn.textContent = originalText;
            copyBtn.classList.remove('lc-copied');
          }, 2000);
        }
      }).catch(err => {
        console.error('Failed to copy:', err);
        // Fallback
        textarea.select();
        document.execCommand('copy');
      });
    }
  },

  /**
   * Highlight details for a specific check
   * @param {string} check Check name
   */
  highlightDetails(check) {
    // Expand details section if collapsed
    const detailsSection = document.getElementById('lc-section-details');
    if (detailsSection && detailsSection.classList.contains('collapsed')) {
      this.toggleSection('details');
    }

    // Scroll to relevant detail group
    const detailGroups = document.querySelectorAll('.lc-detail-group');
    detailGroups.forEach(group => {
      group.classList.remove('lc-highlighted');
    });

    // Add highlight effect
    const targetGroup = document.querySelector(`.lc-detail-group[data-check="${check}"]`);
    if (targetGroup) {
      targetGroup.classList.add('lc-highlighted');
      targetGroup.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  },

  /**
   * Show loading state
   */
  showLoading() {
    // Load hidden state from localStorage
    this.isHidden = localStorage.getItem('lc-validator-hidden') === 'true';

    if (!this.panel) {
      this.panel = document.createElement('div');
      this.panel.id = 'lc-validator-panel';
      this.panel.className = 'lc-validator-panel' + (this.isHidden ? ' lc-hidden' : '');
      document.body.appendChild(this.panel);
    }

    // Create toggle button if not exists
    if (!this.toggleBtn) {
      this.createToggleButton();
    }

    this.panel.innerHTML = `
      <div class="lc-validator-header">
        <span class="lc-validator-title">Validation Report</span>
      </div>
      <div class="lc-validator-content">
        <div class="lc-validator-loading">
          <div class="lc-loading-spinner"></div>
          <span>Analyse en cours...</span>
        </div>
      </div>
    `;

    // Apply body class for content push
    this.updateBodyClass();

    // Setup scroll listener
    this.setupScrollListener();
  },

  /**
   * Show error state
   * @param {string} message Error message
   */
  showError(message) {
    // Load hidden state from localStorage
    this.isHidden = localStorage.getItem('lc-validator-hidden') === 'true';

    if (!this.panel) {
      this.panel = document.createElement('div');
      this.panel.id = 'lc-validator-panel';
      this.panel.className = 'lc-validator-panel' + (this.isHidden ? ' lc-hidden' : '');
      document.body.appendChild(this.panel);
    }

    // Create toggle button if not exists
    if (!this.toggleBtn) {
      this.createToggleButton();
    }

    this.panel.innerHTML = `
      <div class="lc-validator-header">
        <span class="lc-validator-title">Validation Report</span>
      </div>
      <div class="lc-validator-content">
        <div class="lc-validator-error">
          <span class="lc-error-icon">⚠️</span>
          <span class="lc-error-message">${message}</span>
        </div>
        <button id="lc-refresh-btn" class="lc-validator-refresh-btn">Réessayer</button>
      </div>
    `;

    // Apply body class for content push
    this.updateBodyClass();

    // Setup scroll listener
    this.setupScrollListener();

    // Re-attach listeners
    document.getElementById('lc-refresh-btn')?.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('lc-validator-refresh'));
    });
  }
};
