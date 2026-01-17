/**
 * Title Parser for La Cale Torrent Validator
 * Parses torrent names to extract components
 * Expected format: Title.Episode.Lang.Resolution.Source.Codec-Team
 */

const TitleParser = {
  // Patterns for detecting components
  patterns: {
    // Resolution patterns
    resolution: /\b(2160p|4K|UHD|1080p|1080i|720p|576p|480p|SD)\b/i,

    // Source patterns - handle both dot and hyphen separators (WEB.DL, WEB-DL, WEBDL)
    // Note: Streaming service tags (NF, AMZN, etc.) are handled separately
    // WEB alone is treated as WEB-DL shortcut
    source: /\b(Blu[.\-]?Ray|BDRip|BD|REMUX|WEB[.\-]?DL|WEB[.\-]?Rip|WEB|DVD[.\-]?Rip|HDTV|PDTV|TV[.\-]?Rip|TV|HD[.\-]?Light|4K[.\-]?Light|FULL|ISO|CAM|TS|TC|SCR)\b/i,

    // Streaming service patterns (Netflix, Amazon, Disney+, etc.)
    streamingService: /\b(NF|AMZN|ATVP|DSNP|HMAX|PCOK|PMTP|STAN|CRAV|IT|RED|iP|HBO|HULU|CBS|DCU)\b/i,

    // Video codec patterns
    videoCodec: /\b(x264|x265|H\.?264|H\.?265|AVC|HEVC|AV1|VC-?1|VP9|MPEG-?2|x266|H\.?266|VCC|XviD|DivX)\b/i,

    // Audio codec patterns
    audioCodec: /\b(AAC|AC3|AC-?3|DD|DTS|DTS-?HD|DTS:?X|E-?AC-?3|EAC3|DD\+|TrueHD|FLAC|LPCM|PCM|MP3|Opus|Atmos)\b/i,

    // Audio channels
    audioChannels: /\b([257]\.1|[12]\.0|7\.1\.4|5\.1\.2)\b/,

    // Language patterns
    language: /\b(FRENCH|TRUEFRENCH|MULTi|MULTI|VFF|VFQ|VFI|VF2|VF|VOSTFR|VO|ENGLISH|GERMAN|SPANISH|ITALIAN|JAPANESE|KOREAN)\b/i,

    // Episode patterns (TV shows)
    episode: /\b(S\d{1,2}(?:E\d{1,2})?(?:-?E?\d{1,2})?|(?:Saison|Season)\s*\d{1,2}|E\d{1,2})\b/i,

    // Year pattern
    year: /\b(19\d{2}|20\d{2})\b/,

    // Team name (after last hyphen) - allow @, _, and other common chars in team names
    team: /-([A-Za-z0-9@_]+)$/,

    // French translation suffix pattern
    frenchSuffix: /\s*\([^)]+\)\s*$/,

    // File extension (should NOT be in title)
    fileExtension: /\.(mkv|mp4|avi|iso|m2ts|nfo)$/i
  },

  /**
   * Parse a torrent title into components
   * @param {string} title Raw torrent title
   * @returns {Object} Parsed components
   */
  parse(title) {
    if (!title) {
      return { raw: '', components: {}, errors: ['Titre vide'] };
    }

    const result = {
      raw: title,
      cleaned: title,
      components: {},
      detectedSeparator: this.detectSeparator(title),
      errors: [],
      warnings: []
    };

    // Remove French translation suffix if present (e.g., "(Titre Français)")
    const frenchSuffixMatch = title.match(this.patterns.frenchSuffix);
    if (frenchSuffixMatch) {
      result.frenchSuffix = frenchSuffixMatch[0].trim();
      result.cleaned = title.replace(this.patterns.frenchSuffix, '').trim();
    }

    // Extract team name (must be done before other parsing)
    const teamMatch = result.cleaned.match(this.patterns.team);
    if (teamMatch) {
      result.components.team = teamMatch[1];
      result.cleaned = result.cleaned.replace(this.patterns.team, '');
    }

    // Check for file extension (error if present)
    const extMatch = result.cleaned.match(this.patterns.fileExtension);
    if (extMatch) {
      result.errors.push(`Extension de fichier détectée dans le titre: ${extMatch[0]}`);
      result.cleaned = result.cleaned.replace(this.patterns.fileExtension, '');
    }

    // Extract other components
    this.extractComponent(result, 'resolution', this.patterns.resolution);
    this.extractAllSources(result); // Extract ALL source tags (HDLight + WEBRip, etc.)
    this.extractComponent(result, 'streamingService', this.patterns.streamingService);
    this.extractComponent(result, 'videoCodec', this.patterns.videoCodec);
    this.extractComponent(result, 'audioCodec', this.patterns.audioCodec);
    this.extractComponent(result, 'audioChannels', this.patterns.audioChannels);
    this.extractAllLanguages(result); // Extract ALL language tags
    this.extractComponent(result, 'episode', this.patterns.episode);
    this.extractComponent(result, 'year', this.patterns.year);

    // What remains should be the title
    result.components.name = this.extractName(result.cleaned);

    return result;
  },

  /**
   * Extract all source tags from title (handles HDLight + WEBRip, etc.)
   * @param {Object} result Result object to update
   */
  extractAllSources(result) {
    const sources = [];
    let match;

    // Keep matching until no more source tags found
    while ((match = result.cleaned.match(this.patterns.source)) !== null) {
      const tag = match[1] || match[0];
      sources.push(tag);
      result.cleaned = result.cleaned.replace(match[0], ' ').trim();
    }

    if (sources.length > 0) {
      // Primary source for validation (use first one)
      result.components.source = sources[0];
      // Store all sources for comparison
      result.components.sources = sources;
    }
  },

  /**
   * Extract all language tags from title (handles MULTi + VF2, etc.)
   * MULTi is the primary language tag, VF2/VFF/VFQ/VFi/TRUEFRENCH are LangueInfo (secondary)
   * @param {Object} result Result object to update
   */
  extractAllLanguages(result) {
    const languages = [];
    const langueInfo = []; // Secondary language info: VF2, VFF, VFQ, VFi, TRUEFRENCH, etc.
    let match;

    // LangueInfo tags (secondary, don't need validation against La Cale tags)
    const langueInfoTags = ['VF2', 'VFF', 'VFQ', 'VFI', 'TRUEFRENCH', 'VOF', 'VOQ', 'AD'];

    // Keep matching until no more language tags found
    while ((match = result.cleaned.match(this.patterns.language)) !== null) {
      const tag = match[1] || match[0];
      const tagUpper = tag.toUpperCase();

      // Separate primary language from LangueInfo
      if (langueInfoTags.includes(tagUpper)) {
        langueInfo.push(tag);
      } else {
        languages.push(tag);
      }
      result.cleaned = result.cleaned.replace(match[0], ' ').trim();
    }

    if (languages.length > 0) {
      // Primary language (MULTi, FRENCH, VOSTFR, etc.) - this is what gets validated
      result.components.language = languages[0]; // Use first primary language for validation
      result.components.languages = languages;
    }

    if (langueInfo.length > 0) {
      // Secondary LangueInfo (VF2, VFF, etc.) - stored but not validated against La Cale tags
      result.components.langueInfo = langueInfo;
    }
  },

  /**
   * Detect the separator used in the title
   * @param {string} title Title to analyze
   * @returns {string} Detected separator ('.' or ' ')
   */
  detectSeparator(title) {
    const dotCount = (title.match(/\./g) || []).length;
    const spaceCount = (title.match(/ /g) || []).length;

    // If dots are more common, it's dot-separated
    return dotCount > spaceCount ? '.' : ' ';
  },

  /**
   * Extract a component from the title
   * @param {Object} result Result object to update
   * @param {string} name Component name
   * @param {RegExp} pattern Pattern to match
   */
  extractComponent(result, name, pattern) {
    const match = result.cleaned.match(pattern);
    if (match) {
      result.components[name] = match[1] || match[0];
      result.cleaned = result.cleaned.replace(match[0], ' ').trim();
    }
  },

  /**
   * Extract the actual title name from remaining text
   * @param {string} remaining Remaining text after component extraction
   * @returns {string} Clean title name
   */
  extractName(remaining) {
    // Clean up separators and extra spaces
    return remaining
      .replace(/\./g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^\s*[-_]\s*/, '')
      .replace(/\s*[-_]\s*$/, '')
      .trim();
  },

  /**
   * Normalize a component value for comparison
   * @param {string} type Component type
   * @param {string} value Value to normalize
   * @returns {string} Normalized value
   */
  normalize(type, value) {
    if (!value) return '';

    const v = value.toLowerCase();

    if (type === 'videoCodec') {
      return CODEC_NORMALIZATIONS[v] || v;
    }

    if (type === 'audioCodec') {
      return CODEC_NORMALIZATIONS[v] || v;
    }

    if (type === 'resolution') {
      return RESOLUTION_NORMALIZATIONS[v] || v;
    }

    if (type === 'source') {
      // Normalize source names - handle dot, hyphen, or no separator
      const normalized = v.replace(/[.\-]/g, '');
      if (normalized.includes('bluray') || v === 'bd' || v === 'bdrip') return 'bluray';
      if (normalized.includes('webdl') || normalized === 'webdl' || normalized === 'web') return 'web-dl';
      if (normalized.includes('webrip')) return 'webrip';
      if (normalized.includes('dvdrip')) return 'dvdrip';
      if (normalized.includes('hdlight')) return 'hdlight';
      if (normalized.includes('4klight')) return '4klight';
      if (normalized.includes('tvrip')) return 'tvrip';
    }

    return v;
  },

  /**
   * Check if a title uses valid separators
   * @param {string} title Title to check
   * @returns {Object} Validation result
   */
  validateSeparators(title) {
    const issues = [];

    // Check for forbidden characters
    for (const char of FORBIDDEN_TITLE_CHARS) {
      if (title.includes(char)) {
        issues.push(`Caractère interdit: "${char}"`);
      }
    }

    // Check for parentheses with dot separators
    // Parentheses are ONLY allowed when using spaces as separators
    const separator = this.detectSeparator(title);
    if (separator === '.' && (title.includes('(') || title.includes(')'))) {
      issues.push('Parenthèses interdites avec séparateur "." (utiliser espaces ou supprimer les parenthèses)');
    }

    // Check for underscore (sometimes used but not ideal)
    if (title.includes('_')) {
      issues.push('Underscore "_" utilisé comme séparateur (préférer "." ou espace)');
    }

    // Check for accents
    const accentMatch = title.match(/[àâäéèêëïîôùûüçÀÂÄÉÈÊËÏÎÔÙÛÜÇ]/);
    if (accentMatch) {
      issues.push(`Accent détecté: "${accentMatch[0]}" (les accents doivent être supprimés)`);
    }

    // Check for apostrophe
    if (title.includes("'") || title.includes("'")) {
      issues.push('Apostrophe détectée (doit être remplacée par un point)');
    }

    return {
      valid: issues.length === 0,
      issues
    };
  },

  /**
   * Check title capitalization
   * @param {string} title Title to check
   * @returns {Object} Validation result
   */
  validateCapitalization(title) {
    // Extract just the name part (before technical info)
    const parsed = this.parse(title);
    const name = parsed.components.name || '';

    if (!name) return { valid: true, issues: [] };

    const words = name.split(/[\s.]+/);
    const issues = [];

    // Common words that can be lowercase
    const lowercaseAllowed = ['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'le', 'la', 'les', 'de', 'du', 'des', 'et', 'ou'];

    // Technical tags with non-standard capitalization (case-sensitive exceptions)
    const technicalExceptions = ['mHD', 'iPhone', 'iPad', 'iOS', 'macOS', 'iTunes', 'iNTEGRALE', 'iMAX'];

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      if (!word) continue;

      // Skip technical exceptions (exact match)
      if (technicalExceptions.includes(word)) continue;

      // First word should always be capitalized
      if (i === 0) {
        if (word[0] !== word[0].toUpperCase()) {
          issues.push(`Premier mot non capitalisé: "${word}"`);
        }
      } else if (!lowercaseAllowed.includes(word.toLowerCase())) {
        // Other words should be capitalized unless in the allowed list
        if (word[0] !== word[0].toUpperCase() && word.length > 2) {
          issues.push(`Mot non capitalisé: "${word}"`);
        }
      }
    }

    return {
      valid: issues.length === 0,
      issues
    };
  }
};
