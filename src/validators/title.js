/**
 * Title Validator for La Cale Torrent Validator
 * Validates torrent title format and content
 */

const TitleValidator = {
  /**
   * Validate a torrent title
   * @param {string} title Raw title
   * @param {Object} nfoData Parsed NFO data for comparison
   * @returns {Object} Validation result
   */
  validate(title, nfoData) {
    const result = {
      status: STATUS.OK,
      issues: [],
      warnings: [],
      parsed: null
    };

    if (!title) {
      result.status = STATUS.ERROR;
      result.issues.push('Titre absent');
      return result;
    }

    // Parse the title
    result.parsed = TitleParser.parse(title);

    // Check for parsing errors
    if (result.parsed.errors.length > 0) {
      result.status = STATUS.ERROR;
      result.issues.push(...result.parsed.errors);
    }

    // Validate separators
    const separatorCheck = TitleParser.validateSeparators(title);
    if (!separatorCheck.valid) {
      result.status = STATUS.ERROR;
      result.issues.push(...separatorCheck.issues);
    }

    // Validate capitalization
    const capCheck = TitleParser.validateCapitalization(title);
    if (!capCheck.valid) {
      if (result.status !== STATUS.ERROR) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(...capCheck.issues);
    }

    // Validate required components
    this.validateRequiredComponents(result);

    // Validate component values
    this.validateComponentValues(result);

    // Compare with NFO if available
    if (nfoData && nfoData.video) {
      this.compareWithNFO(result, nfoData);
    }

    return result;
  },

  /**
   * Check that required components are present
   * @param {Object} result Validation result to update
   */
  validateRequiredComponents(result) {
    const required = ['resolution', 'source', 'videoCodec'];
    const components = result.parsed.components;

    for (const comp of required) {
      if (!components[comp]) {
        if (result.status !== STATUS.ERROR) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push(`${this.getComponentLabel(comp)} manquant`);
      }
    }

    // Team is required
    if (!components.team) {
      result.status = STATUS.ERROR;
      result.issues.push('Team manquante (-TeamName)');
    }
  },

  /**
   * Validate that component values are recognized
   * @param {Object} result Validation result to update
   */
  validateComponentValues(result) {
    const components = result.parsed.components;

    // Validate resolution - La Cale tags are like "1080p (Full HD)", title has "1080p"
    if (components.resolution) {
      const titleRes = components.resolution.toLowerCase();
      // Check if any La Cale resolution tag starts with or contains the title resolution
      const isValidRes = LA_CALE_TAGS.resolution.some(tag => {
        const tagLower = tag.toLowerCase();
        return tagLower.startsWith(titleRes) || tagLower.includes(titleRes);
      });
      if (!isValidRes) {
        result.warnings.push(`Résolution inconnue: ${components.resolution}`);
      }
    }

    // Validate source
    if (components.source) {
      const normalizedSource = TitleParser.normalize('source', components.source);
      const isValidSource = LA_CALE_TAGS.source.some(tag => {
        const normalizedTag = TitleParser.normalize('source', tag);
        return normalizedTag === normalizedSource ||
               normalizedTag.includes(normalizedSource) ||
               normalizedSource.includes(normalizedTag);
      });
      if (!isValidSource) {
        result.warnings.push(`Source inconnue: ${components.source}`);
      }
    }

    // Validate video codec - La Cale tags are like "HEVC/H265/x265", title has "HEVC" or "x265"
    if (components.videoCodec) {
      const titleCodec = components.videoCodec.toUpperCase();
      // Check if any part of a La Cale codec tag matches the title codec
      const isValidCodec = LA_CALE_TAGS.videoCodec.some(tag => {
        const tagUpper = tag.toUpperCase();
        // Split by "/" to check each alias (e.g., "HEVC/H265/x265" -> ["HEVC", "H265", "x265"])
        const aliases = tagUpper.split('/');
        return aliases.some(alias => {
          // Normalize both for comparison (remove dots, hyphens)
          const normAlias = alias.replace(/[.\-]/g, '');
          const normTitle = titleCodec.replace(/[.\-]/g, '');
          return normAlias === normTitle;
        });
      });
      if (!isValidCodec) {
        result.warnings.push(`Codec vidéo inconnu: ${components.videoCodec}`);
      }
    }

    // Validate language if present
    if (components.language) {
      const titleLang = components.language.toUpperCase();
      const isValidLang = LA_CALE_TAGS.audioLang.some(tag => {
        return tag.toUpperCase() === titleLang;
      });
      if (!isValidLang) {
        result.warnings.push(`Langue inconnue: ${components.language}`);
      }
    }
  },

  /**
   * Compare title components with NFO data
   * @param {Object} result Validation result to update
   * @param {Object} nfoData Parsed NFO data
   */
  compareWithNFO(result, nfoData) {
    const components = result.parsed.components;
    const nfoSummary = NFOParser.getSummary(nfoData);

    // Compare resolution
    if (components.resolution && nfoSummary.resolution !== 'N/A') {
      const titleRes = TitleParser.normalize('resolution', components.resolution);
      const nfoRes = TitleParser.normalize('resolution', nfoSummary.resolution);

      if (titleRes !== nfoRes) {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Résolution: titre=${components.resolution} ≠ NFO=${nfoSummary.resolution}`
        );
      }
    }

    // Compare video codec
    if (components.videoCodec && nfoSummary.videoCodec !== 'N/A') {
      const titleCodec = TitleParser.normalize('videoCodec', components.videoCodec);
      const nfoCodec = TitleParser.normalize('videoCodec', nfoSummary.videoCodec);

      if (titleCodec !== nfoCodec) {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Codec: titre=${components.videoCodec} ≠ NFO=${nfoSummary.videoCodec}`
        );
      }
    }

    // Check HDR mention
    if (nfoSummary.hdr) {
      const titleHasHDR = result.parsed.raw.match(/HDR|Dolby\s*Vision|DoVi|DV|HLG/i);
      if (!titleHasHDR) {
        if (result.status !== STATUS.ERROR) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push(`HDR (${nfoSummary.hdr}) absent du titre`);
      }
    }

    // Check language match
    if (components.language && nfoSummary.audioLanguages.length > 0) {
      const titleLang = components.language.toUpperCase();
      const nfoLangs = nfoSummary.audioLanguages.map(l => l.toUpperCase());

      // MULTI should have multiple languages
      if (titleLang === 'MULTI' && nfoLangs.length < 2) {
        if (result.status !== STATUS.ERROR) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push('MULTI mais 1 seule langue dans NFO');
      }

      // VFF/VFQ/TRUEFRENCH should have French audio
      if (['VFF', 'VFQ', 'TRUEFRENCH', 'FRENCH'].includes(titleLang)) {
        const hasFrench = nfoLangs.some(l =>
          l.includes('FRENCH') || l.includes('FRANÇAIS') || l.includes('VF')
        );
        if (!hasFrench) {
          result.status = STATUS.ERROR;
          result.issues.push(`${titleLang} sans audio français dans NFO`);
        }
      }
    }
  },

  /**
   * Get French label for component
   * @param {string} comp Component key
   * @returns {string} French label
   */
  getComponentLabel(comp) {
    const labels = {
      resolution: 'Résolution',
      source: 'Source',
      streamingService: 'Service',
      videoCodec: 'Codec vidéo',
      audioCodec: 'Codec audio',
      language: 'Langue',
      team: 'Team',
      episode: 'Épisode',
      year: 'Année'
    };
    return labels[comp] || comp;
  },

  /**
   * Get a formatted summary of title parsing
   * @param {Object} parsed Parsed title
   * @returns {string} Formatted summary
   */
  getSummary(parsed) {
    if (!parsed || !parsed.components) return 'Titre non parsé';

    const parts = [];
    const c = parsed.components;

    if (c.name) parts.push(`Titre: ${c.name}`);
    if (c.episode) parts.push(`Épisode: ${c.episode}`);
    if (c.year) parts.push(`Année: ${c.year}`);
    if (c.language) {
      let langStr = c.language;
      if (c.langueInfo && c.langueInfo.length > 0) {
        langStr += ` (${c.langueInfo.join(', ')})`;
      }
      parts.push(`Langue: ${langStr}`);
    }
    if (c.resolution) parts.push(`Résolution: ${c.resolution}`);
    if (c.source) {
      let sourceStr = c.source;
      if (c.streamingService) {
        sourceStr += ` (${c.streamingService})`;
      }
      parts.push(`Source: ${sourceStr}`);
    }
    if (c.videoCodec) parts.push(`Codec: ${c.videoCodec}`);
    if (c.team) parts.push(`Team: ${c.team}`);

    return parts.join(' | ');
  }
};
