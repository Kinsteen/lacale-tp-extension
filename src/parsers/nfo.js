/**
 * NFO Parser for La Cale Torrent Validator
 * Extracts technical information from NFO content
 */

const NFOParser = {
  /**
   * Parse NFO content and extract technical information
   * @param {string} nfo Raw NFO content
   * @returns {Object} Parsed NFO data
   */
  parse(nfo) {
    if (!nfo) {
      return {
        raw: '',
        isXML: false,
        video: null,
        audio: [],
        subtitles: [],
        general: {},
        errors: ['NFO vide ou absent']
      };
    }

    const result = {
      raw: nfo,
      isXML: this.isXMLFormatted(nfo),
      video: null,
      audio: [],
      subtitles: [],
      general: {},
      errors: [],
      warnings: []
    };

    if (result.isXML) {
      result.errors.push('Le NFO semble être au format XML (doit être du texte brut)');
    }

    // Extract general information
    result.general = this.extractGeneral(nfo);

    // Extract video information
    result.video = this.extractVideo(nfo);

    // Extract audio tracks
    result.audio = this.extractAudio(nfo);

    // Extract subtitles
    result.subtitles = this.extractSubtitles(nfo);

    // Validate extracted data
    this.validateExtracted(result);

    return result;
  },

  /**
   * Check if NFO content is XML formatted
   * @param {string} nfo NFO content
   * @returns {boolean} True if XML formatted
   */
  isXMLFormatted(nfo) {
    const xmlIndicators = [
      /^<\?xml/i,
      /<mediainfo>/i,
      /<track\s+type=/i,
      /<\/track>/i,
      /<video>/i,
      /<audio>/i,
      /<format>/i
    ];

    return xmlIndicators.some(pattern => pattern.test(nfo));
  },

  /**
   * Extract general information from NFO
   * @param {string} nfo NFO content
   * @returns {Object} General info
   */
  extractGeneral(nfo) {
    const general = {};
    const lines = nfo.split('\n');

    // File size patterns (handles both "Size : 4 GB" and "File Size...: 2.11 Go")
    const sizeMatch = nfo.match(/(?:taille|size|file\s*size)[.:\s]*([0-9.,]+\s*(?:GB|GiB|Go|MB|MiB|Mo|TB|TiB|To))/i);
    if (sizeMatch) {
      general.size = sizeMatch[1].trim();
    }

    // Duration patterns
    const durationMatch = nfo.match(/(?:durée|duration|runtime)[.:\s]*([0-9]+\s*(?:h|min|mn|:)[0-9\s:hmin]*)/i);
    if (durationMatch) {
      general.duration = durationMatch[1].trim();
    }

    // Container/format
    const containerMatch = nfo.match(/(?:format|container)[.:\s]*(MKV|MP4|AVI|ISO|M2TS|MPEG-?4)/i);
    if (containerMatch) {
      general.container = containerMatch[1].toUpperCase().replace('-', '');
    }

    // Source
    const sourceMatch = nfo.match(/(?:source)[.:\s]*(BluRay|Blu-Ray|WEB-DL|WEBRip|DVDRip|REMUX|HDTV|FULL)/i);
    if (sourceMatch) {
      general.source = sourceMatch[1];
    }

    return general;
  },

  /**
   * Extract video information from NFO
   * @param {string} nfo NFO content
   * @returns {Object|null} Video info
   */
  extractVideo(nfo) {
    const video = {};

    // Codec patterns - including custom format "Video : H264 <-> ...", dot-separated "Format...: AVC", and "CODEC...: x264"
    // Note: MPEG-4 is a container format, not a video codec - don't match plain "MPEG" from "Format" lines
    const codecPatterns = [
      /(?:codec\s*vidéo|video\s*codec|video)[.:\s]*(x264|x265|H\.?264|H\.?265|AVC|HEVC|AV1|VC-?1|VP9|MPEG-?2)/i,
      /(?:format)[.:\s]*(AVC|HEVC|AV1|VC-?1|VP9|MPEG-?2)(?!\s*-?\s*4)/i, // Exclude MPEG-4 (container format)
      /^video\s*:\s*(x264|x265|H\.?264|H\.?265|AVC|HEVC|AV1)\b/im, // Custom format: "Video : H264 <-> ..."
      /CODEC\.{0,20}\s*:\s*(x264|x265|H\.?264|H\.?265|AVC|HEVC|AV1|VP9)/i, // Dot-separated CODEC field
      /(x264|x265|H\.?264|H\.?265|HEVC|AVC|AV1|VP9)/i
    ];

    for (const pattern of codecPatterns) {
      const match = nfo.match(pattern);
      if (match) {
        video.codec = match[1].toUpperCase().replace(/[. ]/g, '');
        break;
      }
    }

    // Resolution patterns - including custom format with <-> and dot-separated "Resolution...: 720x576" or "RESOLUTiON......: 1920 x 1080"
    const resPatterns = [
      /(?:résolution|resolution)\.{0,20}\s*:\s*(\d{3,4})\s*[x×]\s*(\d{3,4})/i, // Dot-separated resolution field
      /(?:résolution|resolution)[.:\s]*(\d{3,4})\s*[x×]\s*(\d{3,4})/i,
      /(\d{3,4})\s*[x×]\s*(\d{3,4})/, // General WxH format (e.g., "1920 x 800")
      /\b(2160p|4K|UHD|1080p|1080i|720p|576p|480p)\b/i
    ];

    for (const pattern of resPatterns) {
      const match = nfo.match(pattern);
      if (match) {
        if (match[2]) {
          // Width x Height format
          video.width = parseInt(match[1]);
          video.height = parseInt(match[2]);
          video.resolution = this.dimensionsToResolution(video.width, video.height);
        } else {
          // Direct resolution name
          video.resolution = match[1].toUpperCase();
        }
        break;
      }
    }

    // If no resolution found, try to extract from separate Width/Height fields (French: Largeur/Hauteur)
    if (!video.resolution) {
      const widthMatch = nfo.match(/(?:width|largeur)\s*[.:]\s*(\d{3,4})\s*(?:pixels?)?/i);
      const heightMatch = nfo.match(/(?:height|hauteur)\s*[.:]\s*(\d{3,4})\s*(?:pixels?)?/i);
      if (widthMatch && heightMatch) {
        video.width = parseInt(widthMatch[1]);
        video.height = parseInt(heightMatch[1]);
        video.resolution = this.dimensionsToResolution(video.width, video.height);
      }
    }

    // Bit depth
    const bitDepthMatch = nfo.match(/(?:bit\s*depth|profondeur)[.:\s]*(\d+)\s*bit/i);
    if (bitDepthMatch) {
      video.bitDepth = parseInt(bitDepthMatch[1]);
    } else if (nfo.match(/\b10\s*bit/i)) {
      video.bitDepth = 10;
    } else if (nfo.match(/\b8\s*bit/i)) {
      video.bitDepth = 8;
    }

    // HDR detection - exclude "no-hdr10" and similar negative patterns in encoding settings
    // Use negative lookbehind to avoid matching "no-hdr10", "no-hdr10-opt", etc.
    if (nfo.match(/(?<!no-)HDR10\+/i)) {
      video.hdr = 'HDR10+';
    } else if (nfo.match(/(?<!no-)HDR10(?!-opt)/i)) {
      video.hdr = 'HDR10';
    } else if (nfo.match(/(?<!no-)\bHDR\b/i)) {
      video.hdr = 'HDR';
    } else if (nfo.match(/Dolby\s*Vision|DoVi|\bDV\b/i)) {
      video.hdr = 'Dolby Vision';
    } else if (nfo.match(/\bHLG\b/i)) {
      video.hdr = 'HLG';
    }

    // Bitrate
    const bitrateMatch = nfo.match(/(?:bitrate|débit)[.:\s]*([0-9.,]+\s*(?:kb\/s|Mb\/s|kbps|Mbps))/i);
    if (bitrateMatch) {
      video.bitrate = bitrateMatch[1].trim();
    }

    // Frame rate
    const fpsMatch = nfo.match(/(?:frame\s*rate|fps|images\/s)[.:\s]*([0-9.,]+)/i);
    if (fpsMatch) {
      video.fps = parseFloat(fpsMatch[1].replace(',', '.'));
    }

    return Object.keys(video).length > 0 ? video : null;
  },

  /**
   * Convert dimensions to resolution name
   * Uses HEIGHT as primary indicator (that's what 1080p/720p means - vertical lines)
   * @param {number} width Video width in pixels
   * @param {number} height Video height in pixels
   * @returns {string} Resolution name
   */
  dimensionsToResolution(width, height) {
    // Use both width and height to determine resolution
    // Width is more reliable for widescreen content (e.g., 1920x1040, 1920x800)
    // Height alone fails for aspect ratios like 1.85:1 or 2.40:1
    // Use slightly lower thresholds to catch near-standard resolutions (e.g., 3834x2156)

    // 4K/2160p: 3840x2160 or similar (threshold: 3800x2100 to catch slight variations)
    if (width >= 3800 || height >= 2100) return '2160p';

    // 1080p: 1920xN where N varies by aspect ratio (1080, 1040, 800, etc.)
    if (width >= 1900 || height >= 1080) return '1080p';

    // 720p: 1280xN where N varies (720, 536, 544, etc.)
    if (width >= 1260 || height >= 720) return '720p';

    // SD resolutions
    if (height >= 576 || width >= 720) return '576p';
    if (height >= 480 || width >= 640) return '480p';

    return 'SD';
  },

  /**
   * Extract audio tracks from NFO
   * @param {string} nfo NFO content
   * @returns {Array} Array of audio track info
   */
  extractAudio(nfo) {
    const audioTracks = [];
    const lines = nfo.split('\n');

    // Audio section detection
    let inAudioSection = false;
    let currentTrack = null;

    // Codec patterns - order matters, more specific first
    const codecPatterns = [
      /E-?AC-?3\s*JOC/i,           // Dolby Digital Plus with Atmos (JOC format)
      /E-?AC-?3\s*[+\/]?\s*Atmos/i, // E-AC-3+Atmos or E-AC-3 Atmos (format profile)
      /TrueHD.*Atmos/i, // TrueHD Atmos
      /DTS-?HD\s*(?:MA|Master)/i,  // DTS-HD MA
      /DTS[\s-]?XLL/i,             // DTS XLL = DTS-HD MA (technical name)
      /DTS-?HD\s*(?:HR|High)/i,    // DTS-HD HR
      /DTS[:\s]*X/i,               // DTS:X
      /E-?AC-?3/i,                 // Dolby Digital Plus
      /AC-?3/i,                    // Dolby Digital
      /TrueHD/i,
      /DTS/i,
      /HE-?AAC/i,                  // HE-AAC (High Efficiency AAC)
      /AAC.*SBR/i,                 // AAC with SBR = HE-AAC
      /AAC/i,
      /FLAC/i,
      /L?PCM/i,
      /MPEG\s*Audio/i,             // MPEG Audio (MP3/MP2)
      /MP3/i,
      /MP2/i,
      /Opus/i,
      /Vorbis/i,
    ];

    // Language pattern - includes common languages in English and French
    const langPattern = /\b(French|Français|English|Anglais|German|Allemand|Spanish|Espagnol|Italian|Italien|Japanese|Japonais|Korean|Coréen|Chinese|Chinois|Russian|Russe|Portuguese|Portugais|Swedish|Suédois|Danish|Danois|Norwegian|Norvégien|Finnish|Finnois|Dutch|Néerlandais|Polish|Polonais|Turkish|Turc|Arabic|Arabe|Hindi|Thai|Thaï|Vietnamese|Vietnamien|Greek|Grec|Hebrew|Hébreu|Czech|Tchèque|Hungarian|Hongrois|Romanian|Roumain|Indonesian|Indonésien|Malay|Malais|VFF|VFQ|VFI|VF|VO|VOSTFR)\b/i;

    // Channel patterns
    const channelPattern = /\b([1-8]\.[01](?:\.[24])?|mono|stereo|stéréo|(\d+)\s*channels?)\b/i;

    // Section start patterns (handles "Audio #1", "AUDIO INFO #1", "AUDIO 1 :", etc.)
    // More flexible: match "audio" anywhere in line with optional INFO, #N suffix and optional colon
    // Also handle variations like "AUDIO INFO  #1" (multiple spaces)
    const audioSectionStart = /^\s*audio\s*(?:info)?\s*#?\s*\d*\s*:?\s*$/i;

    // Section end patterns (non-audio sections) - more flexible matching
    // Handle "VIDEO INFO #1" format with optional # and number
    const sectionEnd = /^\s*(general\s*(?:info)?\s*#?\s*\d*|g[ée]n[ée]ral|video\s*(?:info)?\s*#?\s*\d*|vid[ée]o|texte?\s*(?:info)?\s*#?\s*\d*|subtitles?\s*#?\s*\d*|sous[- ]?titres?\s*#?\s*\d*|chapter|chapitre|menu|d[ée]tails?\s*techniques?|information\s*g[ée]n[ée]rale|release\s*infos?|links?|note|greetz)\s*:?\s*$/i;

    for (const line of lines) {
      const trimmedLine = line.trim();

      // Detect audio section start (e.g., "Audio #1", "Audio", "Audio:")
      if (audioSectionStart.test(trimmedLine)) {
        // Save previous track if exists
        if (currentTrack && Object.keys(currentTrack).length > 0) {
          audioTracks.push(currentTrack);
        }
        currentTrack = {};
        inAudioSection = true;
        continue;
      }

      // Detect end of audio section (new non-audio section)
      if (sectionEnd.test(trimmedLine)) {
        if (inAudioSection && currentTrack && Object.keys(currentTrack).length > 0) {
          audioTracks.push(currentTrack);
        }
        currentTrack = null;
        inAudioSection = false;
        continue;
      }

      // Only parse content when inside an audio section
      if (!inAudioSection) continue;

      // Parse MediaInfo key-value format (e.g., "Format : E-AC-3" or "Format...: MPEG Audio")
      // Also handles multiple pairs per line: "LANGUAGE........: French (FR)          CHANNELS........: 5.1"
      // Use a global regex to find all key-value pairs
      const kvPattern = /([A-Z][A-Z\s\/]*?)\.{0,50}\s*:\s*([^:]+?)(?=\s{2,}[A-Z]|\s*$)/gi;
      let kvMatch;
      const pairs = [];

      while ((kvMatch = kvPattern.exec(trimmedLine)) !== null) {
        pairs.push({
          key: kvMatch[1].trim().replace(/\.+$/, '').toLowerCase(),
          value: kvMatch[2].trim()
        });
      }

      // Fallback to single match if global pattern fails
      if (pairs.length === 0) {
        const singleMatch = trimmedLine.match(/^([^:]+?)\s*:\s*(.+)$/);
        if (singleMatch) {
          pairs.push({
            key: singleMatch[1].trim().replace(/\.+$/, '').toLowerCase(),
            value: singleMatch[2].trim()
          });
        }
      }

      for (const { key, value } of pairs) {

        // Extract codec from Format, Format profile, or Codec line
        if (key === 'format' || key === 'format/info' || key === 'format profile' || key === 'commercial name' || key === 'codec'|| key === 'codec id') {
          for (const pattern of codecPatterns) {
            const match = value.match(pattern);
            if (match) {
              // Don't override if we already have a more specific codec
              if (!currentTrack.codec || this.isMoreSpecificCodec(match[0], currentTrack.codec)) {
                currentTrack.codec = this.normalizeAudioCodec(match[0]);
              }
              break;
            }
          }
        }

        // Extract language (handle both English and French field names)
        if (key === 'language' || key === 'langue' || key === 'langage') {
          const langMatch = value.match(langPattern);
          if (langMatch) {
            currentTrack.language = langMatch[1];
          }
        }

        // Extract title (may contain language info like "VFF", "VFF AD")
        if (key === 'title' || key === 'titre') {
          const langMatch = value.match(langPattern);
          if (langMatch && !currentTrack.language) {
            currentTrack.language = langMatch[1];
          }
        }

        // Extract channels (handle both English and French, with or without (s))
        if (key === 'channel(s)' || key === 'channels' || key === 'canal(aux)' || key === 'canaux' || key === 'channel') {
          const chanMatch = value.match(channelPattern);
          if (chanMatch) {
            currentTrack.channels = chanMatch[1];
          }
        }

        // Extract channel layout for better channel info (handle French "Agencement des canaux")
        if ((key === 'channel layout' || key === 'agencement des canaux') && !currentTrack.channels) {
          const layoutChannels = (value.match(/\b[A-Z]+\b/g) || []).length;
          if (layoutChannels > 0) {
            // Convert layout to X.1 format (e.g., "L R C LFE Ls Rs" = 5.1)
            const hasLFE = value.toLowerCase().includes('lfe');
            const mainChannels = hasLFE ? layoutChannels - 1 : layoutChannels;
            currentTrack.channels = `${mainChannels}.${hasLFE ? '1' : '0'}`;
          }
        }
      }
    }

    // Add last track if exists
    if (currentTrack && Object.keys(currentTrack).length > 0) {
      audioTracks.push(currentTrack);
    }

    // If no tracks found via sections, try to find inline audio info
    if (audioTracks.length === 0) {
      // First try custom format: "Audio : French (France) E-AC-3 5.1 <-> ..."
      // This format may have multiple tracks on continuation lines
      const customAudioSection = nfo.match(/audio\s*:\s*([\s\S]*?)(?=\n\s*(?:subtitle|video|size|tmdb|imdb|release|contact|\n\s*\n)|$)/i);

      if (customAudioSection) {
        // Split by line or by track pattern (language followed by codec)
        const trackPattern = /(French|Français|English|Anglais|German|Spanish|Italian|Japanese|Korean|Chinese)(?:\s*\([^)]*\))?\s+(E-?AC-?3\s*JOC|E-?AC-?3|AC-?3|TrueHD\s*Atmos|TrueHD|DTS-?HD\s*MA|DTS-?HD\s*HR|DTS[:\s]*X|DTS|AAC|FLAC|PCM|MP3|Opus)(?:\s+(\d\.\d(?:\.\d)?))?\s*<->/gi;
        let trackMatch;

        while ((trackMatch = trackPattern.exec(customAudioSection[1])) !== null) {
          const track = {
            language: trackMatch[1],
            codec: this.normalizeAudioCodec(trackMatch[2]),
            channels: trackMatch[3] || null
          };
          audioTracks.push(track);
        }
      }

      // Fallback: try simpler inline pattern
      if (audioTracks.length === 0) {
        const inlinePattern = /(?:audio|codec\s*audio)[:\s]*([^\n]+)/gi;
        let inlineMatch;
        while ((inlineMatch = inlinePattern.exec(nfo)) !== null) {
          const track = {};
          const content = inlineMatch[1];

          for (const pattern of codecPatterns) {
            const codecMatch = content.match(pattern);
            if (codecMatch) {
              track.codec = this.normalizeAudioCodec(codecMatch[0]);
              break;
            }
          }

          const langMatch = content.match(langPattern);
          if (langMatch) track.language = langMatch[1];

          const chanMatch = content.match(channelPattern);
          if (chanMatch) track.channels = chanMatch[1];

          if (Object.keys(track).length > 0) {
            audioTracks.push(track);
          }
        }
      }
    }

    return audioTracks;
  },

  /**
   * Check if codec1 is more specific than codec2
   * @param {string} codec1 First codec
   * @param {string} codec2 Second codec
   * @returns {boolean} True if codec1 is more specific
   */
  isMoreSpecificCodec(codec1, codec2) {
    const c1 = codec1.toUpperCase();
    const c2 = codec2.toUpperCase();

    // Atmos variants are more specific
    if (c1.includes('ATMOS') && !c2.includes('ATMOS')) return true;
    if (c1.includes('JOC') && !c2.includes('JOC')) return true;

    // DTS-HD MA/HR more specific than DTS
    if (c1.includes('DTS-HD') && c2 === 'DTS') return true;
    if (c1.includes('DTS:X') && !c2.includes('DTS:X')) return true;

    // HE-AAC more specific than plain AAC
    if ((c1.includes('HE-AAC') || c1.includes('HEAAC') || c1.includes('SBR')) && c2 === 'AAC') return true;

    return false;
  },

  /**
   * Normalize audio codec name
   * @param {string} codec Raw codec string
   * @returns {string} Normalized codec
   */
  normalizeAudioCodec(codec) {
    const c = codec.toUpperCase().replace(/\s+/g, ' ').trim();

    // Normalize variations - order matters, more specific first
    if (c.match(/E-?AC-?3.*(ATMOS|JOC)/i)) return 'E-AC3 Atmos';
    if (c.match(/TRUEHD.*ATMOS/i)) return 'TrueHD Atmos';
    if (c.match(/TRUEHD/i)) return 'TrueHD';
    if (c.match(/E-?AC-?3/i)) return 'E-AC3';  // Includes JOC variants - just normalize to E-AC3
    if (c.match(/DD\+|DOLBY DIGITAL PLUS/i)) return 'E-AC3';
    if (c.match(/^AC-?3$|^DD$|DOLBY DIGITAL(?! PLUS)/i)) return 'AC3';
    if (c.match(/DTS-?HD\s*MA|DTS-?HD\s*MASTER|DTS[\s-]?XLL/i)) return 'DTS-HD MA';
    if (c.match(/DTS-?HD\s*HR|DTS-?HD\s*HIGH/i)) return 'DTS-HD HR';
    if (c.match(/DTS[:\s]*X/i)) return 'DTS:X';
    if (c.match(/^DTS$/i)) return 'DTS';
    if (c.match(/L?PCM/i)) return 'PCM';
    if (c.match(/HE-?AAC|AAC.*SBR|AAC.*LC.*SBR/i)) return 'HE-AAC';  // HE-AAC = AAC with SBR
    if (c.match(/AAC/i)) return 'AAC';
    if (c.match(/^FLAC$/i)) return 'FLAC';
    if (c.match(/MPEG\s*AUDIO/i)) return 'MP3';
    if (c.match(/^MP3$/i)) return 'MP3';
    if (c.match(/^MP2$/i)) return 'MP2';
    if (c.match(/^OPUS$/i)) return 'Opus';
    if (c.match(/^VORBIS$/i)) return 'Vorbis';

    return c;
  },

  /**
   * Extract subtitles from NFO
   * @param {string} nfo NFO content
   * @returns {Array} Array of subtitle info
   */
  extractSubtitles(nfo) {
    const subtitles = [];
    const lines = nfo.split('\n');

    // Subtitle section detection
    let inSubSection = false;
    let currentSub = null;

    const langPattern = /\b(French|Français|English|Anglais|German|Allemand|Spanish|Espagnol|Italian|Italien|Japanese|Japonais|Korean|Coréen|Chinese|Chinois|Russian|Russe|Portuguese|Portugais|Swedish|Suédois|Danish|Danois|Norwegian|Norvégien|Finnish|Finnois|Dutch|Néerlandais|Polish|Polonais|Turkish|Turc|Arabic|Arabe|Hindi|Thai|Thaï|Vietnamese|Vietnamien|Greek|Grec|Hebrew|Hébreu|Czech|Tchèque|Hungarian|Hongrois|Romanian|Roumain|Indonesian|Indonésien|Malay|Malais)\b/i;
    const forcedPattern = /\bforc[eé][ds]?\b/i;
    const sdhPattern = /\b(SDH|CC|malentendants)\b/i;

    // Section start pattern (handles "Text #N", "Texte #N", "SUBTITLE INFO #N", "۲ SUBTiTLES #1", etc.)
    const subSectionStart = /\b(subtitles?|sous-titres?|texte?)\s*(?:info\s*)?#?\s*\d*\s*$/i;

    // Section end pattern - more flexible matching
    const sectionEnd = /\b(general\s*(?:info)?|g[ée]n[ée]ral|video\s*(?:info)?|vid[ée]o|audio\s*(?:info\s*)?#?\s*\d*|chapter|chapitre|menu|release\s*infos?|links?|note|greetz)\s*$/i;

    for (const line of lines) {
      const trimmedLine = line.trim();

      // Detect subtitle section start
      if (subSectionStart.test(trimmedLine)) {
        if (currentSub && Object.keys(currentSub).length > 0) {
          subtitles.push(currentSub);
        }
        currentSub = {};
        inSubSection = true;
        continue;
      }

      // Detect end of subtitle section
      if (sectionEnd.test(trimmedLine)) {
        if (inSubSection && currentSub && Object.keys(currentSub).length > 0) {
          subtitles.push(currentSub);
        }
        currentSub = null;
        inSubSection = false;
        continue;
      }

      // Only parse content when inside a subtitle section
      if (!inSubSection) continue;

      // Parse MediaInfo key-value format (e.g., "Language : French" or "Language...: French")
      // Also handles multiple pairs per line: "LANGUAGE........: French (FR)          TYPE............: FORCED"
      const kvPattern = /([A-Z][A-Z\s\/]*?)\.{0,20}\s*:\s*([^:]+?)(?=\s{2,}[A-Z]|\s*$)/gi;
      let kvMatch;
      const pairs = [];

      while ((kvMatch = kvPattern.exec(trimmedLine)) !== null) {
        pairs.push({
          key: kvMatch[1].trim().replace(/\.+$/, '').toLowerCase(),
          value: kvMatch[2].trim()
        });
      }

      // Fallback to single match if global pattern fails
      if (pairs.length === 0) {
        const singleMatch = trimmedLine.match(/^([^:]+?)\s*:\s*(.+)$/);
        if (singleMatch) {
          pairs.push({
            key: singleMatch[1].trim().replace(/\.+$/, '').toLowerCase(),
            value: singleMatch[2].trim()
          });
        }
      }

      for (const { key, value } of pairs) {
        // Extract language (handle both English and French field names)
        if (key === 'language' || key === 'langue' || key === 'langage') {
          const langMatch = value.match(langPattern);
          if (langMatch) {
            currentSub.language = langMatch[1];
          }
        }

        // Extract forced/SDH status from "Forced", "Mode forcé", or "TYPE" field
        if (key === 'forced' || key === 'mode forcé') {
          currentSub.forced = value.toLowerCase() === 'yes' || value.toLowerCase() === 'oui';
        }

        // Handle "TYPE" field (FORCED, FULL, SDH)
        if (key === 'type') {
          const typeUpper = value.toUpperCase();
          if (typeUpper.includes('FORCED')) {
            currentSub.forced = true;
          }
          if (typeUpper.includes('SDH') || typeUpper.includes('CC')) {
            currentSub.sdh = true;
          }
        }

        // Extract title (may contain "Forced", "SDH", "CC", language info)
        if (key === 'title' || key === 'titre') {
          const langMatch = value.match(langPattern);
          if (langMatch && !currentSub.language) {
            currentSub.language = langMatch[1];
          }
          if (forcedPattern.test(value)) {
            currentSub.forced = true;
          }
          if (sdhPattern.test(value)) {
            currentSub.sdh = true;
          }
        }
      }
    }

    // Add last subtitle if exists
    if (currentSub && Object.keys(currentSub).length > 0) {
      subtitles.push(currentSub);
    }

    // Try inline detection if no subtitles found
    if (subtitles.length === 0) {
      // First try custom format: "Subtitle : French (France) Forced <-> SRT <-> ..."
      const customSubSection = nfo.match(/subtitle\s*:\s*([\s\S]*?)(?=\n\s*(?:audio|video|size|tmdb|imdb|release|contact|\n\s*\n)|$)/i);

      if (customSubSection) {
        // Match individual subtitle entries: "French (France) Forced <-> SRT <-> 11 Lines <->"
        const subPattern = /(French|Français|English|Anglais|German|Spanish|Italian|Japanese|Korean|Chinese)(?:\s*\([^)]*\))?(?:\s+(Forced|Full|SDH|CC))?\s*<->/gi;
        let subMatch;

        while ((subMatch = subPattern.exec(customSubSection[1])) !== null) {
          const sub = {
            language: subMatch[1],
            forced: subMatch[2] && /forced/i.test(subMatch[2]),
            sdh: subMatch[2] && /sdh|cc/i.test(subMatch[2])
          };
          subtitles.push(sub);
        }
      }

      // Fallback: try simpler inline pattern
      if (subtitles.length === 0) {
        const inlinePattern = /(?:sous-titres?|subtitles?)[:\s]*([^\n]+)/gi;
        let inlineMatch;
        while ((inlineMatch = inlinePattern.exec(nfo)) !== null) {
          const content = inlineMatch[1];
          const langs = content.match(new RegExp(langPattern.source, 'gi'));
          if (langs) {
            for (const lang of langs) {
              subtitles.push({
                language: lang,
                forced: forcedPattern.test(content),
                sdh: sdhPattern.test(content)
              });
            }
          }
        }
      }
    }

    return subtitles;
  },

  /**
   * Validate extracted NFO data
   * @param {Object} result Parse result to validate
   */
  validateExtracted(result) {
    // Check for required video info
    if (!result.video) {
      result.warnings.push('Aucune information vidéo détectée');
    }

    // Note: Video and audio validation is done in NFOValidator, not here
  },

  /**
   * Get a summary of NFO content
   * @param {Object} parsed Parsed NFO result
   * @returns {Object} Summary
   */
  getSummary(parsed) {
    const summary = {
      hasVideo: !!parsed.video,
      hasAudio: parsed.audio.length > 0,
      hasSubtitles: parsed.subtitles.length > 0,
      videoCodec: parsed.video?.codec || 'N/A',
      videoDepth: parsed.video?.bitDepth,
      resolution: parsed.video?.resolution || 'N/A',
      // De-duplicate audio codecs and languages
      audioCodecs: [...new Set(parsed.audio.map(a => a.codec).filter(Boolean))],
      audioLanguages: [...new Set(parsed.audio.map(a => a.language).filter(Boolean))],
      subtitleLanguages: [...new Set(parsed.subtitles.map(s => s.language).filter(Boolean))],
      hdr: parsed.video?.hdr || null
    };

    return summary;
  }
};
