/**
 * Data Extractor for La Cale Torrent Pages
 * Extracts torrent information from Next.js hydration data or DOM fallback
 */

const TorrentExtractor = {
  /**
   * Main extraction function
   * @returns {Object} Extracted torrent data
   */
  extract() {
    // Try Next.js hydration data first
    const hydrationData = this.extractFromHydration();

    // Always extract from DOM as well for data that might not be in hydration
    const domData = this.extractFromDOM();

    if (hydrationData) {
      // Merge: prefer hydration data but use DOM fallback for missing fields
      // Always prefer DOM for tags and files as they're more reliably extracted
      return {
        title: hydrationData.title || domData.title,
        description: hydrationData.description || domData.description,
        nfo: hydrationData.nfo || domData.nfo,
        files: domData.files?.length > 0 ? domData.files : hydrationData.files,
        tags: domData.tags?.length > 0 ? domData.tags : hydrationData.tags,
        category: hydrationData.category || domData.category,
        torrentSize: domData.torrentSize,
        tmdb: domData.tmdb,
        source: 'hybrid'
      };
    }

    // Fallback to DOM extraction only
    return domData;
  },

  /**
   * Extract data from Next.js hydration scripts
   * @returns {Object|null} Torrent data or null if not found
   */
  extractFromHydration() {
    try {
      const scripts = document.querySelectorAll('script');
      let torrentData = null;

      for (const script of scripts) {
        const content = script.textContent || '';

        // Look for Next.js hydration pattern
        if (content.includes('self.__next_f.push')) {
          const matches = content.matchAll(/self\.__next_f\.push\(\s*\[\s*\d+\s*,\s*"(.+?)"\s*\]\s*\)/g);

          for (const match of matches) {
            try {
              // Decode the escaped JSON string
              let decoded = match[1]
                .replace(/\\"/g, '"')
                .replace(/\\n/g, '\n')
                .replace(/\\t/g, '\t')
                .replace(/\\\\/g, '\\');

              // Look for torrent data patterns
              if (decoded.includes('"name"') && (decoded.includes('"nfo"') || decoded.includes('"files"'))) {
                // Try to extract JSON objects from the decoded string
                const jsonMatches = decoded.matchAll(/\{[^{}]*"name"[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g);

                for (const jsonMatch of jsonMatches) {
                  try {
                    const parsed = JSON.parse(jsonMatch[0]);
                    if (parsed.name && (parsed.nfo || parsed.files)) {
                      torrentData = this.normalizeHydrationData(parsed);
                      break;
                    }
                  } catch (e) {
                    // Continue trying other matches
                  }
                }
              }
            } catch (e) {
              // Continue to next match
            }
          }
        }
      }

      return torrentData;
    } catch (e) {
      console.error('[La Cale Validator] Hydration extraction failed:', e);
      return null;
    }
  },

  /**
   * Normalize data extracted from hydration
   * @param {Object} data Raw hydration data
   * @returns {Object} Normalized torrent data
   */
  normalizeHydrationData(data) {
    return {
      title: data.name || '',
      description: data.description || '',
      nfo: data.nfo || '',
      files: this.parseFiles(data.files),
      tags: this.parseTags(data.tags || data.categories),
      category: data.category?.name || data.category || '',
      source: 'hydration'
    };
  },

  /**
   * Parse files from various formats
   * @param {*} files Files data (string, array, or object)
   * @returns {Array} Array of file objects with name and size
   */
  parseFiles(files) {
    if (!files) return [];

    // If already an array
    if (Array.isArray(files)) {
      return files.map(f => ({
        name: f.name || f.path || f,
        size: f.size || 0
      }));
    }

    // If it's a string (possibly JSON or file list)
    if (typeof files === 'string') {
      try {
        const parsed = JSON.parse(files);
        return this.parseFiles(parsed);
      } catch (e) {
        // Parse as text list
        return files.split('\n').filter(line => line.trim()).map(line => ({
          name: line.trim(),
          size: 0
        }));
      }
    }

    // If it's an object with nested structure
    if (typeof files === 'object') {
      return this.flattenFileTree(files);
    }

    return [];
  },

  /**
   * Flatten a file tree structure
   * @param {Object} tree File tree object
   * @param {string} prefix Current path prefix
   * @returns {Array} Flattened file array
   */
  flattenFileTree(tree, prefix = '') {
    const result = [];

    for (const [key, value] of Object.entries(tree)) {
      const path = prefix ? `${prefix}/${key}` : key;

      if (typeof value === 'object' && value !== null && !value.size) {
        result.push(...this.flattenFileTree(value, path));
      } else {
        result.push({
          name: path,
          size: typeof value === 'object' ? value.size : value
        });
      }
    }

    return result;
  },

  /**
   * Parse tags from various formats
   * @param {*} tags Tags data
   * @returns {Array} Array of tag strings
   */
  parseTags(tags) {
    if (!tags) return [];

    if (Array.isArray(tags)) {
      return tags.map(t => t.name || t.label || t).filter(Boolean);
    }

    if (typeof tags === 'string') {
      return tags.split(',').map(t => t.trim()).filter(Boolean);
    }

    return [];
  },

  /**
   * Extract data from DOM elements (fallback)
   * @returns {Object} Torrent data
   */
  extractFromDOM() {
    return {
      title: this.extractTitle(),
      description: this.extractDescription(),
      nfo: this.extractNFO(),
      files: this.extractFilesFromDOM(),
      tags: this.extractTagsFromDOM(),
      category: this.extractCategory(),
      torrentSize: this.extractTorrentSize(),
      tmdb: this.extractTMDBData(),
      source: 'dom'
    };
  },

  /**
   * Extract title from DOM
   * @returns {string} Torrent title
   */
  extractTitle() {
    // Try various selectors
    const selectors = [
      'h1.font-cinzel',
      'h1[class*="title"]',
      'h1',
      '[data-testid="torrent-title"]'
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        return element.textContent.trim();
      }
    }

    return '';
  },

  /**
   * Extract description from DOM
   * @returns {string} Torrent description
   */
  extractDescription() {
    // La Cale uses prose classes for the description
    const selectors = [
      'div.prose.prose-invert',
      'div.text-text-primary-medium.prose',
      'div[class*="prose"][class*="invert"]',
      '[class*="description"]',
      '.torrent-description',
      '[data-testid="torrent-description"]'
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        // For HTML content, we need to preserve some structure
        // Convert <br> and block elements to newlines for better parsing
        const clone = element.cloneNode(true);

        // Replace <br> with newlines
        clone.querySelectorAll('br').forEach(br => {
          br.replaceWith('\n');
        });

        // Replace block elements with newlines
        clone.querySelectorAll('p, div, blockquote').forEach(block => {
          block.insertAdjacentText('afterend', '\n');
        });

        // Get text content
        let text = clone.textContent || '';

        // Clean up multiple newlines
        text = text.replace(/\n{3,}/g, '\n\n').trim();

        if (text.length > 20) {
          return text;
        }
      }
    }

    return '';
  },

  /**
   * Extract NFO from DOM
   * @returns {string} NFO content
   */
  extractNFO() {
    const selectors = [
      'div.bg-black\\/50.font-mono.whitespace-pre',
      'pre.nfo',
      '.nfo-content',
      '[class*="nfo"]',
      'pre[class*="mono"]'
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        return element.textContent.trim();
      }
    }

    return '';
  },

  /**
   * Extract files from DOM
   * @returns {Array} Array of file objects
   */
  extractFilesFromDOM() {
    const files = [];

    // La Cale uses a specific structure for file lists
    // Container: div.divide-y with font-mono
    // Each row: div.flex.items-center.justify-between
    // Filename: span.whitespace-nowrap.text-text-primary-medium
    // Size: span.text-text-primary-low

    // Try to find file rows by their structure
    const fileRows = document.querySelectorAll('div.divide-y.font-mono div.flex.items-center.justify-between');

    if (fileRows.length > 0) {
      fileRows.forEach(row => {
        const nameEl = row.querySelector('span.whitespace-nowrap');
        const sizeEl = row.querySelector('span.text-text-primary-low, span.ml-4.shrink-0');

        if (nameEl) {
          files.push({
            name: nameEl.textContent.trim(),
            size: sizeEl ? sizeEl.textContent.trim() : ''
          });
        }
      });

      if (files.length > 0) {
        return files;
      }
    }

    // Alternative: look for file container with max-h-64 (scrollable file list)
    const fileContainer = document.querySelector('div.max-h-64.overflow-y-auto div.divide-y');
    if (fileContainer) {
      const rows = fileContainer.querySelectorAll(':scope > div');
      rows.forEach(row => {
        const nameEl = row.querySelector('span.whitespace-nowrap');
        const sizeEl = row.querySelector('span:last-child');

        if (nameEl) {
          const name = nameEl.textContent.trim();
          let size = '';
          if (sizeEl && sizeEl !== nameEl) {
            size = sizeEl.textContent.trim();
          }
          if (name) {
            files.push({ name, size });
          }
        }
      });

      if (files.length > 0) {
        return files;
      }
    }

    // Fallback: try traditional selectors
    const fallbackSelectors = [
      '.file-list li',
      '[class*="files"] li',
      'ul[class*="file"] li',
      '[data-testid="file-list"] li'
    ];

    for (const selector of fallbackSelectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        elements.forEach(el => {
          const text = el.textContent.trim();
          if (text) {
            const sizeMatch = text.match(/\(([^)]+)\)$/);
            files.push({
              name: sizeMatch ? text.replace(sizeMatch[0], '').trim() : text,
              size: sizeMatch ? sizeMatch[1] : ''
            });
          }
        });
        break;
      }
    }

    return files;
  },

  /**
   * Extract tags from DOM
   * @returns {Array} Array of tag strings
   */
  extractTagsFromDOM() {
    const tags = [];

    // La Cale uses inline-flex rounded-md divs for tags inside a flex-wrap container
    // Try to find the tag container first
    const containerSelectors = [
      'div.flex.flex-wrap.items-center.gap-2',
      'div[class*="flex-wrap"][class*="gap-2"]',
      'div[class*="flex"][class*="wrap"]'
    ];

    for (const containerSel of containerSelectors) {
      const container = document.querySelector(containerSel);
      if (container) {
        // Get all child divs that look like tags (inline-flex with rounded-md)
        const tagElements = container.querySelectorAll('div.inline-flex.items-center.rounded-md');
        if (tagElements.length > 0) {
          tagElements.forEach(el => {
            // Get direct text content, avoiding nested SVG text
            let text = '';
            el.childNodes.forEach(node => {
              if (node.nodeType === Node.TEXT_NODE) {
                text += node.textContent;
              } else if (node.nodeType === Node.ELEMENT_NODE && node.tagName !== 'SVG') {
                // Skip SVG elements but include other text
                const innerText = node.textContent;
                if (innerText && !node.querySelector('svg')) {
                  text += innerText;
                }
              }
            });
            text = text.trim();
            if (text) {
              tags.push(text);
            }
          });
          if (tags.length > 0) {
            return tags;
          }
        }
      }
    }

    // Fallback: try broader selectors for tag-like elements
    const fallbackSelectors = [
      'div[class*="rounded-md"][class*="border"][class*="px-2"]',
      'div[class*="inline-flex"][class*="rounded"]',
      '.tag',
      '[class*="tag"]',
      '.badge',
      '[class*="badge"]'
    ];

    for (const selector of fallbackSelectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        elements.forEach(el => {
          const text = el.textContent.trim();
          if (text && text.length < 50) { // Tags should be short
            tags.push(text);
          }
        });
        if (tags.length > 0) {
          break;
        }
      }
    }

    return tags;
  },

  /**
   * Extract category from DOM
   * @returns {string} Category name
   */
  extractCategory() {
    const selectors = [
      '.category',
      '[class*="category"]',
      '[data-testid="category"]'
    ];

    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (element) {
        return element.textContent.trim();
      }
    }

    return '';
  },

  /**
   * Extract torrent size from DOM (from the info panel)
   * @returns {string} Torrent size (e.g., "4.44 GB")
   */
  extractTorrentSize() {
    // Look for the info panel with "Taille" label
    // Structure: div with "Taille" span followed by size span
    const infoRows = document.querySelectorAll('div.flex.items-center.justify-between.text-xs');

    for (const row of infoRows) {
      const labelEl = row.querySelector('span.text-text-primary-low');
      if (labelEl && labelEl.textContent.trim() === 'Taille') {
        const valueEl = row.querySelector('span.text-text-primary-medium.font-mono');
        if (valueEl) {
          return valueEl.textContent.trim();
        }
      }
    }

    // Fallback: try to find size in the header stats area
    const statElements = document.querySelectorAll('div.flex.items-center.gap-2');
    for (const el of statElements) {
      const text = el.textContent.trim();
      if (text.match(/^\d+(\.\d+)?\s*(GB|MB|TB|KB)$/i)) {
        return text;
      }
    }

    return '';
  },

  /**
   * Extract TMDB data from the page (year, genre, synopsis)
   * This data is displayed separately from the description when TMDB is linked
   * @returns {Object|null} TMDB data or null if not found
   */
  extractTMDBData() {
    const result = {
      year: null,
      genre: null,
      duration: null,
      synopsis: null
    };

    try {
      // Look for the TMDB info container with year/genre/duration
      // Structure: div.space-y-2 > div.flex.flex-wrap with spans containing year, genre, duration
      const infoContainer = document.querySelector('div.space-y-2 div.flex.flex-wrap.items-center.gap-2.text-sm');

      if (infoContainer) {
        const spans = infoContainer.querySelectorAll('span');

        for (const span of spans) {
          const text = span.textContent.trim();

          // Skip bullet separators
          if (text === '•') continue;

          // Year: 4 digits, often in font-mono class
          if (/^\d{4}$/.test(text)) {
            result.year = text;
            continue;
          }

          // Duration: number followed by "min"
          if (/^\d+\s*min$/.test(text)) {
            result.duration = text;
            continue;
          }

          // Genre: contains comma-separated values or single genre
          // Usually not a number and not a duration
          if (text.length > 2 && !result.genre) {
            result.genre = text;
          }
        }
      }

      // Look for synopsis in the paragraph with line-clamp
      const synopsisEl = document.querySelector('p.text-text-primary-medium.leading-relaxed.line-clamp-3');
      if (synopsisEl) {
        result.synopsis = synopsisEl.textContent.trim();
      }

      // Check if we found any TMDB data
      if (result.year || result.genre || result.synopsis) {
        console.log('[La Cale Validator] TMDB data extracted:', result);
        return result;
      }
    } catch (e) {
      console.error('[La Cale Validator] TMDB extraction failed:', e);
    }

    return null;
  }
};
