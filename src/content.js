/**
 * Content Script Entry Point for La Cale Torrent Validator
 * Main orchestration of extraction, validation, and UI rendering
 */

(function() {
  'use strict';

  console.log('[La Cale Validator] Extension loaded');

  /**
   * Main validator controller
   */
  const Validator = {
    results: null,
    data: null,

    /**
     * Initialize the validator
     */
    init() {
      // Wait for page to be fully loaded
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => this.run());
      } else {
        // Small delay to ensure dynamic content is loaded
        setTimeout(() => this.run(), 500);
      }

      // Listen for refresh events
      document.addEventListener('lc-validator-refresh', () => this.run());
    },

    /**
     * Run the validation process
     */
    run() {
      console.log('[La Cale Validator] Starting validation...');

      try {
        // Show loading state
        ValidatorUI.showLoading();

        // Extract data from page
        this.data = TorrentExtractor.extract();
        console.log('[La Cale Validator] Extracted data:', this.data);

        if (!this.data || (!this.data.title && !this.data.nfo)) {
          ValidatorUI.showError('Impossible d\'extraire les données du torrent. Vérifiez que vous êtes sur une page de torrent.');
          return;
        }

        // Run all validations
        this.results = this.validate(this.data);
        console.log('[La Cale Validator] Validation results:', this.results);

        // Render UI
        ValidatorUI.render(this.results);

      } catch (error) {
        console.error('[La Cale Validator] Error:', error);
        ValidatorUI.showError(`Erreur lors de la validation: ${error.message}`);
      }
    },

    /**
     * Run all validators
     * @param {Object} data Extracted torrent data
     * @returns {Object} All validation results
     */
    validate(data) {
      const results = {};

      // Validate NFO first (needed by other validators)
      results.nfo = NFOValidator.validate(data.nfo);
      const nfoData = results.nfo.parsed;

      // Validate title
      results.title = TitleValidator.validate(data.title, nfoData);
      const titleData = results.title.parsed;

      // Validate tags
      results.tags = TagsValidator.validate(data.tags, nfoData, titleData);

      // Validate description (pass NFO data, torrent size, and TMDB data for cross-validation)
      results.description = DescriptionValidator.validate(data.description, nfoData, data.torrentSize, data.tmdb);

      // Validate files
      results.files = FilesValidator.validate(data.files, titleData);

      return results;
    },

    /**
     * Get current results
     * @returns {Object} Validation results
     */
    getResults() {
      return this.results;
    },

    /**
     * Get extracted data
     * @returns {Object} Extracted data
     */
    getData() {
      return this.data;
    }
  };

  // Initialize when script loads
  Validator.init();

  // Expose for debugging
  window.LaCaleValidator = Validator;

})();
