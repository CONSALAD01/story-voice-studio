/**
 * Direct client-side Google Drive backup & history sync using Google Identity Services (GIS)
 * and Drive REST API v3 with the least-privilege `drive.file` scope (only accesses files
 * created by Story Voice Studio inside its own folder).
 */

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_NAME = 'Story Voice Studio';

let gsiScriptPromise = null;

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

/**
 * Signs in the user with Google OAuth popup and returns { accessToken, expiresAt, user, quota }.
 */
export async function connectGoogleDrive(clientId) {
  const trimmedId = String(clientId || '').trim();
  if (!trimmedId) {
    throw new Error('Please paste your free Google OAuth Client ID in Settings first.');
  }

  await loadGsiScript();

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

  // Fetch user profile & storage quota (e.g. 5 TB)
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

  return {
    ...tokenData,
    user,
    storageQuota,
  };
}

export async function ensureStudioFolder(accessToken) {
  const q = encodeURIComponent(
    `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!searchRes.ok) {
    throw new Error(`Google Drive search failed (${searchRes.status}). Try reconnecting Drive.`);
  }
  const searchData = await searchRes.json();
  if (searchData.files?.[0]?.id) {
    return searchData.files[0].id;
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    throw new Error(`Could not create "${FOLDER_NAME}" folder in Google Drive.`);
  }
  const created = await createRes.json();
  return created.id;
}

/**
 * Uploads any Blob (MP3, WAV, SRT, or JSON project) into the user's "Story Voice Studio" Drive folder.
 */
export async function uploadFileToDrive(accessToken, { filename, blob, mimeType, description = '' }) {
  const folderId = await ensureStudioFolder(accessToken);

  const metadata = {
    name: filename,
    parents: [folderId],
    mimeType: mimeType || blob.type || 'application/octet-stream',
    description,
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob, filename);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,createdTime,webViewLink',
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

  return uploadRes.json();
}

export async function listDriveFiles(accessToken) {
  const folderId = await ensureStudioFolder(accessToken);
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=60&fields=files(id,name,mimeType,size,createdTime,description,webViewLink)`,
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
  const limitGB = Number(storageQuota.limit) / (1024 ** 3);
  const usedGB = Number(storageQuota.usage || 0) / (1024 ** 3);
  const limitLabel = limitGB >= 1024 ? `${(limitGB / 1024).toFixed(1)} TB` : `${Math.round(limitGB)} GB`;
  const usedLabel = usedGB >= 1024 ? `${(usedGB / 1024).toFixed(2)} TB` : `${usedGB.toFixed(1)} GB`;
  return `${usedLabel} / ${limitLabel}`;
}
