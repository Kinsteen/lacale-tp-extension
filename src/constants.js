/**
 * Constants for La Cale Torrent Validator
 * Tags are EXACT matches from La Cale's tag system
 */

// Exact tags from La Cale - used for precise matching
const LA_CALE_TAGS = {
  // Genres (not validated, just recognized)
  genre: [
    'Action', 'Animation', 'Aventure', 'Biopic', 'Comédie', 'Courts-métrages',
    'Documentaire', 'Drame', 'Émission TV', 'Fantastique', 'Guerre', 'Historique',
    'Horreur', 'Policier / Thriller', 'Romance', 'Science-fiction', 'Sport', 'Western'
  ],

  // Qualité / Résolution
  resolution: [
    '1080p (Full HD)',
    '2160p (4K)',
    '4320p (8K)',
    '720p (HD)',
    'SD'
  ],

  // Codec vidéo
  videoCodec: [
    'AV1',
    'AVC/H264/x264',
    'HEVC/H265/x265',
    'MPEG',
    'VC-1',
    'VCC/H266/x266',
    'VP9'
  ],

  // Caractéristiques vidéo
  videoSpecs: [
    '10 bits',
    '3D',
    'Dolby Vision',
    'HDR',
    'HDR10+',
    'HLG',
    'SDR'
  ],

  // Source / Type
  source: [
    '4KLight',
    'BluRay',
    'DVDRip',
    'FULL Disc',
    'HDLight',
    'REMUX',
    'TV',
    'WEB-DL',
    'WEBRip'
  ],

  // Codec audio
  audioCodec: [
    'AAC',
    'AC3',
    'AC4',
    'Autres',
    'DTS',
    'DTS-HD HR',
    'DTS-HD MA',
    'DTS:X',
    'E-AC3',
    'E-AC3 Atmos',
    'FLAC',
    'HE-AAC',
    'MP3',
    'Opus',
    'PCM',
    'TrueHD',
    'TrueHD Atmos'
  ],

  // Langues audio (includes title language tags from rules)
  audioLang: [
    'Autre Langue',
    'Chinois',
    'English',
    'French',
    'Italian',
    'Japanese',
    'Korean',
    'MULTI',
    'Sans Dialogue',
    'Spanish',
    'VFF',
    'VFQ',
    // Additional title language tags from rules
    'VOSTFR',
    'SUBFRENCH',
    'VOF',
    'VOQ',
    'TRUEFRENCH',
    'VFI',
    'VF2',
    'FANSUB',
    'FASTSUB'
  ],

  // Sous-titres
  subtitles: [
    'Autres sous-titres',
    'ENG',
    'FR',
    'VFF Sous-Titres',
    'VFQ Sous-Titres'
  ],

  // Extension (container)
  container: [
    'Autres Extensions',
    'AVI',
    'ISO',
    'MKV',
    'MP4'
  ],

  // Special categories (not technical)
  category: [
    'Séries TV',
    'Films',
    'Documentaires',
    'Musique',
    'Pack Saison'
  ],

  // Status tags (not validated)
  status: [
    'En attente d\'inspection',
    'Approuvé',
    'Rejeté'
  ]
};

// Legacy VALID_TAGS for backward compatibility with validators
const VALID_TAGS = {
  resolution: LA_CALE_TAGS.resolution,
  videoCodec: LA_CALE_TAGS.videoCodec,
  videoSpecs: LA_CALE_TAGS.videoSpecs,
  audioCodec: LA_CALE_TAGS.audioCodec,
  audioLang: LA_CALE_TAGS.audioLang,
  subtitles: LA_CALE_TAGS.subtitles,
  source: LA_CALE_TAGS.source,
  container: LA_CALE_TAGS.container
};

// Normalized mappings for validation
const CODEC_NORMALIZATIONS = {
  // Video codecs
  'h264': 'x264', 'h.264': 'x264', 'avc': 'x264',
  'h265': 'x265', 'h.265': 'x265', 'hevc': 'x265',
  'h266': 'x266', 'h.266': 'x266', 'vcc': 'x266',
  'vc1': 'vc-1',
  'mpeg2': 'mpeg-2',

  // Audio codecs
  'ac-3': 'ac3', 'dd': 'ac3', 'dolby digital': 'ac3',
  'ac-4': 'ac4',
  'eac3': 'e-ac3', 'dd+': 'e-ac3', 'dolby digital plus': 'e-ac3',
  'dtsx': 'dts:x', 'dts-x': 'dts:x',
  'dts-hdma': 'dts-hd ma', 'dts hd ma': 'dts-hd ma',
  'dts-hd hr': 'dts-hd hr', 'dts hd hr': 'dts-hd hr',
  'lpcm': 'pcm',
  'dolby truehd': 'truehd',
  'he aac': 'he-aac'
};

const RESOLUTION_NORMALIZATIONS = {
  'full hd': '1080p', 'fhd': '1080p',
  '4k': '2160p', 'uhd': '2160p',
  'hd': '720p',
  '8k': '4320p',
  // Interlaced formats normalize to progressive equivalent
  '1080i': '1080p',
  '720i': '720p',
  '576i': 'sd',
  '480i': 'sd',
  // SD resolutions (480p, 576p) normalize to 'sd'
  '480p': 'sd',
  '576p': 'sd',
  'sd': 'sd'
};

// Characters forbidden in torrent names
const FORBIDDEN_TITLE_CHARS = [',', ';', '{', '}', '[', ']', ':'];

// Valid file extensions
const VALID_FILE_EXTENSIONS = ['.mkv', '.mp4', '.avi', '.iso', '.nfo', '.m2ts', '.vob', '.ifo', '.bup'];

// Forbidden file extensions (external subtitles)
const FORBIDDEN_FILE_EXTENSIONS = ['.srt', '.ass', '.ssa', '.sub', '.idx', '.sup'];

// Required description sections
const REQUIRED_DESCRIPTION_SECTIONS = [
  { key: 'qualite', label: 'Qualité', aliases: ['qualité', 'quality'] },
  { key: 'format', label: 'Format', aliases: ['container'] },
  { key: 'codecVideo', label: 'Codec Vidéo', aliases: ['codec video', 'video codec', 'video'] },
  { key: 'codecAudio', label: 'Codec Audio', aliases: ['codec audio', 'audio codec', 'audio'] },
  { key: 'langues', label: 'Langues', aliases: ['langue', 'languages', 'language', 'audio'] },
  { key: 'sousTitres', label: 'Sous-titres', aliases: ['sous titres', 'subtitles', 'subs'] },
  { key: 'taille', label: 'Taille', aliases: ['size', 'poids'] }
];

// Status constants
const STATUS = {
  OK: 'ok',
  WARNING: 'warning',
  ERROR: 'error'
};
