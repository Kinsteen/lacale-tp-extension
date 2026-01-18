/**
 * NFO Validator for La Cale Torrent Validator
 * Validates NFO content and format
 */

const NFOValidator = {
  /**
   * Validate NFO content
   * @param {string} nfo Raw NFO content
   * @returns {Object} Validation result with parsed data
   */
  validate(nfo) {
    const result = {
      status: STATUS.OK,
      issues: [],
      warnings: [],
      parsed: null
    };

    if (!nfo || nfo.trim() === '') {
      result.status = STATUS.ERROR;
      result.issues.push('NFO absent ou vide');
      return result;
    }

    // Parse the NFO
    result.parsed = NFOParser.parse(nfo);

    // Check if NFO is XML formatted (error)
    if (result.parsed.isXML) {
      result.status = STATUS.ERROR;
      result.issues.push('Le NFO est au format XML (MediaInfo XML). Il doit être en texte brut.');
    }

    // Check for parsing errors
    if (result.parsed.errors.length > 0) {
      result.status = STATUS.ERROR;
      result.issues.push(...result.parsed.errors);
    }

    // Check for parsing warnings
    if (result.parsed.warnings.length > 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(...result.parsed.warnings);
    }

    // Check for file paths in "Complete name" field
    this.validateNoFilePaths(result, nfo);

    // Validate required sections
    this.validateRequiredSections(result);

    // Validate video information
    this.validateVideoInfo(result);

    // Validate audio information
    this.validateAudioInfo(result);

    // Validate subtitle information
    this.validateSubtitleInfo(result);

    return result;
  },

  /**
   * Check that required sections are present
   * @param {Object} result Validation result to update
   */
  validateRequiredSections(result) {
    const parsed = result.parsed;

    // Video section required
    if (!parsed.video) {
      result.status = STATUS.ERROR;
      result.issues.push('Section vidéo manquante dans le NFO');
    }

    // At least one audio track required
    if (parsed.audio.length === 0) {
      result.status = STATUS.ERROR;
      result.issues.push('Aucune piste audio décrite dans le NFO');
    }

    // Note: No warning for missing subtitles - not all torrents have subtitles
    // Subtitle validation will be done by files validator if .srt/.ass files are present
  },

  /**
   * Validate video information completeness
   * @param {Object} result Validation result to update
   */
  validateVideoInfo(result) {
    const video = result.parsed.video;
    if (!video) return;

    // Codec is required
    if (!video.codec) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Codec vidéo non spécifié dans le NFO');
    } else {
      // Validate codec is recognized - La Cale tags are like "HEVC/H265/x265"
      const nfoCodec = video.codec.toUpperCase();
      const isValidCodec = LA_CALE_TAGS.videoCodec.some(tag => {
        const tagUpper = tag.toUpperCase();
        // Split by "/" to check each alias
        const aliases = tagUpper.split('/');
        return aliases.some(alias => {
          const normAlias = alias.replace(/[.\-]/g, '');
          const normNfo = nfoCodec.replace(/[.\-]/g, '');
          return normAlias === normNfo || normAlias.includes(normNfo) || normNfo.includes(normAlias);
        });
      });
      if (!isValidCodec) {
        result.warnings.push(`Codec vidéo non reconnu: ${video.codec}`);
      }
    }

    // Resolution is required
    if (!video.resolution) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Résolution non spécifiée dans le NFO');
    } else {
      // Validate resolution is recognized - La Cale tags are like "1080p (Full HD)"
      const nfoRes = video.resolution.toLowerCase();
      // 576p and 480p are SD resolutions - always valid
      const isSDResolution = nfoRes.includes('576') || nfoRes.includes('480');
      const isValidRes = isSDResolution || LA_CALE_TAGS.resolution.some(tag => {
        const tagLower = tag.toLowerCase();
        return tagLower.startsWith(nfoRes) || tagLower.includes(nfoRes) || nfoRes.includes(tagLower.split(' ')[0]);
      });
      if (!isValidRes) {
        result.warnings.push(`Résolution non reconnue: ${video.resolution}`);
      }
    }

    // HDR info should be present for 4K content
    if (video.resolution && video.resolution.match(/2160p|4K|UHD/i)) {
      if (!video.hdr && !video.bitDepth) {
        result.warnings.push('Contenu 4K: information HDR/SDR et profondeur de bits recommandées');
      }
    }
  },

  /**
   * Validate audio information
   * @param {Object} result Validation result to update
   */
  validateAudioInfo(result) {
    const audio = result.parsed.audio;

    // Collect issues to consolidate them
    let missingCodecCount = 0;
    const unrecognizedCodecs = [];

    for (let i = 0; i < audio.length; i++) {
      const track = audio[i];

      // Codec should be specified
      if (!track.codec) {
        missingCodecCount++;
      } else {
        // Validate codec is recognized against La Cale audio codec tags
        const trackCodec = track.codec.toUpperCase().replace(/[.\-\s]/g, '');
        const isValid = LA_CALE_TAGS.audioCodec.some(tag => {
          const tagNorm = tag.toUpperCase().replace(/[.\-\s]/g, '');
          return tagNorm === trackCodec || tagNorm.includes(trackCodec) || trackCodec.includes(tagNorm);
        });
        if (!isValid && !unrecognizedCodecs.includes(track.codec)) {
          unrecognizedCodecs.push(track.codec);
        }
      }
    }

    // Add consolidated warnings
    if (missingCodecCount > 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(`Pistes audio: codec non spécifié (${missingCodecCount} piste${missingCodecCount > 1 ? 's' : ''})`);
    }

    if (unrecognizedCodecs.length > 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(`Pistes audio: codec non reconnu (${unrecognizedCodecs.join(', ')})`);
    }
  },

  /**
   * Validate subtitle information
   * @param {Object} result Validation result to update
   */
  validateSubtitleInfo(result) {
    const subtitles = result.parsed.subtitles;

    // Count subtitles without language
    let missingLangCount = 0;

    for (let i = 0; i < subtitles.length; i++) {
      const sub = subtitles[i];

      // Language should be specified
      if (!sub.language) {
        missingLangCount++;
      }
    }

    // Add consolidated warning
    if (missingLangCount > 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push(`Sous-titres: langue non spécifiée (${missingLangCount} piste${missingLangCount > 1 ? 's' : ''})`);
    }
  },

  /**
   * Validate that "Complete name" field contains only filename, not a full path
   * @param {Object} result Validation result to update
   * @param {string} nfo Raw NFO content
   */
  validateNoFilePaths(result, nfo) {
    // Match "Complete name" field with various separators (spaces, dots, colons)
    const completeNameMatch = nfo.match(/complete\s*name\s*[.:]\s*(.+)/i);
    if (completeNameMatch) {
      const value = completeNameMatch[1].trim();
      // Check for Windows paths (C:\, D:\, etc.) or Unix paths (/home/, /tmp/, etc.)
      // A path contains directory separators before the filename
      const hasWindowsPath = /^[A-Za-z]:\\/.test(value) || value.includes('\\');
      const hasUnixPath = /^\//.test(value) || (value.includes('/') && !value.match(/^[^\/]+$/));

      if (hasWindowsPath || hasUnixPath) {
        result.status = STATUS.ERROR;
        result.issues.push('Le champ "Complete name" contient un chemin complet (doit être uniquement le nom du fichier)');
      }
    }
  },

  /**
   * Get a formatted summary of NFO validation
   * @param {Object} result Validation result
   * @returns {string} Formatted summary
   */
  getSummary(result) {
    if (!result.parsed) return 'NFO non parsé';

    const parts = [];
    const p = result.parsed;
    const s = NFOParser.getSummary(p);

    if (s.videoCodec !== 'N/A') parts.push(`Vidéo: ${s.videoCodec}`);
    if (s.resolution !== 'N/A') parts.push(`Résolution: ${s.resolution}`);
    if (s.videoDepth) parts.push(`Profondeur: ${s.videoDepth} bits`)
    if (s.hdr) parts.push(`HDR: ${s.hdr}`);
    if (s.audioCodecs.length > 0) parts.push(`Audio: ${s.audioCodecs.join(', ')}`);
    if (s.audioLanguages.length > 0) parts.push(`Langues: ${s.audioLanguages.join(', ')}`);
    if (s.subtitleLanguages.length > 0) parts.push(`Sous-titres: ${s.subtitleLanguages.join(', ')}`);

    return parts.join(' | ') || 'Informations incomplètes';
  },

  /**
   * Get extracted data for use by other validators
   * @param {Object} result Validation result
   * @returns {Object} Extracted NFO data
   */
  getExtractedData(result) {
    if (!result.parsed) return null;
    return result.parsed;
  }
};
