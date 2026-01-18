/**
 * Message Generator for La Cale Torrent Validator
 * Generates French messages for validation issues
 */

const MessageGenerator = {
  // Rules links
  RULES_MOVIES: 'https://la-cale.space/forums/topic/d5e65k9sup7s73ag6gd0',
  RULES_TVSHOWS: 'https://la-cale.space/forums/topic/d5e6c89sup7s73ecfrt0',

  /**
   * Generate a concise one-line message from validation results
   * Format: "Merci de corriger la prez (issues), les tags (issues), le titre (issues)"
   * @param {Object} results All validation results
   * @param {string} title Optional torrent title to detect movie vs TV show
   * @returns {string} Concise message
   */
  generate(results, title = '') {
    const parts = [];
    let hasTMDBIssue = false;

    // Description issues (prez)
    const prezIssues = this.getShortDescriptionIssues(results.description);
    if (prezIssues.length > 0) {
      // Check if TMDB is the only issue
      if (prezIssues.length === 1 && prezIssues[0] === 'TMDB') {
        hasTMDBIssue = true;
      } else {
        // Filter out TMDB from regular prez issues if there are other issues
        const otherIssues = prezIssues.filter(i => i !== 'TMDB');
        if (otherIssues.length > 0) {
          parts.push(`la prez (${otherIssues.join(', ')})`);
        }
        if (prezIssues.includes('TMDB')) {
          hasTMDBIssue = true;
        }
      }
    }

    // Tags issues
    const tagsIssues = this.getShortTagsIssues(results.tags);
    if (tagsIssues.length > 0) {
      parts.push(`les tags (${tagsIssues.join(', ')})`);
    }

    // Title issues
    const titleIssues = this.getShortTitleIssues(results.title);
    if (titleIssues.length > 0) {
      parts.push(`le titre (${titleIssues.join(', ')})`);
    }

    // NFO issues
    const nfoIssues = this.getShortNFOIssues(results.nfo);
    if (nfoIssues.length > 0) {
      parts.push(`le NFO (${nfoIssues.join(', ')})`);
    }

    // Files issues
    const filesIssues = this.getShortFilesIssues(results.files);
    if (filesIssues.length > 0) {
      parts.push(`les fichiers (${filesIssues.join(', ')})`);
    }

    if (parts.length === 0 && !hasTMDBIssue) {
      return '';
    }

    // Detect if TV show (has season/episode pattern) or movie
    const isTVShow = this.isTVShow(title, results);
    const rulesLink = isTVShow ? this.RULES_TVSHOWS : this.RULES_MOVIES;

    // Build message
    let message = '';
    if (parts.length > 0) {
      message = `Merci de corriger ${parts.join(', ')}`;
    }

    if (hasTMDBIssue) {
      if (message) {
        message += ', et de sélectionner le contenu dans le champ TMDB';
      } else {
        message = 'Merci de sélectionner le contenu dans le champ TMDB';
      }
    }

    return `${message}. ${rulesLink}`;
  },

  /**
   * Detect if content is a TV show based on title or parsed data
   * @param {string} title Torrent title
   * @param {Object} results Validation results
   * @returns {boolean} True if TV show
   */
  isTVShow(title, results) {
    // Check title for season/episode patterns
    if (title) {
      const tvPattern = /\b(S\d{1,2}(?:E\d{1,2})?|(?:Saison|Season)\s*\d{1,2}|E\d{1,2})\b/i;
      if (tvPattern.test(title)) {
        return true;
      }
    }

    // Check parsed title components
    if (results.title?.parsed?.components?.episode) {
      return true;
    }

    return false;
  },

  /**
   * Get short description issues
   * @param {Object} result Description validation result
   * @returns {Array} Short issue descriptions
   */
  getShortDescriptionIssues(result) {
    if (!result) return [];
    const issues = [];
    const allIssues = [...(result.issues || []), ...(result.warnings || [])];

    for (const issue of allIssues) {
      const short = this.shortenDescriptionIssue(issue);
      if (short && !issues.includes(short)) {
        issues.push(short);
      }
    }
    return issues;
  },

  /**
   * Shorten a description issue
   * @param {string} issue Full issue text
   * @returns {string} Short version
   */
  shortenDescriptionIssue(issue) {
    if (issue.includes('TMDB ID manquant')) return 'TMDB';
    if (issue.includes('Codec vidéo') || issue.includes('codec vidéo')) return 'codec vidéo';
    // "Codec audio incorrect: AAC (NFO: AC3)" -> "codec audio incorrect (AAC → AC3)"
    if (issue.startsWith('Codec audio incorrect:')) {
      const match = issue.match(/Codec audio incorrect:\s*([^(]+)\s*\(NFO:\s*([^)]+)\)/i);
      return match ? `codec audio incorrect (${match[1].trim()} → ${match[2].trim()})` : 'codec audio incorrect';
    }
    // "Codec audio manquant: EAC3 ATMOS" -> "codec audio manquant (EAC3 ATMOS)"
    if (issue.startsWith('Codec audio manquant:')) {
      const match = issue.match(/Codec audio manquant:\s*([^(]+)/i);
      return match ? `codec audio manquant (${match[1].trim()})` : 'codec audio manquant';
    }
    if (issue.includes('Codec audio') || issue.includes('codec audio')) return 'codec audio';
    if (issue.includes('Qualité') || issue.includes('qualité')) return 'qualité';
    if (issue.includes('Taille')) return 'taille';
    if (issue.includes('Audio:') && issue.includes('manquant')) return 'langues audio';
    if (issue.includes('Sous-titres:') && issue.includes('manquant')) return 'sous-titres';
    // "X, Y manquant(s)" = specific fields missing in description
    if (issue.includes('manquant(s)')) {
      // Extract the missing fields: "Source, Format manquant(s)" -> "Source, Format manquant(s)"
      const match = issue.match(/(.+?)\s*manquant\(s\)/i);
      return match ? `${match[1]} manquant(s)` : 'champs manquants';
    }
    if (issue.includes('Synopsis')) return 'synopsis';
    if (issue.includes('Genre')) return 'genre';
    if (issue.includes('Année')) return 'année';
    if (issue.includes('valeur invalide')) return 'valeurs invalides';
    if (issue.includes('absente') || issue.includes('vide')) return 'description manquante';
    if (issue.includes('courte')) return 'trop courte';
    return null; // Skip unrecognized issues
  },

  /**
   * Get short tags issues
   * @param {Object} result Tags validation result
   * @returns {Array} Short issue descriptions
   */
  getShortTagsIssues(result) {
    if (!result) return [];
    const issues = [];
    const allIssues = [...(result.issues || []), ...(result.warnings || [])];

    for (const issue of allIssues) {
      const short = this.shortenTagsIssue(issue);
      if (short && !issues.includes(short)) {
        issues.push(short);
      }
    }
    return issues;
  },

  /**
   * Shorten a tags issue
   * @param {string} issue Full issue text
   * @returns {string} Short version
   */
  shortenTagsIssue(issue) {
    // "Tag audio incorrect: AC3 ≠ NFO" -> "AC3 incorrect"
    if (issue.includes('Tag audio incorrect')) {
      const match = issue.match(/incorrect:\s*(\S+)/);
      return match ? `${match[1]} incorrect` : 'codec audio incorrect';
    }
    // "Tag audio manquant: E-AC3" -> "E-AC3 manquant"
    if (issue.includes('Tag audio manquant')) {
      const match = issue.match(/manquant:\s*(.+?)(?:\s*\(|$)/);
      return match ? `${match[1]} manquant` : 'tag audio manquant';
    }
    // "Tag source manquant: HDLight" -> "tag HDLight manquant"
    if (issue.includes('Tag source manquant')) {
      const match = issue.match(/manquant:\s*(.+)/);
      return match ? `tag ${match[1]} manquant` : 'tag source manquant';
    }
    if (issue.includes('Résolution:') && issue.includes('≠')) return 'résolution incorrecte';
    if (issue.includes('Codec vidéo:') && issue.includes('≠')) return 'codec vidéo incorrect';
    if (issue.includes('français sans audio')) return 'tag français sans audio FR';
    if (issue.includes('MULTI mais')) return 'MULTI incorrect';
    if (issue.includes('Profondeur couleur:')) return 'profondeur de couleur incorrecte';
    if (issue.includes('Aucun tag de résolution')) return 'résolution manquante';
    if (issue.includes('Aucun tag de source')) return 'source manquante';
    if (issue.includes('Aucun tag de langue')) return 'langue manquante';
    if (issue.includes('Aucun tag de profondeur de couleur')) return 'profondeur de couleur manquante';
    if (issue.includes('Aucun tag sélectionné')) return 'aucun tag';
    if (issue.includes('sous-titres manquant')) return 'tag sous-titres manquant';
    return null;
  },

  /**
   * Get short title issues
   * @param {Object} result Title validation result
   * @returns {Array} Short issue descriptions
   */
  getShortTitleIssues(result) {
    if (!result) return [];
    const issues = [];
    const allIssues = [...(result.issues || []), ...(result.warnings || [])];

    for (const issue of allIssues) {
      const short = this.shortenTitleIssue(issue);
      if (short && !issues.includes(short)) {
        issues.push(short);
      }
    }
    return issues;
  },

  /**
   * Shorten a title issue
   * @param {string} issue Full issue text
   * @returns {string} Short version
   */
  shortenTitleIssue(issue) {
    if (issue.includes('Parenthèses')) return 'supprimer les parenthèses';
    if (issue.includes('Caractère interdit')) return 'caractères interdits';
    if (issue.includes('Accent')) return 'supprimer les accents';
    if (issue.includes('Apostrophe')) return 'remplacer apostrophe par point';
    if (issue.includes('Extension')) return 'supprimer extension';
    if (issue.includes('Team manquante')) return 'team manquante';
    if (issue.includes('Underscore')) return 'remplacer underscores';
    if (issue.includes('non capitalisé')) return 'capitalisation';
    if (issue.includes('Résolution:') && issue.includes('≠')) return 'résolution incorrecte';
    if (issue.includes('Codec:') && issue.includes('≠')) return 'codec incorrect';
    if (issue.includes('Source:') && issue.includes('≠')) return 'source incorrecte';
    if (issue.includes('Langue:') && issue.includes('≠')) return 'langue incorrecte';
    // Missing required components
    if (issue.includes('Source manquant')) return 'source manquante';
    if (issue.includes('Résolution manquant')) return 'résolution manquante';
    if (issue.includes('Codec vidéo manquant')) return 'codec vidéo manquant';
    return null;
  },

  /**
   * Get short NFO issues
   * @param {Object} result NFO validation result
   * @returns {Array} Short issue descriptions
   */
  getShortNFOIssues(result) {
    if (!result) return [];
    const issues = [];
    const allIssues = [...(result.issues || []), ...(result.warnings || [])];

    for (const issue of allIssues) {
      const short = this.shortenNFOIssue(issue);
      if (short && !issues.includes(short)) {
        issues.push(short);
      }
    }
    return issues;
  },

  /**
   * Shorten an NFO issue
   * @param {string} issue Full issue text
   * @returns {string} Short version
   */
  shortenNFOIssue(issue) {
    if (issue.includes('XML')) return 'format XML interdit';
    if (issue.includes('absent') || issue.includes('vide')) return 'NFO manquant';
    if (issue.includes('Complete name') || issue.includes('chemin complet')) return 'chemin dans "Complete name"';
    if (issue.includes('Section vidéo manquante')) return 'section vidéo manquante';
    if (issue.includes('Aucune piste audio')) return 'section audio manquante';
    if (issue.includes('codec non spécifié') && issue.includes('audio')) return 'codec audio non spécifié';
    if (issue.includes('Codec vidéo non spécifié')) return 'codec vidéo non spécifié';
    if (issue.includes('Résolution non spécifiée')) return 'résolution non spécifiée';
    return null;
  },

  /**
   * Get short files issues
   * @param {Object} result Files validation result
   * @returns {Array} Short issue descriptions
   */
  getShortFilesIssues(result) {
    if (!result) return [];
    const issues = [];
    const allIssues = [...(result.issues || []), ...(result.warnings || [])];

    for (const issue of allIssues) {
      const short = this.shortenFilesIssue(issue);
      if (short && !issues.includes(short)) {
        issues.push(short);
      }
    }
    return issues;
  },

  /**
   * Shorten a files issue
   * @param {string} issue Full issue text
   * @returns {string} Short version
   */
  shortenFilesIssue(issue) {
    if (issue.includes('Sous-titres externes')) return 'sous-titres externes interdits';
    if (issue.includes('exécutables')) return 'fichiers exécutables interdits';
    if (issue.includes('sample')) return 'fichier sample';
    if (issue.includes('NFO manquant')) return 'fichier NFO manquant';
    if (issue.includes('Fichiers .pad interdits')) return 'fichiers .pad interdits';
    return null;
  },

  /**
   * Generate a short summary for quick view
   * @param {Object} results All validation results
   * @returns {string} Short summary
   */
  generateShortSummary(results) {
    const issues = [];

    if (results.title?.status === STATUS.ERROR) {
      issues.push('Titre invalide');
    }
    if (results.tags?.status === STATUS.ERROR) {
      issues.push('Tags incorrects');
    }
    if (results.nfo?.status === STATUS.ERROR) {
      issues.push('NFO problématique');
    }
    if (results.description?.status === STATUS.ERROR) {
      issues.push('Description incomplète');
    }
    if (results.files?.status === STATUS.ERROR) {
      issues.push('Fichiers interdits');
    }

    if (issues.length === 0) {
      const warnings = [];
      if (results.title?.status === STATUS.WARNING) warnings.push('titre');
      if (results.tags?.status === STATUS.WARNING) warnings.push('tags');
      if (results.nfo?.status === STATUS.WARNING) warnings.push('NFO');
      if (results.description?.status === STATUS.WARNING) warnings.push('description');
      if (results.files?.status === STATUS.WARNING) warnings.push('fichiers');

      if (warnings.length > 0) {
        return `Avertissements: ${warnings.join(', ')}`;
      }
      return 'Aucun problème détecté';
    }

    return issues.join(', ');
  },

  /**
   * Check if any issues exist
   * @param {Object} results All validation results
   * @returns {boolean} True if issues exist
   */
  hasIssues(results) {
    return Object.values(results).some(r => r && r.status === STATUS.ERROR);
  },

  /**
   * Check if any warnings exist
   * @param {Object} results All validation results
   * @returns {boolean} True if warnings exist
   */
  hasWarnings(results) {
    return Object.values(results).some(r => r && r.status === STATUS.WARNING);
  }
};
