You are helping me build a Chrome extension for validating torrent uploads on a private tracker (La Cale - https://la-cale.space).

## Context
I'm part of the validation team. When users upload torrents, I need to manually check several things on the torrent detail page. This extension should automate those checks and display a validation report.

## Target URL pattern
The extension should only activate on: https://la-cale.space/torrents/*

## Checks to implement

1. **NFO Validation**
   - Check that the NFO contains required technical information (video codec, audio codec, resolution, source, etc.)
   - Detect if the NFO is incorrectly formatted as XML (it should be plain text)

2. **Torrent Name Validation**
   - Parse the torrent name and extract: video codec, audio codec, resolution, source, release group
   - Compare these values against what's declared in the NFO
   - Validate the name format against tracker naming rules (I will provide these rules)

3. **Tags Validation**
   - Check if the selected tags match the content described in the NFO (resolution, codec, source type, etc.)

4. **Description Validation**
   - Check if the description field is properly filled (not empty, meets minimum requirements)

5. **File List Validation**
   - Parse the list of files in the torrent
   - Flag if any .srt or .ass subtitle files are included (these should not be present)

## UI Requirements

The extension should inject a floating panel on the left side of the page containing:

1. **Checklist section** with status indicators:
   - 🟢 Green = OK
   - 🟡 Yellow = Warning (minor issue)
   - 🔴 Red = Error (must be fixed)

   Categories: Title, Tags, NFO, Description, Files

2. **Details section** showing what was detected vs what was expected for any warnings/errors

3. **Message generator** (textarea) containing a pre-written message I can copy to inform the user of required corrections. This message should be dynamically generated based on detected issues.

## Technical requirements

- Use Manifest V3
- Clean, modular code (separate parsing logic from UI logic)
- Easy to extend with new rules later
- No external dependencies if possible

## Development approach

1. First, I will provide you with the HTML structure of a torrent detail page so you can identify the correct selectors
2. Then, I will provide the naming rules for validation
3. Build the extension incrementally: parsing first, then validation logic, then UI

Ask me for any information you need before starting.
