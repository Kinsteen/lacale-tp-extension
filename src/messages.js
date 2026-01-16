/**
 * Message Generator for La Cale Torrent Validator
 * Generates French messages for validation issues
 */

const MessageGenerator = {
  /**
   * Generate a complete message from validation results
   * @param {Object} results All validation results
   * @returns {string} Complete message
   */
  generate(results) {
    const sections = [];

    // Header
    sections.push(this.getHeader());

    // Title issues
    if (results.title && (results.title.issues.length > 0 || results.title.warnings.length > 0)) {
      sections.push(this.getTitleSection(results.title));
    }

    // Tags issues
    if (results.tags && (results.tags.issues.length > 0 || results.tags.warnings.length > 0)) {
      sections.push(this.getTagsSection(results.tags));
    }

    // NFO issues
    if (results.nfo && (results.nfo.issues.length > 0 || results.nfo.warnings.length > 0)) {
      sections.push(this.getNFOSection(results.nfo));
    }

    // Description issues
    if (results.description && (results.description.issues.length > 0 || results.description.warnings.length > 0)) {
      sections.push(this.getDescriptionSection(results.description));
    }

    // Files issues
    if (results.files && (results.files.issues.length > 0 || results.files.warnings.length > 0)) {
      sections.push(this.getFilesSection(results.files));
    }

    // Footer
    sections.push(this.getFooter());

    return sections.filter(s => s).join('\n\n');
  },

  /**
   * Get message header
   * @returns {string} Header text
   */
  getHeader() {
    return `Bonjour,

Merci pour votre upload ! Cependant, quelques corrections sont nécessaires avant validation :`;
  },

  /**
   * Get footer
   * @returns {string} Footer text
   */
  getFooter() {
    return `Merci d'effectuer ces corrections dans les meilleurs délais.

Cordialement,
L'équipe de validation`;
  },

  /**
   * Generate title section
   * @param {Object} titleResult Title validation result
   * @returns {string} Title section
   */
  getTitleSection(titleResult) {
    const items = [];

    if (titleResult.issues.length > 0) {
      items.push('**TITRE (Erreurs) :**');
      for (const issue of titleResult.issues) {
        items.push(`  - ${this.formatTitleIssue(issue)}`);
      }
    }

    if (titleResult.warnings.length > 0) {
      items.push('**TITRE (Avertissements) :**');
      for (const warning of titleResult.warnings) {
        items.push(`  - ${this.formatTitleIssue(warning)}`);
      }
    }

    return items.join('\n');
  },

  /**
   * Format title issue for message
   * @param {string} issue Issue text
   * @returns {string} Formatted issue
   */
  formatTitleIssue(issue) {
    // Specific formatting for common issues
    if (issue.includes('Caractère interdit')) {
      return `${issue}. Les caractères spéciaux ne sont pas autorisés dans le titre.`;
    }
    if (issue.includes('Accent détecté')) {
      return `${issue}. Remplacez les accents (ex: "L'été" → "L.Ete").`;
    }
    if (issue.includes('Apostrophe')) {
      return `Apostrophe détectée. Remplacez par un point (ex: "L'homme" → "L.Homme").`;
    }
    if (issue.includes('Extension de fichier')) {
      return `${issue}. Le titre ne doit pas contenir d'extension.`;
    }
    if (issue.includes('Team absent')) {
      return `Nom de team manquant. Format attendu: Titre.Resolution.Source.Codec-TEAM`;
    }
    if (issue.includes('incohérent')) {
      return issue + '. Assurez-vous que le titre correspond aux informations techniques du release.';
    }
    return issue;
  },

  /**
   * Generate tags section
   * @param {Object} tagsResult Tags validation result
   * @returns {string} Tags section
   */
  getTagsSection(tagsResult) {
    const items = [];

    if (tagsResult.issues.length > 0) {
      items.push('**TAGS (Erreurs) :**');
      for (const issue of tagsResult.issues) {
        items.push(`  - ${this.formatTagsIssue(issue)}`);
      }
    }

    if (tagsResult.warnings.length > 0) {
      items.push('**TAGS (Avertissements) :**');
      for (const warning of tagsResult.warnings) {
        items.push(`  - ${this.formatTagsIssue(warning)}`);
      }
    }

    // Add missing tags suggestions
    if (tagsResult.missing && tagsResult.missing.length > 0) {
      items.push('  Tags suggérés :');
      for (const missing of tagsResult.missing) {
        items.push(`    → Ajouter: ${missing.expected} (${missing.type})`);
      }
    }

    return items.join('\n');
  },

  /**
   * Format tags issue for message
   * @param {string} issue Issue text
   * @returns {string} Formatted issue
   */
  formatTagsIssue(issue) {
    if (issue.includes('incohérent')) {
      return issue + '. Vérifiez que les tags correspondent au contenu.';
    }
    if (issue.includes('Aucun tag')) {
      return issue + '. Veuillez sélectionner les tags appropriés.';
    }
    return issue;
  },

  /**
   * Generate NFO section
   * @param {Object} nfoResult NFO validation result
   * @returns {string} NFO section
   */
  getNFOSection(nfoResult) {
    const items = [];

    if (nfoResult.issues.length > 0) {
      items.push('**NFO (Erreurs) :**');
      for (const issue of nfoResult.issues) {
        items.push(`  - ${this.formatNFOIssue(issue)}`);
      }
    }

    if (nfoResult.warnings.length > 0) {
      items.push('**NFO (Avertissements) :**');
      for (const warning of nfoResult.warnings) {
        items.push(`  - ${this.formatNFOIssue(warning)}`);
      }
    }

    return items.join('\n');
  },

  /**
   * Format NFO issue for message
   * @param {string} issue Issue text
   * @returns {string} Formatted issue
   */
  formatNFOIssue(issue) {
    if (issue.includes('XML')) {
      return `Le NFO est au format XML. Veuillez fournir un NFO en texte brut (format MediaInfo classique).`;
    }
    if (issue.includes('absent') || issue.includes('vide')) {
      return `NFO manquant. Un NFO avec les informations techniques est requis.`;
    }
    if (issue.includes('manquante')) {
      return issue + '. Ces informations sont obligatoires dans le NFO.';
    }
    if (issue.includes('non spécifié') || issue.includes('non détecté')) {
      return issue + '. Vérifiez que le NFO contient bien cette information.';
    }
    return issue;
  },

  /**
   * Generate description section
   * @param {Object} descResult Description validation result
   * @returns {string} Description section
   */
  getDescriptionSection(descResult) {
    const items = [];

    if (descResult.issues.length > 0) {
      items.push('**DESCRIPTION (Erreurs) :**');
      for (const issue of descResult.issues) {
        items.push(`  - ${this.formatDescriptionIssue(issue)}`);
      }
    }

    if (descResult.warnings.length > 0) {
      items.push('**DESCRIPTION (Avertissements) :**');
      for (const warning of descResult.warnings) {
        items.push(`  - ${this.formatDescriptionIssue(warning)}`);
      }
    }

    // Add missing sections
    if (descResult.missing && descResult.missing.length > 0) {
      items.push('  Sections à ajouter :');
      for (const missing of descResult.missing) {
        items.push(`    → ${missing}`);
      }
    }

    return items.join('\n');
  },

  /**
   * Format description issue for message
   * @param {string} issue Issue text
   * @returns {string} Formatted issue
   */
  formatDescriptionIssue(issue) {
    if (issue.includes('absente') || issue.includes('vide')) {
      return `Description manquante. Veuillez ajouter une description complète.`;
    }
    if (issue.includes('courte')) {
      return issue + '. La description doit être plus détaillée.';
    }
    if (issue.includes('DETAILS')) {
      return `Section "--- DETAILS ---" manquante. Ajoutez cette section avec: Qualité, Format, Codec Vidéo, Codec Audio, Langues, Sous-titres, Taille.`;
    }
    if (issue.includes('placeholder')) {
      return issue + '. Remplacez le texte placeholder par les vraies informations.';
    }
    return issue;
  },

  /**
   * Generate files section
   * @param {Object} filesResult Files validation result
   * @returns {string} Files section
   */
  getFilesSection(filesResult) {
    const items = [];

    if (filesResult.issues.length > 0) {
      items.push('**FICHIERS (Erreurs) :**');
      for (const issue of filesResult.issues) {
        items.push(`  - ${this.formatFilesIssue(issue)}`);
      }
    }

    if (filesResult.warnings.length > 0) {
      items.push('**FICHIERS (Avertissements) :**');
      for (const warning of filesResult.warnings) {
        items.push(`  - ${this.formatFilesIssue(warning)}`);
      }
    }

    return items.join('\n');
  },

  /**
   * Format files issue for message
   * @param {string} issue Issue text
   * @returns {string} Formatted issue
   */
  formatFilesIssue(issue) {
    if (issue.includes('Sous-titres externes')) {
      return `Sous-titres externes interdits. Les sous-titres doivent être intégrés dans le fichier vidéo (muxés en MKV).`;
    }
    if (issue.includes('exécutables')) {
      return `Fichiers exécutables détectés. Ces fichiers sont strictement interdits.`;
    }
    if (issue.includes('sample')) {
      return issue + '. Les fichiers sample ne sont généralement pas nécessaires.';
    }
    return issue;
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
