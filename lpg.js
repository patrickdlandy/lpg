const fs = require('fs');
const path = require('path');
const mm = require('music-metadata');

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const customTags = [];
  const combos = [];
  
  args.forEach(arg => {
    if (arg.startsWith('--custom=')) {
      const tagsStr = arg.replace('--custom=', '').replace(/"/g, '');
      customTags.push(...tagsStr.split(',').map(tag => tag.trim().toLowerCase()));
    } else if (arg.startsWith('--combo=')) {
      const comboStr = arg.replace('--combo=', '').replace(/"/g, '');
      const comboTags = comboStr.split(',').map(tag => tag.trim().toLowerCase());
      combos.push(comboTags);
    }
  });
  
  return { customTags, combos };
}

// Get all audio files recursively
async function getAudioFiles(dir) {
  const audioExtensions = ['.mp3', '.flac', '.m4a', '.ogg', '.wma'];
  let files = [];
  
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;  // Skip hidden files like .DS_Store
    
    const fullPath = path.join(dir, entry.name);
    
    if (entry.isDirectory() && entry.name !== 'Playlists') {
      files = files.concat(await getAudioFiles(fullPath));
    } else if (entry.isFile() && audioExtensions.includes(path.extname(entry.name).toLowerCase())) {
      files.push(fullPath);
    }
  }
  
  return files;
}

// Extract metadata from audio file
async function getMetadata(filePath, customTags) {
  try {
    const metadata = await parseFile(filePath);
    const tags = metadata.common || {};
    
    const result = {
      albumartist: tags.albumartist || 'Unknown',
      genre: tags.genre ? (Array.isArray(tags.genre) ? tags.genre[0] : tags.genre) : 'Unknown',
      date: tags.date || tags.year || 'Unknown'
    };
    
    // Check for custom vorbis tags in common tags, native vorbis tags, ID3 tags, and iTunes tags
    customTags.forEach(tag => {
      let value = tags[tag];
      
      // If not found in common, check native vorbis tags
      if (!value && metadata.native && metadata.native.vorbis) {
        const vorbisArray = metadata.native.vorbis.find(item => item.id && item.id.toLowerCase() === tag.toLowerCase());
        if (vorbisArray) {
          value = vorbisArray.value ? (Array.isArray(vorbisArray.value) ? vorbisArray.value[0] : vorbisArray.value) : undefined;
        }
      }
      
      // If not found, check ID3v2.3 and ID3v2.4 tags
      if (!value && metadata.native) {
        const id3v23 = metadata.native['ID3v2.3'] || [];
        const id3v24 = metadata.native['ID3v2.4'] || [];
        const allId3Tags = [...id3v23, ...id3v24];
        
        for (const id3Tag of allId3Tags) {
          if (id3Tag.id) {
            const tagId = id3Tag.id.toLowerCase();
            // Split on TXXX: and compare the remaining characters
            const parts = tagId.split('txxx:');
            const tagName = parts.length > 1 ? parts[1] : tagId;
            
            if (tagName === tag.toLowerCase()) {
              value = id3Tag.value ? (Array.isArray(id3Tag.value) ? id3Tag.value[0] : id3Tag.value) : undefined;
              if (value) break;
            }
          }
        }
      }
      
      // If not found, check iTunes tags
      if (!value && metadata.native && metadata.native.iTunes) {
        const iTunesTags = metadata.native.iTunes;
        
        for (const iTunesTag of iTunesTags) {
          if (iTunesTag.id) {
            const tagId = iTunesTag.id.toLowerCase();
            // Split on ----:com.apple.iTunes: and compare the remaining characters
            const parts = tagId.split('----:com.apple.itunes:');
            const tagName = parts.length > 1 ? parts[1] : tagId;
            
            if (tagName === tag.toLowerCase()) {
              value = iTunesTag.value ? (Array.isArray(iTunesTag.value) ? iTunesTag.value[0] : iTunesTag.value) : undefined;
              if (value) break;
            }
          }
        }
      }
      
      // Handle array values
      if (Array.isArray(value)) {
        value = value[0];
      }
      
      result[tag] = value || 'Unknown';
    });
    
    return result;
  } catch (error) {
    console.error(`Error reading metadata from ${filePath}:`, error.message);
    const result = { albumartist: 'Unknown', genre: 'Unknown', date: 'Unknown' };
    customTags.forEach(tag => {
      result[tag] = 'Unknown';
    });
    return result;
  }
}

