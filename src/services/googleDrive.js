/**
 * Direct client-side Google Drive backup & cloud history sync using Google Identity Services (GIS)
 * and Drive REST API v3 with least-privilege `drive.file` scope.
 *
 * Automatically organizes every upload into clean nested folders:
 *   My Drive / Story Voice Studio / <Category> / <Project Title> /
 *     ├── Master audio (.mp3 / .wav)
 *     ├── Subtitles (.srt)
 *     ├── project.json
 *     └── Lines/
 *         ├── S01_L01_Narrator.mp3
 *         └── ...
 */

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const ROOT_FOLDER_NAME = 'Story Voice Studio';

const CATEGORY_MAP = {
  anime: 'Anime',
  drama: 'Short Drama',
  education: 'Education',
  language: 'Language Teaching',
};

let gsiScriptPromise = null;
const folderIdCache = new Map();

export function getCategoryFolderName(contentMode) {
  return CATEGORY_MAP[String(contentMode || '').toLowerCase()] || 'General';
}

export function cleanFolderName(name, fallback = 'Untitled Project') {
  const cleaned = String(name || '')
    .replace(/[/\\:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 70);
  return cleaned || fallback;
}

export function formatDriveFolderPath(contentMode, projectTitle, isLineClip = false) {
  const cat = getCategoryFolderName(contentMode);
  const proj = cleanFolderName(projectTitle);
  return isLineClip
    ? `${ROOT_FOLDER_NAME} / ${cat} / ${proj} / Lines`
    : `${ROOT_FOLDER_NAME} / ${cat} / ${proj}`;
}

function escapeDriveQueryValue(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function loadGsiScript() {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Could not load Google Sign-In script. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export async function connectGoogleDrive(clientId) {
  const trimmedId = String(clientId || '').replace(/\s+/g, '').trim();
  if (!trimmedId) {
    throw new Error('Please paste your free Google OAuth Client ID in Settings first.');
  }

  await loadGsiScript();
  folderIdCache.clear();

  const tokenData = await new Promise((resolve, reject) => {
    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: trimmedId,
        scope: DRIVE_SCOPE,
        callback: (resp) => {
          if (resp?.error) {
            reject(new Error(resp.error_description || resp.error));
            return;
          }
          resolve({
            accessToken: resp.access_token,
            expiresAt: Date.now() + (Number(resp.expires_in) || 3500) * 1000,
          });
        },
        error_callback: (err) => {
          reject(new Error(err?.message || 'Google Sign-In popup was closed or blocked.'));
        },
      });
      tokenClient.requestAccessToken({ prompt: 'consent' });
    } catch (err) {
      reject(err);
    }
  });

  const aboutRes = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress),storageQuota(limit,usage)',
    {
      headers: { Authorization: `Bearer ${tokenData.accessToken}` },
    }
  );

  let user = null;
  let storageQuota = null;
  if (aboutRes.ok) {
    const aboutJson = await aboutRes.json();
    user = aboutJson.user || null;
    storageQuota = aboutJson.storageQuota || null;
  }

  // Ensure root "Story Voice Studio" folder exists and capture its Drive link
  let rootFolder = null;
  try {
    rootFolder = await findOrCreateFolder(tokenData.accessToken, ROOT_FOLDER_NAME, null);
  } catch {
    // Non-fatal on initial connect
  }

  return {
    ...tokenData,
    user,
    storageQuota,
    rootFolderId: rootFolder?.id || null,
    rootFolderUrl: rootFolder?.webViewLink || null,
  };
}

async function findOrCreateFolder(accessToken, folderName, parentId = null) {
  const safeName = cleanFolderName(folderName, ROOT_FOLDER_NAME);
  const cacheKey = `${parentId || 'root'}::${safeName}`;
  if (folderIdCache.has(cacheKey)) {
    return folderIdCache.get(cacheKey);
  }

  const parentClause = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : '';
  const q = encodeURIComponent(
    `name='${escapeDriveQueryValue(safeName)}' and mimeType='application/vnd.google-apps.folder' and trashed=false${parentClause}`
  );

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!searchRes.ok) {
    throw new Error(`Google Drive folder lookup failed (${searchRes.status}). Try reconnecting Drive.`);
  }
  const searchData = await searchRes.json();
  if (searchData.files?.[0]?.id) {
    const existing = searchData.files[0];
    folderIdCache.set(cacheKey, existing);
    return existing;
  }

  const body = {
    name: safeName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) body.parents = [parentId];

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (!createRes.ok) {
    throw new Error(`Could not create folder "${safeName}" in Google Drive.`);
  }
  const created = await createRes.json();
  folderIdCache.set(cacheKey, created);
  return created;
}

