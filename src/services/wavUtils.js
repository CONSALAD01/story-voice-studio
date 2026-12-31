import JSZip from 'jszip';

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
  // If raw L16 PCM ever arrives without a RIFF header, wrap it as 24kHz mono 16-bit WAV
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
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

/**
 * Generates an accurate .srt subtitle file from ordered line entries:
 * [{ speaker, text, durationSec, pauseAfterMs }]
 */
export function generateSrtContent(entries, { stripTags = true, includeSpeaker = false } = {}) {
  let cursorSec = 0;
  const blocks = [];

  entries.forEach((entry, idx) => {
    const startSec = cursorSec;
    const dur = Math.max(0.4, entry.durationSec || 2.0);
    const endSec = startSec + dur;

    const cleanText = stripTags ? stripVocalTags(entry.text) : String(entry.text || '').trim();
    const caption = includeSpeaker && entry.speaker ? `${entry.speaker}: ${cleanText}` : cleanText;

    blocks.push(`${idx + 1}\n${formatSrtTime(startSec)} --> ${formatSrtTime(endSec)}\n${caption || '...'}`);
    cursorSec = endSec + (entry.pauseAfterMs || 0) / 1000;
  });

  return blocks.join('\n\n') + '\n';
}

export function sanitizeFilename(name) {
  return String(name || 'audio')
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'clip';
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

export async function exportLinesAsZip(projectTitle, items, srtContent = null) {
  const zip = new JSZip();
  const folderName = sanitizeFilename(projectTitle || 'Story_Voice_Studio');
  const folder = zip.folder(folderName);

  items.forEach((item) => {
    const scenePad = String(item.sceneNumber).padStart(2, '0');
    const linePad = String(item.lineIndex).padStart(2, '0');
    const spk = sanitizeFilename(item.speaker);
    folder.file(`S${scenePad}_L${linePad}_${spk}.wav`, item.blob);
  });

  if (srtContent) {
    folder.file(`${folderName}.srt`, srtContent);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  downloadBlob(zipBlob, `${folderName}_audio_pack.zip`);
}
