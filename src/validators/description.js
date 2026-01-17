/**
 * Description Validator for La Cale Torrent Validator
 * Validates torrent description content and format
 */

const DescriptionValidator = {
  // Minimum description length (characters)
  MIN_LENGTH: 50,

  // Required sections patterns - adapted for La Cale format
  sectionPatterns: {
    // Title with year in parentheses: "The Recruit (2022)" or "Titre : Something"
    titleWithYear: /^([A-Z][^\n(]+?)\s*\((\d{4})\)/m,
    title: /(?:titre|title)\s*[:\s]\s*(.+)/i,
    year: /(?:année|year)\s*[:\s]\s*(\d{4})/i,
    // Note: "Note : 7.445/10" or "Note: 8/10"
    note: /(?:note|rating|imdb)\s*[:\s]\s*([0-9.,]+(?:\s*\/\s*10)?)/i,
    // Genre: "Genre : Drame, Crime"
    genre: /(?:genre)\s*[:\s]\s*(.+)/i,
    // Synopsis can be unlabeled or in blockquote
    synopsis: /(?:synopsis|résumé)\s*[:\s]\s*([\s\S]+?)(?=[-–—]{2,}|$)/i,
    // DETAILS section with possible accent: "--- DÉTAILS ---" or "--- DETAILS ---"
    // Support various dash characters: hyphen (-), en dash (–), em dash (—)
    details: /[-–—]{2,}\s*D[EÉ]TAILS?\s*[-–—]{2,}/i,
    // Detail fields
    qualite: /(?:qualit[ée]|quality|r[ée]solution)\s*[:\s]\s*(.+)/i,
    format: /(?:format|container)\s*[:\s]\s*(.+)/i,
    source: /source[\s:：]+(.+)/i,
    codecVideo: /(?:codec\s*vid[ée]o|video\s*codec|vid[ée]o)\s*[:\s]\s*(.+)/i,
    codecAudio: /(?:codec\s*audio|audio\s*codec|audio)\s*[:\s]\s*(.+)/i,
    langues: /(?:langues?|languages?)\s*[:\s]\s*([\s\S]+?)(?=\n\s*(?:sous-?titres?|subtitles?|taille|size|poids|[-–—]{2,})|$)/i,
    sousTitres: /(?:sous-?titres?|subtitles?)\s*[:\s]\s*([\s\S]+?)(?=\n\s*(?:taille|size|poids|[-–—]{2,})|$)/i,
    taille: /(?:taille|size|poids|weight)\s*[:\s]\s*(.+)/i
  },

  /**
   * Validate description content
   * @param {string} description Raw description
   * @param {Object} nfoData Optional parsed NFO data for cross-validation
   * @param {string} torrentSize Optional torrent size from page for comparison
   * @param {Object} tmdbData Optional TMDB data extracted from page (year, genre, synopsis)
   * @returns {Object} Validation result
   */
  validate(description, nfoData = null, torrentSize = null, tmdbData = null) {
    const result = {
      status: STATUS.OK,
      issues: [],
      warnings: [],
      detected: {},
      missing: []
    };

    // Check if description exists
    if (!description || description.trim() === '') {
      result.status = STATUS.ERROR;
      result.issues.push('Description absente ou vide');
      return result;
    }

    const trimmed = description.trim();

    // Check minimum length
    if (trimmed.length < this.MIN_LENGTH) {
      result.status = STATUS.ERROR;
      result.issues.push(`Description trop courte (${trimmed.length} caractères, minimum ${this.MIN_LENGTH})`);
    }

    // Check for required sections (use TMDB data if available)
    this.checkRequiredSections(trimmed, result, tmdbData);

    // Check for details section
    this.checkDetailsSection(trimmed, result);

    // Additional quality checks
    this.checkQuality(trimmed, result);

    // Cross-validate with NFO data if available
    if (nfoData) {
      this.crossValidateWithNFO(result, nfoData);
    }

    // Compare size with page info if available
    if (torrentSize) {
      this.compareSizes(result, torrentSize);
    }

    return result;
  },

  /**
   * Parse a size string into bytes for comparison
   * @param {string} sizeStr Size string like "4.44 GB" or "1.2 Go"
   * @returns {number|null} Size in bytes or null if unparseable
   */
  parseSize(sizeStr) {
    if (!sizeStr) return null;

    const match = sizeStr.trim().match(/^([\d.,]+)\s*(KB|MB|GB|TB|Ko|Mo|Go|To|KiB|MiB|GiB|TiB)?$/i);
    if (!match) return null;

    // Parse number (handle both . and , as decimal separator)
    const num = parseFloat(match[1].replace(',', '.'));
    if (isNaN(num)) return null;

    const unit = (match[2] || 'B').toUpperCase();

    // Convert to bytes
    const multipliers = {
      'KB': 1024, 'KO': 1024, 'KIB': 1024,
      'MB': 1024 * 1024, 'MO': 1024 * 1024, 'MIB': 1024 * 1024,
      'GB': 1024 * 1024 * 1024, 'GO': 1024 * 1024 * 1024, 'GIB': 1024 * 1024 * 1024,
      'TB': 1024 * 1024 * 1024 * 1024, 'TO': 1024 * 1024 * 1024 * 1024, 'TIB': 1024 * 1024 * 1024 * 1024,
      'B': 1
    };

    return num * (multipliers[unit] || 1);
  },

  /**
   * Compare sizes between description and page
   * @param {Object} result Validation result to update
   * @param {string} pageTorrentSize Size from page info panel
   */
  compareSizes(result, pageTorrentSize) {
    const pageSize = this.parseSize(pageTorrentSize);

    // If page size can't be parsed, skip comparison
    if (pageSize === null) {
      return;
    }

    const descTaille = result.detected.taille;

    // Check if description has no size or has "Variable" or similar non-numeric value
    if (!descTaille) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(`Taille manquante (devrait être ${pageTorrentSize})`);
      return;
    }

    const descSize = this.parseSize(descTaille);

    // If description has unparseable size (like "Variable")
    if (descSize === null) {
      result.status = STATUS.ERROR;
      result.issues.push(`Taille: "${descTaille}" invalide (devrait être ${pageTorrentSize})`);
      return;
    }

    // Calculate difference percentage
    const diff = Math.abs(descSize - pageSize);
    const avgSize = (descSize + pageSize) / 2;
    const diffPercent = (diff / avgSize) * 100;

    // Allow 5% tolerance for rounding differences
    if (diffPercent > 5) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(`Taille: description=${descTaille} ≠ page=${pageTorrentSize}`);
    }
  },

  /**
   * Check for required main sections
   * @param {string} description Description text
   * @param {Object} result Validation result to update
   */
  checkRequiredSections(description, result, tmdbData = null) {
    // Check if TMDB data was extracted from the page
    // If tmdbData is null, the TMDB field wasn't selected - this is an error
    if (tmdbData) {
      result.detected.tmdbSelected = true;
      if (tmdbData.year) {
        result.detected.year = tmdbData.year;
      }
      if (tmdbData.genre) {
        result.detected.genre = tmdbData.genre;
      }
      if (tmdbData.synopsis) {
        const synopsisText = tmdbData.synopsis.trim();
        result.detected.synopsis = synopsisText.substring(0, 100) + (synopsisText.length > 100 ? '...' : '');
      }
    } else {
      // TMDB not selected - flag this for the TMDB issue check later
      result.detected.tmdbSelected = false;
    }

    // Also try to parse from description text (for display purposes)
    if (!result.detected.year || !result.detected.genre || !result.detected.synopsis) {
      // Check for title with year format: "Title (2022)"
      const titleWithYearMatch = description.match(this.sectionPatterns.titleWithYear);
      if (titleWithYearMatch) {
        result.detected.title = titleWithYearMatch[1].trim();
        if (!result.detected.year) {
          result.detected.year = titleWithYearMatch[2];
        }
      } else {
        // Try labeled title
        const titleMatch = description.match(this.sectionPatterns.title);
        if (titleMatch) {
          result.detected.title = titleMatch[1].trim();
        }

        // Check for year separately if not already found
        if (!result.detected.year) {
          const yearMatch = description.match(this.sectionPatterns.year);
          if (yearMatch) {
            result.detected.year = yearMatch[1];
          } else {
            // Try to find any 4-digit year
            const anyYear = description.match(/\b(19\d{2}|20\d{2})\b/);
            if (anyYear) {
              result.detected.year = anyYear[1];
            }
          }
        }
      }

      // Check for note/rating
      const noteMatch = description.match(this.sectionPatterns.note);
      if (noteMatch) {
        result.detected.note = noteMatch[1].trim();
      }

      // Check for genre if not already found from TMDB
      if (!result.detected.genre) {
        const genreMatch = description.match(this.sectionPatterns.genre);
        if (genreMatch) {
          result.detected.genre = genreMatch[1].trim();
        }
      }

      // Check for synopsis if not already found from TMDB
      if (!result.detected.synopsis) {
        let synopsisMatch = description.match(this.sectionPatterns.synopsis);
        if (!synopsisMatch) {
          // Try to find text between genre and DETAILS section (common La Cale format)
          const synopsisAlt = description.match(/Genre\s*[:\s][^\n]+\n+([\s\S]+?)(?=[-–—]{2,}\s*D[EÉ]TAILS?|$)/i);
          if (synopsisAlt && synopsisAlt[1].trim().length > 20) {
            synopsisMatch = synopsisAlt;
          }
        }

        if (synopsisMatch) {
          const synopsisText = synopsisMatch[1].trim()
            .replace(/^[\s\n]+/, '')  // Remove leading whitespace
            .replace(/[\s\n]+$/, ''); // Remove trailing whitespace
          if (synopsisText.length > 10) {
            result.detected.synopsis = synopsisText.substring(0, 100) + (synopsisText.length > 100 ? '...' : '');
          }
        }
      }
    }

    // Check if TMDB was selected on the page
    // This is detected by the presence of the TMDB info section (year/genre/synopsis display)
    if (result.detected.tmdbSelected === false) {
      result.status = STATUS.ERROR;
      result.issues.push('TMDB ID manquant');
      result.missing.push('TMDB');
    }
  },

  /**
   * Check for DETAILS section
   * @param {string} description Description text
   * @param {Object} result Validation result to update
   */
  checkDetailsSection(description, result) {
    // Check if DETAILS section exists (with or without accent)
    const hasDetails = this.sectionPatterns.details.test(description);
    result.detected.hasDetails = hasDetails;

    // Extract content after DETAILS marker if present
    const detailsSection = hasDetails
      ? (description.split(/[-–—]{2,}\s*D[EÉ]TAILS?\s*[-–—]{2,}/i)[1] || '')
      : '';

    // Check for required detail fields (search in DETAILS section first, then full description)
    const detailFields = [
      { key: 'qualite', label: 'Qualité', pattern: this.sectionPatterns.qualite },
      { key: 'format', label: 'Format', pattern: this.sectionPatterns.format },
      { key: 'codecVideo', label: 'Codec Vidéo', pattern: this.sectionPatterns.codecVideo },
      { key: 'codecAudio', label: 'Codec Audio', pattern: this.sectionPatterns.codecAudio },
      { key: 'langues', label: 'Langues', pattern: this.sectionPatterns.langues },
      { key: 'sousTitres', label: 'Sous-titres', pattern: this.sectionPatterns.sousTitres },
      { key: 'taille', label: 'Taille', pattern: this.sectionPatterns.taille }
    ];

    const missingDetails = [];

    for (const field of detailFields) {
      // Try DETAILS section first
      let match = detailsSection ? detailsSection.match(field.pattern) : null;
      if (match) {
        result.detected[field.key] = match[1].trim();
      } else {
        // Fallback: check in full description
        const fullMatch = description.match(field.pattern);
        if (fullMatch) {
          result.detected[field.key] = fullMatch[1].trim();
        } else {
          missingDetails.push(field.label);
        }
      }
    }

    if (missingDetails.length > 0) {
      result.status = STATUS.ERROR;
      result.issues.push(`${missingDetails.join(', ')} manquant(s)`);
      result.missing.push(...missingDetails);
    }

    // Check for invalid/placeholder values in detected fields
    this.validateDetailValues(result);
  },

  /**
   * Validate that detected detail values are not placeholders or invalid
   * @param {Object} result Validation result to update
   */
  validateDetailValues(result) {
    const invalidValues = ['undefined', 'null', 'n/a', 'none', 'xxx', '???', 'todo', 'tbd'];
    const fieldsToCheck = [
      { key: 'qualite', label: 'Qualité' },
      { key: 'format', label: 'Format' },
      { key: 'codecVideo', label: 'Codec Vidéo' },
      { key: 'codecAudio', label: 'Codec Audio' },
      { key: 'langues', label: 'Langues' },
      { key: 'taille', label: 'Taille' }
    ];

    for (const field of fieldsToCheck) {
      const value = result.detected[field.key];
      if (value) {
        const valueLower = value.toLowerCase().trim();
        if (invalidValues.includes(valueLower) || valueLower === '') {
          result.status = STATUS.ERROR;
          result.issues.push(`${field.label}: valeur invalide "${value}"`);
        }
      }
    }
  },

  /**
   * Additional quality checks
   * @param {string} description Description text
   * @param {Object} result Validation result to update
   */
  checkQuality(description, result) {
    // Check for copy-pasted NFO (too technical)
    if (description.match(/^Video\s*$/m) && description.match(/^Audio\s*$/m)) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Copier-coller du NFO brut détecté');
    }

    // Check for placeholder text
    const placeholders = ['TODO', 'À COMPLÉTER', 'À REMPLIR', 'XXXXXX', 'DESCRIPTION ICI'];
    for (const placeholder of placeholders) {
      if (description.toUpperCase().includes(placeholder)) {
        result.status = STATUS.ERROR;
        result.issues.push(`Texte placeholder détecté: "${placeholder}"`);
      }
    }

    // Check for suspicious external links (allow common image hosts)
    const allowedDomains = [
      'la-cale.space',
      'image.tmdb.org',
      'tmdb.org',
      'imdb.com',
      'themoviedb.org'
    ];

    const linkPattern = /https?:\/\/([^\/\s]+)/gi;
    let linkMatch;
    const suspiciousLinks = [];

    while ((linkMatch = linkPattern.exec(description)) !== null) {
      const domain = linkMatch[1].toLowerCase();
      const isAllowed = allowedDomains.some(allowed => domain.includes(allowed));
      if (!isAllowed) {
        suspiciousLinks.push(domain);
      }
    }

    if (suspiciousLinks.length > 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(`Liens externes: ${suspiciousLinks.slice(0, 3).join(', ')}`);
    }

    // Check for BBCode (might indicate copy-paste from another tracker)
    if (/\[(url|img|b|i|u|quote)\]/i.test(description)) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('BBCode détecté');
    }

    // Check for very short synopsis (if detected)
    if (result.detected.synopsis && result.detected.synopsis.length < 30) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Synopsis trop court');
    }
  },

  /**
   * Cross-validate description with NFO data
   * Ensures all languages and subtitles from NFO are listed in description
   * @param {Object} result Validation result to update
   * @param {Object} nfoData Parsed NFO data
   */
  crossValidateWithNFO(result, nfoData) {
    // Cross-validate video codec
    if (nfoData.video && nfoData.video.codec && result.detected.codecVideo) {
      const nfoCodec = this.normalizeVideoCodec(nfoData.video.codec);
      const descCodec = this.normalizeVideoCodec(result.detected.codecVideo);

      if (nfoCodec !== descCodec) {
        result.status = STATUS.ERROR;
        result.issues.push(`Codec vidéo: description="${result.detected.codecVideo}" ≠ NFO="${nfoData.video.codec}"`);
      }
    }

    // Cross-validate resolution/quality
    if (nfoData.video && nfoData.video.resolution && result.detected.qualite) {
      const nfoRes = this.normalizeResolution(nfoData.video.resolution);
      const descRes = this.normalizeResolution(result.detected.qualite);

      if (nfoRes !== descRes && descRes !== 'UNKNOWN') {
        result.status = STATUS.ERROR;
        result.issues.push(`Qualité: description="${result.detected.qualite}" ≠ NFO="${nfoData.video.resolution}"`);
      }
    }

    // Cross-validate audio codec
    // Check that description codec matches NFO codecs
    if (nfoData.audio && nfoData.audio.length > 0 && result.detected.codecAudio) {
      const nfoAudioCodecs = [...new Set(nfoData.audio.map(a => this.normalizeAudioCodec(a.codec)).filter(Boolean))];
      const descCodecText = result.detected.codecAudio.toUpperCase();
      const descCodecNormalized = this.normalizeAudioCodec(result.detected.codecAudio);

      // Check if description codec exists in NFO
      const descCodecInNfo = nfoAudioCodecs.some(nfoCodec =>
        nfoCodec === descCodecNormalized ||
        this.isCodecMentioned(nfoCodec, descCodecText)
      );

      if (!descCodecInNfo) {
        // Description has a codec that's not in NFO - this is wrong
        result.status = STATUS.ERROR;
        result.issues.push(`Codec audio incorrect: ${result.detected.codecAudio} (NFO: ${nfoAudioCodecs.join(', ')})`);
      } else {
        // Check which NFO codecs are missing from description
        const missingCodecs = nfoAudioCodecs.filter(nfoCodec => {
          return !this.isCodecMentioned(nfoCodec, descCodecText);
        });

        if (missingCodecs.length > 0) {
          result.status = STATUS.ERROR;
          result.issues.push(`Codec audio manquant: ${missingCodecs.join(', ')} (description="${result.detected.codecAudio}")`);
        }
      }
    }

    const descLangues = result.detected.langues || '';
    const descSousTitres = result.detected.sousTitres || '';

    // Language aliases (English name → all possible names in description)
    const languageAliases = {
      'french': ['french', 'français', 'francais', 'vff', 'vfq', 'vfi', 'vf', 'fra'],
      'english': ['english', 'anglais', 'eng', 'vo'],
      'german': ['german', 'allemand', 'deutsch', 'ger', 'deu'],
      'spanish': ['spanish', 'espagnol', 'español', 'spa'],
      'italian': ['italian', 'italien', 'italiano', 'ita'],
      'japanese': ['japanese', 'japonais', 'jpn', 'jap'],
      'korean': ['korean', 'coréen', 'coreen', 'kor'],
      'chinese': ['chinese', 'chinois', 'chi', 'zho'],
      'russian': ['russian', 'russe', 'rus'],
      'portuguese': ['portuguese', 'portugais', 'por'],
      'dutch': ['dutch', 'néerlandais', 'neerlandais', 'nederlands', 'dut', 'nld']
    };

    // Normalize language names for comparison
    const normalizeLanguage = (lang) => {
      const l = lang.toLowerCase().trim();
      for (const [normalized, aliases] of Object.entries(languageAliases)) {
        if (aliases.some(alias => l.includes(alias))) {
          return normalized;
        }
      }
      return l;
    };

    // Check if a normalized language is mentioned in text
    const isLanguageMentioned = (normalizedLang, text) => {
      const textLower = text.toLowerCase();
      const aliases = languageAliases[normalizedLang];
      if (aliases) {
        return aliases.some(alias => textLower.includes(alias));
      }
      return textLower.includes(normalizedLang);
    };

    // Check audio languages
    if (nfoData.audio && nfoData.audio.length > 0) {
      const nfoLanguages = nfoData.audio
        .map(track => track.language)
        .filter(Boolean)
        .map(normalizeLanguage);

      // Get unique languages from NFO
      const uniqueNfoLangs = [...new Set(nfoLanguages)];

      if (uniqueNfoLangs.length > 1) {
        // Multiple languages in NFO - check if description mentions them
        const mentionedLangs = uniqueNfoLangs.filter(lang =>
          isLanguageMentioned(lang, descLangues)
        );

        if (mentionedLangs.length < uniqueNfoLangs.length) {
          const missingLangs = uniqueNfoLangs.filter(l => !mentionedLangs.includes(l));
          result.status = STATUS.ERROR;
          result.issues.push(
            `Audio: ${missingLangs.join(', ')} manquant(s) dans description`
          );
        }
      }
    }

    // Check subtitles
    if (nfoData.subtitles && nfoData.subtitles.length > 0) {
      const nfoSubLangs = nfoData.subtitles
        .map(sub => sub.language)
        .filter(Boolean)
        .map(normalizeLanguage);

      // Get unique subtitle languages from NFO
      const uniqueNfoSubs = [...new Set(nfoSubLangs)];

      if (uniqueNfoSubs.length > 1) {
        // Multiple subtitle languages in NFO - check if description mentions them
        const mentionedSubs = uniqueNfoSubs.filter(lang =>
          isLanguageMentioned(lang, descSousTitres)
        );

        if (mentionedSubs.length < uniqueNfoSubs.length) {
          const missingSubs = uniqueNfoSubs.filter(l => !mentionedSubs.includes(l));
          result.status = STATUS.ERROR;
          result.issues.push(
            `Sous-titres: ${missingSubs.join(', ')} manquant(s) dans description`
          );
        }
      }
    }

    // Also check if there are forced/SDH subtitles that should be mentioned
    if (nfoData.subtitles && nfoData.subtitles.length > 0) {
      const hasForced = nfoData.subtitles.some(s => s.forced);
      const hasSDH = nfoData.subtitles.some(s => s.sdh);

      if (hasForced && !descSousTitres.toLowerCase().includes('forc')) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push('Sous-titres forcés non mentionnés');
      }

      if (hasSDH && !descSousTitres.toLowerCase().match(/sdh|malentendant/i)) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push('Sous-titres SDH non mentionnés');
      }
    }
  },

  /**
   * Get summary of description validation
   * @param {Object} result Validation result
   * @returns {string} Summary
   */
  getSummary(result) {
    const parts = [];
    const d = result.detected;

    if (d.title) parts.push(`Titre: ${d.title.substring(0, 30)}...`);
    if (d.year) parts.push(`Année: ${d.year}`);
    if (d.genre) parts.push(`Genre: ${d.genre}`);
    if (d.hasDetails) parts.push('DETAILS: Présent');

    if (result.missing.length > 0) {
      parts.push(`Manquants: ${result.missing.length}`);
    }

    return parts.join(' | ') || 'Description non analysée';
  },

  /**
   * Generate list of missing items for message
   * @param {Object} result Validation result
   * @returns {Array} List of missing items
   */
  getMissingList(result) {
    return result.missing;
  },

  /**
   * Normalize video codec for comparison
   * @param {string} codec Codec string
   * @returns {string} Normalized codec
   */
  normalizeVideoCodec(codec) {
    const c = codec.toUpperCase().replace(/[.\-\s]/g, '');
    if (c.includes('X264') || c.includes('H264') || c.includes('AVC')) return 'H264';
    if (c.includes('X265') || c.includes('H265') || c.includes('HEVC')) return 'H265';
    if (c.includes('AV1')) return 'AV1';
    if (c.includes('VP9')) return 'VP9';
    if (c.includes('VC1')) return 'VC1';
    if (c.includes('MPEG2') || c.includes('MPEG-2')) return 'MPEG2';
    return c;
  },

  /**
   * Normalize resolution for comparison
   * @param {string} res Resolution string
   * @returns {string} Normalized resolution
   */
  normalizeResolution(res) {
    const r = res.toUpperCase().trim();
    if (r.includes('2160') || r.includes('4K') || r.includes('UHD')) return '2160P';
    if (r.includes('1080')) return '1080P';
    if (r.includes('720')) return '720P';
    // SD resolutions (576p, 480p) are all considered "SD"
    if (r.includes('576') || r.includes('480') || r.includes('SD')) return 'SD';
    // Can't determine resolution
    return 'UNKNOWN';
  },

  /**
   * Normalize audio codec for comparison
   * @param {string} codec Codec string
   * @returns {string} Normalized codec
   */
  normalizeAudioCodec(codec) {
    if (!codec) return '';
    const c = codec.toUpperCase().replace(/[\s\-]/g, '');
    // Order matters - more specific first
    if (c.includes('TRUEHD') && c.includes('ATMOS')) return 'TRUEHD ATMOS';
    if (c.includes('TRUEHD')) return 'TRUEHD';
    if (c.includes('EAC3') && c.includes('ATMOS')) return 'EAC3 ATMOS';
    if (c.includes('EAC3') || c.includes('DDPLUS') || c.includes('DD+') || c.includes('DOLBYDIGITALPLUS')) return 'EAC3';
    if (c.includes('AC3') || c === 'DD' || c.includes('DOLBYDIGITAL')) return 'AC3';
    if (c.includes('DTSHDMA') || c.includes('DTSHD MA')) return 'DTSHDMA';
    if (c.includes('DTSHDHR') || c.includes('DTSHD HR')) return 'DTSHDHR';
    if (c.includes('DTSX')) return 'DTSX';
    if (c.includes('DTS')) return 'DTS';
    if (c.includes('AAC')) return 'AAC';
    if (c.includes('FLAC')) return 'FLAC';
    if (c.includes('PCM') || c.includes('LPCM')) return 'PCM';
    if (c.includes('MP3') || c.includes('MPEGAUDIO')) return 'MP3';
    if (c.includes('OPUS')) return 'OPUS';
    return c;
  },

  /**
   * Check if a normalized codec is mentioned in description text
   * @param {string} normalizedCodec Normalized codec name (e.g., 'AC3', 'EAC3 ATMOS')
   * @param {string} descText Description text (uppercase)
   * @returns {boolean} True if codec is mentioned
   */
  isCodecMentioned(normalizedCodec, descText) {
    const text = descText.replace(/[\s\-]/g, '');

    // Map of normalized codecs to possible description mentions
    const codecAliases = {
      'AC3': ['AC3', 'AC-3', 'DD', 'DOLBYDIGITAL'],
      'EAC3': ['EAC3', 'E-AC3', 'E-AC-3', 'DD+', 'DDPLUS', 'DOLBYDIGITALPLUS'],
      'EAC3 ATMOS': ['ATMOS', 'EAC3ATMOS', 'DD+ATMOS', 'DOLBYATMOS'],
      'TRUEHD': ['TRUEHD', 'TRUE-HD'],
      'TRUEHD ATMOS': ['TRUEHDATMOS', 'TRUEHD ATMOS', 'ATMOS'],
      'DTS': ['DTS'],
      'DTSHDMA': ['DTSHDMA', 'DTS-HDMA', 'DTSHD MA', 'DTS-HD MA'],
      'DTSHDHR': ['DTSHDHR', 'DTS-HDHR', 'DTSHD HR', 'DTS-HD HR'],
      'DTSX': ['DTSX', 'DTS:X', 'DTS-X'],
      'AAC': ['AAC'],
      'FLAC': ['FLAC'],
      'PCM': ['PCM', 'LPCM'],
      'MP3': ['MP3'],
      'OPUS': ['OPUS']
    };

    const aliases = codecAliases[normalizedCodec];
    if (aliases) {
      return aliases.some(alias => text.includes(alias.replace(/[\s\-]/g, '')));
    }

    // Fallback: check if normalized codec is directly mentioned
    return text.includes(normalizedCodec.replace(/[\s\-]/g, ''));
  }
};
