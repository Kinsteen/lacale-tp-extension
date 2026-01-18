/**
 * Files Validator for La Cale Torrent Validator
 * Validates torrent file list
 */

const FilesValidator = {
  /**
   * Validate file list
   * @param {Array} files Array of file objects
   * @param {Object} titleData Parsed title data (for context)
   * @returns {Object} Validation result
   */
  validate(files, titleData) {
    const result = {
      status: STATUS.OK,
      issues: [],
      warnings: [],
      stats: {
        total: 0,
        video: 0,
        audio: 0,
        subtitle: 0,
        other: 0
      },
      forbidden: [],
      suspicious: []
    };

    if (!files || files.length === 0) {
      result.status = STATUS.WARNING;
      result.warnings.push('Liste de fichiers vide ou non détectée');
      return result;
    }

    result.stats.total = files.length;

    // Check if this might be a Scene release or FULL Disc (exceptions)
    const isScene = this.detectSceneRelease(titleData);
    const isFullDisc = this.detectFullDisc(files, titleData);

    // Analyze each file
    for (const file of files) {
      const fileName = typeof file === 'string' ? file : (file.name || file.path || '');
      if (!fileName) continue;

      const ext = this.getExtension(fileName).toLowerCase();

      // Categorize file
      this.categorizeFile(ext, result.stats);

      // Check for forbidden extensions
      if (FORBIDDEN_FILE_EXTENSIONS.includes(ext)) {
        result.forbidden.push({
          name: fileName,
          extension: ext,
          reason: 'Sous-titre externe'
        });
      }

      // Check for suspicious files
      this.checkSuspicious(fileName, ext, result);


      // Check for .pad files (bittorrent v2)
      if (/.pad\//.test(fileName)) {
        result.forbidden.push({
          name: fileName,
          extension: ext,
          reason: 'Pad file (bittorrent v2)'
        });
      }
    }

    // Apply validation rules
    this.applyRules(result, isScene, isFullDisc);

    return result;
  },

  /**
   * Get file extension
   * @param {string} fileName File name
   * @returns {string} Extension including dot
   */
  getExtension(fileName) {
    const match = fileName.match(/\.[^.]+$/);
    return match ? match[0] : '';
  },

  /**
   * Categorize file by extension
   * @param {string} ext File extension
   * @param {Object} stats Stats object to update
   */
  categorizeFile(ext, stats) {
    const videoExts = ['.mkv', '.mp4', '.avi', '.m2ts', '.vob', '.iso'];
    const audioExts = ['.mp3', '.flac', '.wav', '.aac', '.ac3', '.dts'];
    const subtitleExts = ['.srt', '.ass', '.ssa', '.sub', '.idx', '.sup'];

    if (videoExts.includes(ext)) {
      stats.video++;
    } else if (audioExts.includes(ext)) {
      stats.audio++;
    } else if (subtitleExts.includes(ext)) {
      stats.subtitle++;
    } else {
      stats.other++;
    }
  },

  /**
   * Check for suspicious files
   * @param {string} fileName File name
   * @param {string} ext File extension
   * @param {Object} result Result to update
   */
  checkSuspicious(fileName, ext, result) {
    const lowerName = fileName.toLowerCase();

    // Sample files
    if (lowerName.includes('sample')) {
      result.suspicious.push({
        name: fileName,
        reason: 'Fichier sample détecté'
      });
    }

    // Executable files
    if (['.exe', '.bat', '.cmd', '.msi', '.scr', '.com'].includes(ext)) {
      result.suspicious.push({
        name: fileName,
        reason: 'Fichier exécutable'
      });
    }

    // Archive files (might be OK for some releases)
    if (['.rar', '.zip', '.7z'].includes(ext)) {
      result.suspicious.push({
        name: fileName,
        reason: 'Fichier archive'
      });
    }

    // Text files that are not NFO
    if (['.txt', '.url', '.lnk'].includes(ext)) {
      result.suspicious.push({
        name: fileName,
        reason: 'Fichier texte non-NFO'
      });
    }
  },

  /**
   * Detect if this is a Scene release
   * @param {Object} titleData Parsed title
   * @returns {boolean} True if Scene release
   */
  detectSceneRelease(titleData) {
    if (!titleData || !titleData.components) return false;

    const team = titleData.components.team;
    if (!team) return false;

    // Scene groups typically have short names
    // This is a simple heuristic
    return team.length <= 10 && team.match(/^[A-Z0-9]+$/i);
  },

  /**
   * Detect if this is a FULL Disc release
   * @param {Array} files Files array
   * @param {Object} titleData Parsed title
   * @returns {boolean} True if FULL Disc
   */
  detectFullDisc(files, titleData) {
    // Check title for FULL indicator
    if (titleData && titleData.components) {
      const source = (titleData.components.source || '').toUpperCase();
      if (source.includes('FULL') || source.includes('ISO')) {
        return true;
      }
    }

    // Check for disc structure files
    const hasDiscStructure = files.some(f => {
      const name = (typeof f === 'string' ? f : f.name || '').toUpperCase();
      return name.includes('BDMV') ||
             name.includes('VIDEO_TS') ||
             name.includes('CERTIFICATE') ||
             name.endsWith('.ISO') ||
             name.endsWith('.M2TS');
    });

    return hasDiscStructure;
  },

  /**
   * Apply validation rules
   * @param {Object} result Validation result
   * @param {boolean} isScene Is Scene release
   * @param {boolean} isFullDisc Is FULL Disc
   */
  applyRules(result, isScene, isFullDisc) {
    // External subtitles are forbidden (unless Scene/FULL)
    for (const forbidden of result.forbidden) {
      if (forbidden.reason.includes("Sous-titres externes")) {
        if (isScene || isFullDisc) {
          // Downgrade to warning for Scene/FULL
          if (result.status === STATUS.OK) {
            result.status = STATUS.WARNING;
          }
          result.warnings.push(
            `Sous-titres externes détectés (${result.forbidden.length}). ` +
            `Toléré pour les releases Scene/FULL Disc, mais à vérifier.`
          );
        } else {
          result.status = STATUS.ERROR;
          result.issues.push(
            `Sous-titres externes interdits: ${result.forbidden.map(f => f.name).join(', ')}`
          );
        }
      }
      if (forbidden.reason.includes("Pad")) {
          result.status = STATUS.ERROR;
          result.issues.push(
            `Fichiers .pad interdits (bittorrent v2): ${result.forbidden.map(f => f.name).join(', ')}`
          );
      }
    }

    // Suspicious files
    if (result.suspicious.length > 0) {
      const executables = result.suspicious.filter(s => s.reason === 'Fichier exécutable');
      const samples = result.suspicious.filter(s => s.reason === 'Fichier sample détecté');
      const archives = result.suspicious.filter(s => s.reason === 'Fichier archive');

      // Executables are always errors
      if (executables.length > 0) {
        result.status = STATUS.ERROR;
        result.issues.push(
          `Fichiers exécutables détectés: ${executables.map(e => e.name).join(', ')}`
        );
      }

      // Samples are warnings
      if (samples.length > 0) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push(
          `Fichiers sample détectés: ${samples.map(s => s.name).join(', ')}`
        );
      }

      // Archives are warnings (might be OK for Scene)
      if (archives.length > 0 && !isScene) {
        if (result.status === STATUS.OK) {
          result.status = STATUS.WARNING;
        }
        result.warnings.push(
          `Fichiers archive détectés: ${archives.map(a => a.name).join(', ')}`
        );
      }
    }

    // No video files
    if (result.stats.video === 0 && !isFullDisc) {
      if (result.status === STATUS.OK) {
        result.status = STATUS.WARNING;
      }
      result.warnings.push('Aucun fichier vidéo détecté');
    }
  },

  /**
   * Get summary of file validation
   * @param {Object} result Validation result
   * @returns {string} Summary
   */
  getSummary(result) {
    const parts = [];
    const s = result.stats;

    parts.push(`Total: ${s.total} fichiers`);
    if (s.video > 0) parts.push(`Vidéo: ${s.video}`);
    if (s.audio > 0) parts.push(`Audio: ${s.audio}`);
    if (s.subtitle > 0) parts.push(`ST: ${s.subtitle}`);

    if (result.forbidden.length > 0) {
      parts.push(`Interdits: ${result.forbidden.length}`);
    }

    return parts.join(' | ');
  },

  /**
   * Get forbidden files list for message
   * @param {Object} result Validation result
   * @returns {Array} List of forbidden file descriptions
   */
  getForbiddenList(result) {
    return result.forbidden.map(f => `${f.name} (${f.reason})`);
  }
};
