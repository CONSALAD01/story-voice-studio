import JSZip from 'jszip';
import { Mp3Encoder } from '@breezystack/lamejs';

export function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64ToWavBlob(base64, mimeType = 'audio/wav') {
  const bytes = base64ToUint8Array(base64);
  const isRiff =
    bytes.length >= 4 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;

  if (!isRiff && mimeType.includes('l16')) {
    return createWavBlobFromPcm(bytes, 24000, 1, 16);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

export function parseWav(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  if (arrayBuffer.byteLength < 44) {
    throw new Error('Invalid WAV buffer (too short)');
  }

  let numChannels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataSize = arrayBuffer.byteLength - 44;

  let offset = 12;
  while (offset + 8 <= arrayBuffer.byteLength) {
    const chunkId = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3)
    );
    const chunkSize = view.getUint32(offset + 4, true);

    if (chunkId === 'fmt ') {
      numChannels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitsPerSample = view.getUint16(offset + 22, true);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, arrayBuffer.byteLength - dataOffset);
      break;
    }

    offset += 8 + chunkSize + (chunkSize % 2);
  }

  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const durationSec = byteRate > 0 ? dataSize / byteRate : 0;
  const pcmBytes = new Uint8Array(arrayBuffer, dataOffset, dataSize);

  return {
    numChannels,
    sampleRate,
    bitsPerSample,
    byteRate,
    durationSec,
    pcmBytes,
  };
}

export async function getWavDurationSec(blob) {
  try {
    const buf = await blob.arrayBuffer();
    const parsed = parseWav(buf);
    return parsed.durationSec;
  } catch {
    return 0;
  }
}

export function createWavBlobFromPcm(pcmBytes, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes.byteLength, true);

  return new Blob([header, pcmBytes], { type: 'audio/wav' });
}

/**
 * Converts a 16-bit PCM WAV Blob into a crisp 128 kbps MP3 Blob right in the browser.
 */