/**
 * Ensures the full folder hierarchy exists:
 *   Story Voice Studio / <Category> / <Project Title> [/ Lines]
 */
export async function ensureProjectFolders(
  accessToken,
  { contentMode = 'anime', projectTitle = 'Untitled Story', includeLinesFolder = false } = {}
) {
  const categoryName = getCategoryFolderName(contentMode);
  const projectName = cleanFolderName(projectTitle, 'Untitled Story');

  const root = await findOrCreateFolder(accessToken, ROOT_FOLDER_NAME, null);
  const category = await findOrCreateFolder(accessToken, categoryName, root.id);
  const project = await findOrCreateFolder(accessToken, projectName, category.id);
  let lines = null;
  if (includeLinesFolder) {
    lines = await findOrCreateFolder(accessToken, 'Lines', project.id);
  }

  return {
    root,
    category,
    project,
    lines,
    categoryName,
    projectName,
    folderPath: formatDriveFolderPath(contentMode, projectTitle, includeLinesFolder),
  };
}

/**
 * Uploads any Blob (MP3, WAV, SRT, or JSON project) into the exact nested
 * Story Voice Studio / <Category> / <Project Title> [/ Lines] folder.
 */
export async function uploadFileToDrive(
  accessToken,
  {
    filename,
    blob,
    mimeType,
    description = '',
    contentMode = 'anime',
    projectTitle = 'Untitled Story',
    isLineClip = false,
    kind = 'master',
  }
) {
  const folders = await ensureProjectFolders(accessToken, {
    contentMode,
    projectTitle,
    includeLinesFolder: isLineClip,
  });

  const targetParentId = isLineClip && folders.lines ? folders.lines.id : folders.project.id;

  const metadata = {
    name: filename,
    parents: [targetParentId],
    mimeType: mimeType || blob.type || 'application/octet-stream',
    description,
    appProperties: {
      svsCategory: folders.categoryName,
      svsProject: folders.projectName,
      svsKind: kind, // 'master' | 'line' | 'srt' | 'project'
    },
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob, filename);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,createdTime,description,webViewLink,appProperties',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(`Drive upload failed (${uploadRes.status}): ${errText.slice(0, 140)}`);
  }

  const uploaded = await uploadRes.json();
  return {
    ...uploaded,
    folderUrl: folders.project.webViewLink || folders.root.webViewLink,
    folderPath: folders.folderPath,
  };
}

/**
 * Lists all files created by Story Voice Studio across every Category & Project subfolder.
 * Because `drive.file` scope only exposes files created by this app, this returns every
 * backed-up Master MP3, Line take, SRT, and Project JSON in one clean request.
 */
export async function listDriveFiles(accessToken) {
  await findOrCreateFolder(accessToken, ROOT_FOLDER_NAME, null);

  const q = encodeURIComponent(
    "mimeType != 'application/vnd.google-apps.folder' and trashed = false"
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=100&fields=files(id,name,mimeType,size,createdTime,description,webViewLink,appProperties)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    throw new Error(`Could not list Drive files (${res.status}). Try reconnecting Google Drive.`);
  }
  const data = await res.json();
  return data.files || [];
}

export async function downloadDriveFileBlob(accessToken, fileId) {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Could not download file from Google Drive (${res.status}).`);
  }
  return res.blob();
}

export async function deleteDriveFile(accessToken, fileId) {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 204) {
    throw new Error(`Could not delete file from Google Drive (${res.status}).`);
  }
}

export function formatStorageQuota(storageQuota) {
  if (!storageQuota?.limit) return '';
  const limitGB = Number(storageQuota.limit) / 1024 ** 3;
  const usedGB = Number(storageQuota.usage || 0) / 1024 ** 3;
  const limitLabel = limitGB >= 1024 ? `${(limitGB / 1024).toFixed(1)} TB` : `${Math.round(limitGB)} GB`;
  const usedLabel = usedGB >= 1024 ? `${(usedGB / 1024).toFixed(2)} TB` : `${usedGB.toFixed(1)} GB`;
  return `${usedLabel} / ${limitLabel}`;
}
