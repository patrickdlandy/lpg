# Local Playlist Generator

## Overview

Local Playlist Generator (LPG) is a node script that recursively scans the current directory for music files and assembles text file playlists using ID3 and vorbis tag metadata.

## Features

The script does the following:

- Clears any existing folder named "Playlists"
- Makes a "Playlists" folder
- Does a recursive search through the directory for audio files
  - File types handled:
    - .mp3, .flac, .m4a
- Creates .m3u8 playlists containing relative paths to audio files
  - Creates a main playlist with all files in the root of the playlists folder
  - Each tag has a subfolder, and each playlist in that subfolder is named after a tag value
    - Example: a "Genre" subfolder contains a "Rock" playlist with paths to all files with a "Genre" tag set to "Rock"
  - Default metadata list
    - albumartist
    - genre
    - date
  - Custom tags
    - If custom tags are specified using the --custom flag, also create subfolders and playlist for those custom tags
    - Check the files for vorbis tag metadata to see if custom values are set there
  - Tag combinations
    - If tag combination pairs are specified using the --combo flag, create a subfolder with the names hyphenated and a playlist for each value combination
      -  For example, `--combo="GRADE","SUBTYPE"` results in a "GRADE-SUBTYPE" playlist folder containing a playlist for each value combination, like "A-Thrash Metal.m3u8" matching all files with a GRADE of A and a SUBTYPE of Thrash Metal
- Sorts each playlist file after generation
- Removes duplicate lines in each playlist file after generation
  
## Usage

```
node lpg.js --custom="GRADE","TYPE","SUBTYPE" --combo="GRADE","SUBTYPE" --combo="GRADE","albumartist"
```

This will create a "Playlists" directory in the current directory containing subfolders of playlists for each found value of the following metadata keys:

- genre
- albumartist
- date
- TYPE
- SUBTYPE

It will also create a playlist for each unique combination of values found in "GRADE" and "SUBTYPE" tags, as well as "GRADE" and "albumartist".


