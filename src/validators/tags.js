/**
 * Tags Validator for La Cale Torrent Validator
 * Validates selected tags against NFO content
 */

const TagsValidator = {
  /**
   * Validate tags against NFO data
   * @param {Array} tags Array of tag strings
   * @param {Object} nfoData Parsed NFO data
   * @param {Object} titleData Parsed title data
   * @returns {Object} Validation result
   */
  validate(tags, nfoData, titleData) {
    const result = {
      status: STATUS.OK,
      issues: [],
      warnings: [],
      detected: {
        resolution: [],
        videoCodec: [],
        videoSpecs: [],
        audioCodec: [],
        audioLang: [],
        subtitles: [],
        source: [],
        container: []
      },
      missing: [],
      incorrect: []
    };

    if (!tags || tags.length === 0) {
      result.status = STATUS.WARNING;
      result.warnings.push('Aucun tag sélectionné');
      return result;
    }

    // Categorize the tags
    this.categorizeTags(tags, result.detected);

    // If we have NFO data, compare
    if (nfoData) {
      this.compareWithNFO(result, nfoData);
    }

    // If we have title data, compare
    if (titleData && titleData.components) {
      this.compareWithTitle(result, titleData);
    }

    // Check for missing essential tags
    this.checkMissingTags(result, nfoData, titleData);

    return result;
  },

  /**
   * Categorize tags into their respective categories using exact matching
   * @param {Array} tags Array of tags
   * @param {Object} detected Object to populate
   */
  categorizeTags(tags, detected) {
    for (const tag of tags) {
      const trimmed = tag.trim();

      // Use exact matching against La Cale's tag list
      // Each tag should only match ONE category
      if (this.isExactMatch(trimmed, LA_CALE_TAGS.resolution)) {
        detected.resolution.push(trimmed);
      } else if (this.isExactMatch(trimmed, LA_CALE_TAGS.videoCodec)) {
        detected.videoCodec.push(trimmed);
      } else if (this.isExactMatch(trimmed, LA_CALE_TAGS.videoSpecs)) {
        detected.videoSpecs.push(trimmed);
      } else if (this.isExactMatch(trimmed, LA_CALE_TAGS.audioCodec)) {
        detected.audioCodec.push(trimmed);
      } else if (this.isExactMatch(trimmed, LA_CALE_TAGS.audioLang)) {
        detected.audioLang.push(trimmed);
      } else if (this.isExactMatch(trimmed, LA_CALE_TAGS.subtitles)) {
        detected.subtitles.push(trimmed);
      } else if (this.isExactMatch(trimmed, LA_CALE_TAGS.source)) {
        detected.source.push(trimmed);
      } else if (this.isExactMatch(trimmed, LA_CALE_TAGS.container)) {
        detected.container.push(trimmed);
      }
      // Tags that don't match any category are ignored (genre, status, category tags)
    }
  },

  /**
   * Check if a tag exactly matches any value in a category
   * Handles minor whitespace differences but requires exact text match
   * @param {string} tag Tag to check
   * @param {Array} category Category values
   * @returns {boolean} True if exact match found
   */
  isExactMatch(tag, category) {
    if (!category) return false;
    const normalizedTag = tag.trim().replace(/\s+/g, ' ');
    return category.some(value => {
      const normalizedValue = value.trim().replace(/\s+/g, ' ');
      return normalizedValue === normalizedTag;
    });
  },

  /**
   * Compare detected tags with NFO data
   * @param {Object} result Validation result to update
   * @param {Object} nfoData Parsed NFO data
   */
  compareWithNFO(result, nfoData) {
    const summary = NFOParser.getSummary(nfoData);
    const detected = result.detected;

    // Check resolution match
    if (summary.resolution !== 'N/A' && detected.resolution.length > 0) {
      const nfoRes = this.normalizeResolution(summary.resolution);
      const tagRes = detected.resolution.map(r => this.normalizeResolution(r));

      // SD tag is valid for 576p and 480p
      const isValidMatch = tagRes.some(r => {
        if (r === nfoRes) return true;
        // SD is valid for 576p and 480p
        if (r === 'SD' && (nfoRes === '576P' || nfoRes === '480P')) return true;
        if (nfoRes === 'SD' && (r === '576P' || r === '480P')) return true;
        return false;
      });

      if (!isValidMatch) {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Résolution: tag=${detected.resolution.join(', ')} ≠ NFO=${summary.resolution}`
        );
        result.incorrect.push({ type: 'resolution', tag: detected.resolution, expected: summary.resolution });
      }
    }

    // Check video codec match
    if (summary.videoCodec !== 'N/A' && detected.videoCodec.length > 0) {
      const nfoCodec = this.normalizeVideoCodec(summary.videoCodec);
      const tagCodecs = detected.videoCodec.map(c => this.normalizeVideoCodec(c));

      if (!tagCodecs.some(c => c === nfoCodec || nfoCodec.includes(c) || c.includes(nfoCodec))) {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Codec vidéo: tag=${detected.videoCodec.join(', ')} ≠ NFO=${summary.videoCodec}`
        );
        result.incorrect.push({ type: 'videoCodec', tag: detected.videoCodec, expected: summary.videoCodec });
      }
    }

    // Note: HDR tag is not mandatory - no warning if absent

    // Bit depth warning
    if (summary.videoDepth && summary.videoDepth != 8) {
      if (!detected.videoSpecs.some(tag => tag.includes("bits"))) {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Aucun tag de profondeur de couleur sélectionné mais nécessaire (NFO ≠ 8 bits)`
        );
        result.warnings.push(`Tag profondeur couleur manquant alors que vidéo ${summary.videoDepth} bits (NFO)`)
      }
    }

    const bitDepthTags = detected.videoSpecs.filter(tag => tag.includes("bits"))
    if (bitDepthTags.length == 1) {
      const bitDepthTag = bitDepthTags[0]
      if (bitDepthTag != summary.videoDepth + " bits") {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Profondeur couleur: tag=${bitDepthTag} ≠ NFO=${summary.videoDepth} bits`
        );
        result.incorrect.push({ type: 'videoDepth', tag: bitDepthTag, expected: summary.videoDepth + " bits" });
      }
    }

    // Check audio codec match
    if (summary.audioCodecs.length > 0 && detected.audioCodec.length > 0) {
      const nfoCodecs = summary.audioCodecs.map(c => this.normalizeAudioCodec(c));
      const tagCodecs = detected.audioCodec.map(c => this.normalizeAudioCodec(c));

      // Check if all NFO codecs are covered by tags (strict matching)
      // AC3 and E-AC3 are DIFFERENT codecs
      const unmatchedNfoCodecs = nfoCodecs.filter(nc =>
        !tagCodecs.some(tc => tc === nc)
      );

      // Check if any tag doesn't match any NFO codec (extra/wrong tags)
      const unmatchedTags = tagCodecs.filter(tc =>
        !nfoCodecs.some(nc => nc === tc)
      );

      if (unmatchedNfoCodecs.length > 0) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push(
          `Tag audio manquant: ${unmatchedNfoCodecs.join(', ')} (NFO)`
        );
      }

      if (unmatchedTags.length > 0) {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Tag audio incorrect: ${unmatchedTags.join(', ')} ≠ NFO`
        );
      }
    }

    // Check audio language match
    if (summary.audioLanguages.length > 0 && detected.audioLang.length > 0) {
      const nfoLangs = summary.audioLanguages.map(l => this.normalizeLanguage(l));
      const tagLangs = detected.audioLang.map(l => this.normalizeLanguage(l));

      // Check for MULTI tag
      const hasMultiTag = tagLangs.some(l => l === 'MULTI');
      if (hasMultiTag && nfoLangs.length < 2) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push('Tag MULTI mais 1 langue dans NFO');
      }

      // Check for French tags
      const hasFrenchTag = tagLangs.some(l =>
        ['FRENCH', 'VFF', 'VFQ', 'VF', 'TRUEFRENCH', 'FR'].includes(l)
      );
      const hasFrenchAudio = nfoLangs.some(l =>
        ['FRENCH', 'FRANÇAIS', 'VFF', 'VFQ', 'VF', 'FR'].includes(l)
      );

      if (hasFrenchTag && !hasFrenchAudio) {
        result.status = STATUS.ERROR;
        result.issues.push('Tag français sans audio FR dans NFO');
        result.incorrect.push({ type: 'audioLang', tag: 'French', expected: 'Pas de piste française' });
      }
    }

    // Check subtitle tags vs NFO
    if (nfoData.subtitles && nfoData.subtitles.length > 0 && detected.subtitles.length === 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Tag sous-titres manquant');
    }
  },

  /**
   * Compare tags with title data
   * @param {Object} result Validation result
   * @param {Object} titleData Parsed title
   */
  compareWithTitle(result, titleData) {
    const components = titleData.components;
    const detected = result.detected;

    // Check resolution match with title
    if (components.resolution && detected.resolution.length > 0) {
      const titleRes = this.normalizeResolution(components.resolution);
      const tagRes = detected.resolution.map(r => this.normalizeResolution(r));

      if (!tagRes.some(r => r === titleRes)) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push(
          `Résolution: tag=${detected.resolution.join(', ')} ≠ titre=${components.resolution}`
        );
      }
    }

    // Check source match with title (title may have multiple sources like HDLight + WEBRip)
    if (components.source && detected.source.length > 0) {
      const titleSources = components.sources || [components.source];
      const titleSourcesNorm = titleSources.map(s => this.normalizeSource(s));
      const tagSources = detected.source.map(s => this.normalizeSource(s));

      // Check if any tag source matches any title source
      const hasMatch = tagSources.some(tagS =>
        titleSourcesNorm.some(titleS => this.sourcesMatch(tagS, titleS))
      );

      if (!hasMatch) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push(
          `Source: tag=${detected.source.join(', ')} ≠ titre=${titleSources.join(', ')}`
        );
      }

      // Check for missing source tags (title has source but no corresponding tag)
      for (const titleSource of titleSources) {
        const titleSourceNorm = this.normalizeSource(titleSource);
        const hasTag = tagSources.some(tagS => this.sourcesMatch(tagS, titleSourceNorm));
        if (!hasTag) {
          if (result.status === STATUS.OK) {
            result.status = STATUS.WARNING;
          }
          result.warnings.push(`Tag source manquant: ${titleSource}`);
        }
      }
    }
  },

  /**
   * Check for missing essential tags
   * @param {Object} result Validation result
   * @param {Object} nfoData NFO data
   * @param {Object} titleData Title data
   */
  checkMissingTags(result, nfoData, titleData) {
    const detected = result.detected;

    // Resolution tag is essential
    if (detected.resolution.length === 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Aucun tag de résolution sélectionné');

      // Suggest based on NFO or title
      if (nfoData && nfoData.video && nfoData.video.resolution) {
        result.missing.push({ type: 'resolution', expected: nfoData.video.resolution });
      } else if (titleData && titleData.components && titleData.components.resolution) {
        result.missing.push({ type: 'resolution', expected: titleData.components.resolution });
      }
    }

    // Source tag is recommended
    if (detected.source.length === 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Aucun tag de source sélectionné');

      if (titleData && titleData.components && titleData.components.source) {
        result.missing.push({ type: 'source', expected: titleData.components.source });
      }
    }

    // Audio language tag is recommended
    if (detected.audioLang.length === 0) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Aucun tag de langue audio sélectionné');
    }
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
    if (r.includes('8K') || r.includes('4320')) return '4320P';
    // SD resolutions: 480p, 576p, and SD tag are all equivalent
    if (r.includes('576') || r.includes('480') || r.includes('SD')) return 'SD';
    return r.replace(/[^A-Z0-9]/g, '');
  },

  /**
   * Normalize video codec for comparison
   * @param {string} codec Codec string
   * @returns {string} Normalized codec
   */
  normalizeVideoCodec(codec) {
    const c = codec.toUpperCase().replace(/[.\-\s]/g, '');
    if (c.includes('X264') || c.includes('H264') || c.includes('AVC')) return 'X264';
    if (c.includes('X265') || c.includes('H265') || c.includes('HEVC')) return 'X265';
    if (c.includes('AV1')) return 'AV1';
    if (c.includes('VP9')) return 'VP9';
    if (c.includes('VC1')) return 'VC1';
    return c;
  },

  /**
   * Normalize audio codec for comparison
   * @param {string} codec Codec string
   * @returns {string} Normalized codec
   */
  normalizeAudioCodec(codec) {
    const c = codec.toUpperCase().replace(/[\s\-]/g, '');
    if (c.includes('TRUEHD') && c.includes('ATMOS')) return 'TRUEHD ATMOS';
    if (c.includes('TRUEHD')) return 'TRUEHD';
    if (c.includes('EAC3') && c.includes('ATMOS')) return 'EAC3 ATMOS';
    if (c.includes('EAC3') || c.includes('DD+') || c.includes('DDPLUS')) return 'EAC3';
    if (c.includes('AC3') || c === 'DD') return 'AC3';
    if (c.includes('DTSHDMA')) return 'DTS-HD MA';
    if (c.includes('DTSHDHR')) return 'DTS-HD HR';
    if (c.includes('DTSX')) return 'DTS:X';
    if (c.includes('DTS')) return 'DTS';
    return c;
  },

  /**
   * Normalize language for comparison
   * @param {string} lang Language string
   * @returns {string} Normalized language
   */
  normalizeLanguage(lang) {
    const l = lang.toUpperCase().trim();
    if (l.includes('FRENCH') || l.includes('FRANÇAIS') || l === 'FR') return 'FRENCH';
    if (l.includes('ENGLISH') || l.includes('ANGLAIS') || l === 'EN' || l === 'ENG') return 'ENGLISH';
    if (l.includes('MULTI')) return 'MULTI';
    if (l.includes('VFF')) return 'VFF';
    if (l.includes('VFQ')) return 'VFQ';
    if (l.includes('TRUEFRENCH')) return 'TRUEFRENCH';
    return l;
  },

  /**
   * Normalize source for comparison
   * Handles variations like WEB-DL, WEB.DL, WEBDL
   * @param {string} source Source string
   * @returns {string} Normalized source
   */
  normalizeSource(source) {
    // Remove all separators (dots, hyphens, spaces) and uppercase
    const s = source.toUpperCase().replace(/[.\-\s]/g, '');
    if (s.includes('BLURAY') || s === 'BD' || s === 'BDRIP') return 'BLURAY';
    // WEB-DL and WEBRip are distinct, but plain "WEB" matches both
    if (s.includes('WEBDL')) return 'WEBDL';
    if (s.includes('WEBRIP')) return 'WEBRIP';
    if (s === 'WEB') return 'WEB'; // Generic web - matches both WEBDL and WEBRIP
    if (s.includes('DVDRIP')) return 'DVDRIP';
    if (s.includes('REMUX')) return 'REMUX';
    if (s.includes('HDLIGHT')) return 'HDLIGHT';
    if (s.includes('4KLIGHT')) return '4KLIGHT';
    if (s.includes('FULLDISC') || s === 'FULL') return 'FULLDISC';
    return s;
  },

  /**
   * Check if two sources are compatible (for WEB matching WEB-DL/WEBRip)
   * @param {string} source1 First source (normalized)
   * @param {string} source2 Second source (normalized)
   * @returns {boolean} True if compatible
   */
  sourcesMatch(source1, source2) {
    if (source1 === source2) return true;
    // WEB matches both WEBDL and WEBRIP
    if (source1 === 'WEB' && (source2 === 'WEBDL' || source2 === 'WEBRIP')) return true;
    if (source2 === 'WEB' && (source1 === 'WEBDL' || source1 === 'WEBRIP')) return true;
    // Partial matching
    if (source1.includes(source2) || source2.includes(source1)) return true;
    return false;
  },

  /**
   * Get summary of tag validation
   * @param {Object} result Validation result
   * @returns {string} Summary
   */
  getSummary(result) {
    const parts = [];
    const d = result.detected;

    if (d.resolution.length > 0) parts.push(`Résolution: ${d.resolution.join(', ')}`);
    if (d.source.length > 0) parts.push(`Source: ${d.source.join(', ')}`);
    if (d.videoCodec.length > 0) parts.push(`Codec vidéo: ${d.videoCodec.join(', ')}`);
    if (d.videoSpecs.length > 0) parts.push(`Specs vidéo: ${d.videoSpecs.join(', ')}`);
    if (d.audioCodec.length > 0) parts.push(`Codec audio: ${d.audioCodec.join(', ')}`);
    if (d.audioLang.length > 0) parts.push(`Langue: ${d.audioLang.join(', ')}`);
    if (d.subtitles.length > 0) parts.push(`Sous-titres: ${d.subtitles.join(', ')}`);
    if (d.container.length > 0) parts.push(`Container: ${d.container.join(', ')}`);

    return parts.join(' | ') || 'Aucun tag détecté';
  }
};