export async function wavBlobToMp3Blob(wavBlob, kbps = 128) {
  if (wavBlob.type === 'audio/mpeg' || wavBlob.type === 'audio/mp3') {
    return wavBlob;
  }

  const arrayBuffer = await wavBlob.arrayBuffer();
  const { numChannels, sampleRate, pcmBytes } = parseWav(arrayBuffer);

  // Align byte length to 2 bytes per 16-bit sample
  const alignedLen = pcmBytes.byteLength - (pcmBytes.byteLength % 2);
  const alignedCopy = new Uint8Array(alignedLen);
  alignedCopy.set(pcmBytes.subarray(0, alignedLen));
  const samples = new Int16Array(alignedCopy.buffer);

  const encoder = new Mp3Encoder(numChannels, sampleRate, kbps);
  const mp3Chunks = [];
  const blockSize = 1152;

  if (numChannels === 1) {
    for (let i = 0; i < samples.length; i += blockSize) {
      const chunk = samples.subarray(i, i + blockSize);
      const mp3buf = encoder.encodeBuffer(chunk);
      if (mp3buf.length > 0) mp3Chunks.push(new Uint8Array(mp3buf));
    }
  } else {
    const left = new Int16Array(Math.floor(samples.length / 2));
    const right = new Int16Array(Math.floor(samples.length / 2));
    for (let i = 0; i < left.length; i++) {
      left[i] = samples[i * 2];
      right[i] = samples[i * 2 + 1];
    }
    for (let i = 0; i < left.length; i += blockSize) {
      const mp3buf = encoder.encodeBuffer(
        left.subarray(i, i + blockSize),
        right.subarray(i, i + blockSize)
      );
      if (mp3buf.length > 0) mp3Chunks.push(new Uint8Array(mp3buf));
    }
  }

  const endBuf = encoder.flush();
  if (endBuf.length > 0) mp3Chunks.push(new Uint8Array(endBuf));

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

/**
 * Losslessly merges an array of { blob, pauseAfterMs } WAV segments
 * into a single 16-bit PCM WAV Blob.
 */
export async function mergeWavSegments(segments) {
  if (!segments.length) {
    throw new Error('No generated audio lines to combine.');
  }

  const parsedList = [];
  for (const seg of segments) {
    const buf = await seg.blob.arrayBuffer();
    const parsed = parseWav(buf);
    parsedList.push({ ...parsed, pauseAfterMs: seg.pauseAfterMs || 0 });
  }

  const { sampleRate, numChannels, bitsPerSample } = parsedList[0];
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;

  let totalBytes = 0;
  const chunks = [];

  for (let i = 0; i < parsedList.length; i++) {
    const item = parsedList[i];
    chunks.push(item.pcmBytes);
    totalBytes += item.pcmBytes.byteLength;

    if (i < parsedList.length - 1 && item.pauseAfterMs > 0) {
      const silenceSamples = Math.round((item.pauseAfterMs / 1000) * sampleRate);
      const silenceBytes = new Uint8Array(silenceSamples * blockAlign);
      chunks.push(silenceBytes);
      totalBytes += silenceBytes.byteLength;
    }
  }

  const combined = new Uint8Array(totalBytes);
  let cursor = 0;
  for (const chunk of chunks) {
    combined.set(chunk, cursor);
    cursor += chunk.byteLength;
  }

  return createWavBlobFromPcm(combined, sampleRate, numChannels, bitsPerSample);
}

export function stripVocalTags(text) {
  return String(text || '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatSrtTime(totalSeconds) {
  const msTotal = Math.max(0, Math.round(totalSeconds * 1000));
  const hours = Math.floor(msTotal / 3600000);
  const mins = Math.floor((msTotal % 3600000) / 60000);
  const secs = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${pad(hours)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

function splitTextIntoSubtitleChunks(text, maxChars = 90) {
  const clean = String(text || '').trim();
  if (!clean) return ['...'];
  if (clean.length <= maxChars) return [clean];

  const paragraphs = clean
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks = [];
  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      chunks.push(para);
      continue;
    }

    // Split on Khmer sentence end (។), English sentence punctuation, or closing quotes
    const parts = para
      .split(/(?<=[។!?»…]|[.]\s)\s*/u)
      .map((s) => s.trim())
      .filter(Boolean);

    let current = '';
    for (const part of parts) {
      if (part.length > maxChars) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        // Further break very long sentences on commas or spaces
        const words = part.split(/(?<=[,،;៖\s])/u);
        let sub = '';
        for (const w of words) {
          if (sub && (sub + w).length > maxChars) {
            chunks.push(sub.trim());
            sub = w;
          } else {
            sub += w;
          }
        }
        if (sub.trim()) chunks.push(sub.trim());
        continue;
      }

      const combined = current ? `${current} ${part}` : part;
      if (current && combined.length > maxChars) {
        chunks.push(current);
        current = part;
      } else {
        current = combined;
      }
    }
    if (current) chunks.push(current);
  }

  return chunks.length > 0 ? chunks : [clean];
}

export function generateSrtContent(entries, { stripTags = true, includeSpeaker = false } = {}) {
  let cursorSec = 0;
  const blocks = [];
  let cueIndex = 1;

  entries.forEach((entry) => {
    const startSec = cursorSec;
    const dur = Math.max(0.4, entry.durationSec || 2.0);
    const endSec = startSec + dur;

    const cleanText = stripTags ? stripVocalTags(entry.text) : String(entry.text || '').trim();
    const chunks = splitTextIntoSubtitleChunks(cleanText, 92);

    if (chunks.length <= 1) {
      const caption = includeSpeaker && entry.speaker ? `${entry.speaker}: ${chunks[0]}` : chunks[0];
      blocks.push(`${cueIndex++}\n${formatSrtTime(startSec)} --> ${formatSrtTime(endSec)}\n${caption || '...'}`);
    } else {
      const totalWeight = chunks.reduce((sum, ch) => sum + Math.max(6, ch.length), 0);
      let chunkStart = startSec;
      chunks.forEach((ch, idx) => {
        const isLast = idx === chunks.length - 1;
        const share = Math.max(6, ch.length) / totalWeight;
        const chunkEnd = isLast ? endSec : Math.min(endSec, chunkStart + dur * share);
        const caption = includeSpeaker && entry.speaker && idx === 0 ? `${entry.speaker}: ${ch}` : ch;
        blocks.push(`${cueIndex++}\n${formatSrtTime(chunkStart)} --> ${formatSrtTime(chunkEnd)}\n${caption}`);
        chunkStart = chunkEnd;
      });
    }

    cursorSec = endSec + (entry.pauseAfterMs || 0) / 1000;
  });

  return blocks.join('\n\n') + '\n';
}

export function sanitizeFilename(name) {
  return String(name || 'audio')
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 44) || 'clip';
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Saves a Blob with folder-choice support:
 * - On desktop Chrome/Edge (`mode === 'picker'`): opens native Save As folder picker (`showSaveFilePicker`)
 * - On mobile Android/iOS (`mode === 'picker'`): opens native Share / Save-to-Files / CapCut sheet (`navigator.share`)
 * - Fallback or `mode === 'instant'`: standard browser download to Downloads folder
 */
export async function saveOrShareBlob(blob, filename, { mode = 'picker' } = {}) {
  const safeName = String(filename || 'story_audio.mp3');

  if (mode === 'picker') {
    // 1. Desktop File System Access API ("Save As" folder picker)
    if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
      try {
        const ext = safeName.includes('.') ? `.${safeName.split('.').pop().toLowerCase()}` : '';
        const mime = blob.type || 'application/octet-stream';
        const types = ext
          ? [
              {
                description: `${ext.toUpperCase().slice(1)} file`,
                accept: { [mime]: [ext] },
              },
            ]
          : undefined;
        const handle = await window.showSaveFilePicker({
          suggestedName: safeName,
          ...(types ? { types } : {}),
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return { method: 'picker', filename: handle.name || safeName };
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { method: 'cancelled', filename: safeName };
        }
        // Fall through to share/download if picker is unavailable in context
      }
    }

    // 2. Mobile Web Share Level 2 (lets user pick Save to Files/Folder or send directly to CapCut!)
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof File !== 'undefined'
    ) {
      try {
        const file = new File([blob], safeName, {
          type: blob.type || 'application/octet-stream',
        });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: safeName,
          });
          return { method: 'share', filename: safeName };
        }
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { method: 'cancelled', filename: safeName };
        }
        // Fall through to instant download
      }
    }
  }

  downloadBlob(blob, safeName);
  return { method: 'download', filename: safeName };
}

/**
 * Exports all generated lines as MP3 (default) or WAV inside a tidy ZIP along with SRT subtitles.
 */
export async function exportLinesAsZip(
  projectTitle,
  items,
  srtContent = null,
  format = 'mp3',
  downloadMode = 'picker'
) {
  const zip = new JSZip();
  const folderName = sanitizeFilename(projectTitle || 'Story_Voice_Studio');
  const folder = zip.folder(folderName);
  const ext = format === 'wav' ? 'wav' : 'mp3';

  for (const item of items) {
    const scenePad = String(item.sceneNumber).padStart(2, '0');
    const linePad = String(item.lineIndex).padStart(2, '0');
    const spk = sanitizeFilename(item.speaker);
    const outBlob = format === 'wav' ? item.blob : await wavBlobToMp3Blob(item.blob);
    folder.file(`S${scenePad}_L${linePad}_${spk}.${ext}`, outBlob);
  }

  if (srtContent) {
    folder.file(`${folderName}.srt`, srtContent);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return saveOrShareBlob(zipBlob, `${folderName}_${ext}_pack.zip`, { mode: downloadMode });
}