// Create playlist directory structure and files
async function createPlaylists(audioFiles, customTags, combos) {
  const playlistDir = path.join(process.cwd(), 'Playlists');
  const defaultTags = ['albumartist', 'genre', 'date'];
  const allTags = [...defaultTags, ...customTags];
  
  // Initialize playlists object
  const playlists = {};
  allTags.forEach(tag => {
    playlists[tag] = {};
  });
  
  // Initialize combos object
  const comboPlaylists = {};
  combos.forEach(combo => {
    const comboName = combo.join('-');
    comboPlaylists[comboName] = {};
  });
  
  let allPaths = [];
  
  // Process each audio file
  for (const filePath of audioFiles) {
    const metadata = await getMetadata(filePath, customTags);
    const relPath = path.relative(playlistDir, filePath).replace(/\\/g, '/');
    
    allPaths.push(relPath);
    
    for (const tag of allTags) {
      const tagValue = metadata[tag] || 'Unknown';
      
      if (!playlists[tag][tagValue]) {
        playlists[tag][tagValue] = [];
      }
      
      playlists[tag][tagValue].push(relPath);
    }
    
    // Handle combos
    combos.forEach(combo => {
      const comboName = combo.join('-');
      const comboValues = combo.map(tag => metadata[tag] || 'Unknown');
      const comboKey = comboValues.join('-');
      
      if (!comboPlaylists[comboName][comboKey]) {
        comboPlaylists[comboName][comboKey] = [];
      }
      
      comboPlaylists[comboName][comboKey].push(relPath);
    });
  }
  
  // Write main playlist in root of Playlists folder
  const mainPlaylistPath = path.join(playlistDir, 'all.m3u8');
  const uniqueAllPaths = [...new Set(allPaths)].sort();
  fs.writeFileSync(mainPlaylistPath, uniqueAllPaths.join('\n'));
  
  // Write playlist files by tag
  for (const tag of allTags) {
    const tagDir = path.join(playlistDir, tag);
    
    if (!fs.existsSync(tagDir)) {
      fs.mkdirSync(tagDir, { recursive: true });
    }
    
    for (const [tagValue, paths] of Object.entries(playlists[tag])) {
      // Remove duplicates and sort
      const uniquePaths = [...new Set(paths)].sort();
      
      // Add ../ prefix for paths in subfolders
      const subfolderPaths = uniquePaths.map(p => '../' + p);
      
      const playlistPath = path.join(tagDir, `${tagValue}.m3u8`);
      fs.writeFileSync(playlistPath, subfolderPaths.join('\n'));
    }
  }
  
  // Write combo playlists
  for (const [comboName, comboData] of Object.entries(comboPlaylists)) {
    const comboDir = path.join(playlistDir, comboName);
    
    if (!fs.existsSync(comboDir)) {
      fs.mkdirSync(comboDir, { recursive: true });
    }
    
    for (const [comboKey, paths] of Object.entries(comboData)) {
      // Remove duplicates and sort
      const uniquePaths = [...new Set(paths)].sort();
      
      // Add ../ prefix for paths in subfolders
      const subfolderPaths = uniquePaths.map(p => '../' + p);
      
      const playlistPath = path.join(comboDir, `${comboKey}.m3u8`);
      fs.writeFileSync(playlistPath, subfolderPaths.join('\n'));
    }
  }
}

// Main execution
async function main() {
  try {
    // Remove existing Playlists folder
    const playlistDir = path.join(process.cwd(), 'Playlists');
    if (fs.existsSync(playlistDir)) {
      fs.rmSync(playlistDir, { recursive: true });
    }
    
    // Create Playlists folder
    fs.mkdirSync(playlistDir, { recursive: true });
    
    // Get custom tags and combos from arguments
    const { customTags, combos } = parseArgs();
    
    // Find all audio files
    console.log('Scanning for audio files...');
    const audioFiles = await getAudioFiles(process.cwd());
    console.log(`Found ${audioFiles.length} audio files`);
    
    // Create playlists
    console.log('Generating playlists...');
    await createPlaylists(audioFiles, customTags, combos);
    
    console.log('Done! Playlists generated in the Playlists folder.');
  } catch (error) {
    console.error('Error:', error);
  }
}

// Polyfill for parseFile
async function parseFile(filePath) {
  return mm.parseFile(filePath);
}

main();