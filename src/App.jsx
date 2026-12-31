import { useState, useEffect, useRef, useMemo } from 'react';
import TopBar from './components/TopBar';
import BottomNav from './components/BottomNav';
import ImportTab from './components/ImportTab';
import StudioTab from './components/StudioTab';
import CastTab from './components/CastTab';
import HistoryTab from './components/HistoryTab';
import ExportTab from './components/ExportTab';
import SettingsModal from './components/SettingsModal';
import ProjectsModal from './components/ProjectsModal';
import {
  loadSettings,
  saveSettings,
  loadProjects,
  saveProjects,
  loadActiveProjectId,
  saveActiveProjectId,
  loadVoiceVault,
  saveVoiceVault,
  loadHistory,
  saveHistory,
  saveAudioBlob,
  getAudioBlob,
  deleteAudioBlob,
  deleteProjectAudios,
  saveHistoryBlob,
  getHistoryBlob,
  deleteHistoryBlob,
  clearAllHistoryBlobs,
} from './services/storage';
import {
  buildGeminiProDirectorPrompt,
  directScriptWithAI,
  synthesizeLine,
  synthesizeDialogueTurns,
  designCustomVoice,
  listCustomStudioVoices,
  listExtendedPrebuiltVoices,
} from './services/geminiClient';
import {
  detectJsonScript,
  extractScenesFromJson,
  packScenesIntoEpisodeBlocks,
  parseMultiSpeakerBlockText,
  quickSplitRawScript,
  makeId,
} from './services/scriptParser';
import {
  mergeWavSegments,
  wavBlobToMp3Blob,
  generateSrtContent,
  saveOrShareBlob,
  exportLinesAsZip,
  sanitizeFilename,
  getWavDurationSec,
} from './services/wavUtils';
import { detectGenresFromScript } from './data/voices';
import {
  connectGoogleDrive,
  uploadFileToDrive,
  listDriveFiles,
  downloadDriveFileBlob,
  deleteDriveFile,
} from './services/googleDrive';

function createEmptyProject(title = 'Untitled Story') {
  return {
    id: makeId('proj'),
    title,
    contentMode: 'anime',
    genres: [],
    languageMode: 'auto',
    rawScript: '',
    cast: {},
    scenes: [],
    updatedAt: Date.now(),
  };
}

export default function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [voiceVault, setVoiceVault] = useState(() => loadVoiceVault());
  const [historyItems, setHistoryItems] = useState(() => loadHistory());
  const [projects, setProjects] = useState(() => {
    const existing = loadProjects();
    return existing.length > 0 ? existing : [createEmptyProject('My First Story')];
  });
  const [activeProjectId, setActiveProjectId] = useState(() => {
    const savedId = loadActiveProjectId();
    const list = loadProjects();
    if (savedId && list.some((p) => p.id === savedId)) return savedId;
    return list[0]?.id || '';
  });

  const [activeTab, setActiveTab] = useState('import');
  const [showSettings, setShowSettings] = useState(false);
  const [showProjects, setShowProjects] = useState(false);

  const [isDirecting, setIsDirecting] = useState(false);
  const [directorError, setDirectorError] = useState('');
  const [studioError, setStudioError] = useState('');
  const [generatingLineIds, setGeneratingLineIds] = useState(() => new Set());
  const [batchProgress, setBatchProgress] = useState(null);
  const [quickMerging, setQuickMerging] = useState(false);
  const [playingLineId, setPlayingLineId] = useState(null);
  const [playingHistoryId, setPlayingHistoryId] = useState(null);
  const [testingVoiceId, setTestingVoiceId] = useState(null);
  const [customStudioVoices, setCustomStudioVoices] = useState(() => {
    try {
      const saved = localStorage.getItem('svs_custom_voices_v1');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [syncingVoices, setSyncingVoices] = useState(false);
  const [designingVoice, setDesigningVoice] = useState(false);
  const [designVoiceError, setDesignVoiceError] = useState('');
  const [extendedVoices, setExtendedVoices] = useState([]);
  const [loadingExtendedVoices, setLoadingExtendedVoices] = useState(false);
  const [extendedVoicesError, setExtendedVoicesError] = useState('');

  // Google Drive 5 TB Cloud Session
  const [driveSession, setDriveSession] = useState(null);
  const [driveFiles, setDriveFiles] = useState([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [uploadingHistoryId, setUploadingHistoryId] = useState(null);

  const [toast, setToast] = useState(null);

  const audioRef = useRef(null);
  const activeAudioUrlRef = useRef(null);
  const stopBatchRef = useRef(false);
  const toastTimerRef = useRef(null);
  const recentTtsTimestampsRef = useRef([]);

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === activeProjectId) || projects[0];
  }, [projects, activeProjectId]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  useEffect(() => {
    if (activeProject?.id) saveActiveProjectId(activeProject.id);
  }, [activeProject?.id]);

  useEffect(() => {
    saveVoiceVault(voiceVault);
  }, [voiceVault]);

  useEffect(() => {
    saveHistory(historyItems);
  }, [historyItems]);

  useEffect(() => {
    try {
      localStorage.setItem('svs_custom_voices_v1', JSON.stringify(customStudioVoices));
    } catch {
      // ignore storage quota errors
    }
  }, [customStudioVoices]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
      if (activeAudioUrlRef.current) URL.revokeObjectURL(activeAudioUrlRef.current);
    };
  }, []);

  const showToast = (message, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  };

  const updateSettings = (patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const updateActiveProject = (updater) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== activeProject.id) return p;
        const next = typeof updater === 'function' ? updater(p) : { ...p, ...updater };
        return { ...next, updatedAt: Date.now() };
      })
    );
  };

  const stopAudioPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (activeAudioUrlRef.current) {
      URL.revokeObjectURL(activeAudioUrlRef.current);
      activeAudioUrlRef.current = null;
    }
    setPlayingLineId(null);
    setPlayingHistoryId(null);
  };

  const playBlob = (blob, { lineId = null, historyId = null } = {}) => {
    stopAudioPlayback();
    const url = URL.createObjectURL(blob);
    activeAudioUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingLineId(lineId);
    setPlayingHistoryId(historyId);
    audio.onended = () => {
      setPlayingLineId(null);
      setPlayingHistoryId(null);
    };
    audio.onerror = () => {
      setPlayingLineId(null);
      setPlayingHistoryId(null);
      showToast('Could not play audio clip.', 'error');
    };
    audio.play().catch(() => {
      setPlayingLineId(null);
      setPlayingHistoryId(null);
    });
  };

  const recordHistoryEntry = async ({
    kind,
    projectId,
    projectTitle,
    contentMode = 'anime',
    speaker = '',
    voice = '',
    text = '',
    durationSec = 0,
    format = 'mp3',
    blob,
    driveUploaded = false,
  }) => {
    const id = makeId('hist');
    await saveHistoryBlob(id, blob);
    const entry = {
      id,
      kind, // 'master' | 'line'
      projectId,
      projectTitle,
      contentMode,
      speaker,
      voice,
      text,
      durationSec,
      format,
      sizeBytes: blob.size || 0,
      createdAt: Date.now(),
      driveUploaded,
    };
    setHistoryItems((prev) => [entry, ...prev].slice(0, 150));
    return entry;
  };

  // --- Google Drive Helpers ---

  const ensureDriveConnected = async (explicitClientId = null) => {
    if (driveSession?.accessToken && driveSession.expiresAt > Date.now() + 60_000) {
      return driveSession;
    }
    const cid = explicitClientId || settings.googleDriveClientId;
    if (!cid?.trim()) {
      setShowSettings(true);
      showToast(
        settings.uiLang === 'km'
          ? 'សូមដាក់ Google OAuth Client ID ក្នុង Settings ដើម្បីភ្ជាប់ Google Drive 5 TB!'
          : 'Add your free Google OAuth Client ID in Settings to connect Google Drive!',
        'error'
      );
      return null;
    }
    try {
      const session = await connectGoogleDrive(cid);
      setDriveSession(session);
      setLoadingDrive(true);
      const files = await listDriveFiles(session.accessToken);
      setDriveFiles(files);
      setLoadingDrive(false);
      showToast(
        settings.uiLang === 'km'
          ? `ភ្ជាប់ Google Drive (${session.user?.emailAddress || 'OK'}) ជោគជ័យ!`
          : `Connected Google Drive (${session.user?.emailAddress || 'OK'})!`,
        'success'
      );
      return session;
    } catch (err) {
      setLoadingDrive(false);
      showToast(err.message, 'error');
      return null;
    }
  };

  const handleRefreshDrive = async () => {
    const session = await ensureDriveConnected();
    if (!session) return;
    setLoadingDrive(true);
    try {
      const files = await listDriveFiles(session.accessToken);
      setDriveFiles(files);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoadingDrive(false);
    }
  };

  const saveFileWithFeedback = async (blob, filename, extraNote = '') => {
    const res = await saveOrShareBlob(blob, filename, {
      mode: settings.downloadMode || 'picker',
    });
    if (res.method === 'cancelled') return res;
    if (res.method === 'picker' || res.method === 'share') {
      showToast(
        settings.uiLang === 'km'
          ? `រក្សាទុក / Share "${res.filename}" រួចរាល់!${extraNote ? ` ${extraNote}` : ''}`
          : `Saved / shared "${res.filename}"!${extraNote ? ` ${extraNote}` : ''}`,
        'success'
      );
    } else {
      showToast(
        settings.uiLang === 'km'
          ? `ទាញយក "${res.filename}" ចូល Downloads រួចរាល់!${extraNote ? ` ${extraNote}` : ''}`
          : `Downloaded "${res.filename}" to Downloads!${extraNote ? ` ${extraNote}` : ''}`,
        'success'
      );
    }
    return res;
  };

  // --- Import Handlers ---

  const handleChangeRawScript = (val) => {
    const nextText = String(val || '');
    const currentGenres = activeProject.genres || [];
    const shouldAutoDetect =
      currentGenres.length === 0 &&
      nextText.trim().length >= 80 &&
      Math.abs(nextText.length - (activeProject.rawScript || '').length) >= 60;
    const autoGenres = shouldAutoDetect ? detectGenresFromScript(nextText) : [];
    updateActiveProject({
      rawScript: nextText,
      ...(autoGenres.length > 0 ? { genres: autoGenres } : {}),
    });
  };

  const handleCopyPromptForGeminiPro = async (openGeminiTab = true) => {
    const promptText = buildGeminiProDirectorPrompt({
      rawInput: activeProject.rawScript,
      contentMode: activeProject.contentMode,
      genres: activeProject.genres || [],
      languageMode: activeProject.languageMode,
      quotaSaver: Boolean(settings.quotaSaver),
      narratorGender: settings.preferredNarratorGender || 'male',
      narratorAge: settings.preferredNarratorAge || 'adult',
      voiceVault,
    });
    try {
      await navigator.clipboard.writeText(promptText);
      showToast(
        settings.uiLang === 'km'
          ? 'Copy Prompt រួចហើយ! Paste ផ្ញើចូល Gemini Pro រួច Copy ចម្លើយ JSON មកវិញ!'
          : 'Prompt copied! Paste into Gemini Pro, copy its JSON reply, then tap Paste JSON here!',
        'success'
      );
    } catch {
      const ta = document.createElement('textarea');
      ta.value = promptText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(
        settings.uiLang === 'km' ? 'Copy Prompt រួចហើយ!' : 'Prompt copied!',
        'success'
      );
    }
    if (openGeminiTab) {
      window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
    }
  };

  const handlePasteGeminiProJson = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText || !clipText.trim()) {
        showToast(
          settings.uiLang === 'km'
            ? 'Clipboard ទទេ! សូម Copy ចម្លើយ JSON ពី Gemini Pro ជាមុនសិន។'
            : 'Clipboard is empty! Copy the JSON reply from Gemini Pro first.',
          'error'
        );
        return;
      }
      const detected = detectJsonScript(clipText);
      if (detected && detected.lineCount > 0) {
        updateActiveProject({ rawScript: clipText });
        await handleImportJsonInstant(detected.parsed);
      } else {
        updateActiveProject({ rawScript: clipText });
        showToast(
          settings.uiLang === 'km'
            ? 'រកមិនឃើញ JSON ត្រឹមត្រូវក្នុង Clipboard ទេ — សូម Copy ចម្លើយ JSON ពី Gemini Pro ម្ដងទៀត!'
            : 'No valid script JSON found in clipboard — make sure you copied Gemini Pro’s JSON reply!',
          'error'
        );
      }
    } catch {
      const ta = document.getElementById('script-textarea');
      if (ta) {
        ta.focus();
        ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      showToast(
        settings.uiLang === 'km'
          ? 'សូមចុច Paste ចូលក្នុងប្រអប់ Script ខាងលើ រួចចុចប៊ូតុងបៃតង "ទាញចូល JSON ភ្លាមៗ"!'
          : 'Tap Paste inside the Script box above, then tap the green Import JSON Instantly button!',
        'info'
      );
    }
  };

  const handleRunAiDirector = async () => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      showToast(
        settings.uiLang === 'km'
          ? 'សូមដាក់ Google AI Studio API Key ជាមុនសិន!'
          : 'Please add your Google AI Studio API Key first!',
        'error'
      );
      return;
    }

    setDirectorError('');
    setIsDirecting(true);
    try {
      const result = await directScriptWithAI({
        apiKey: settings.apiKey,
        rawInput: activeProject.rawScript,
        contentMode: activeProject.contentMode,
        genres: activeProject.genres || [],
        languageMode: activeProject.languageMode,
        quotaSaver: Boolean(settings.quotaSaver),
        narratorGender: settings.preferredNarratorGender || 'male',
        narratorAge: settings.preferredNarratorAge || 'adult',
        voiceVault,
      });

      const finalScenes =
        settings.quotaSaver && result.scenes.reduce((acc, s) => acc + s.lines.length, 0) > 4
          ? packScenesIntoEpisodeBlocks(result.scenes)
          : result.scenes;

      await deleteProjectAudios(activeProject.id);
      updateActiveProject({
        title: result.projectTitle || activeProject.title,
        cast: result.cast,
        scenes: finalScenes,
      });
      setActiveTab('studio');
      const total = finalScenes.reduce((acc, s) => acc + s.lines.length, 0);
      showToast(
        settings.uiLang === 'km'
          ? `រួចរាល់! បំបែកបាន ${finalScenes.length} Scene (${total} ជួរ)`
          : `Directed ${finalScenes.length} ${finalScenes.length === 1 ? 'scene' : 'scenes'} (${total} lines)!`,
        'success'
      );
    } catch (err) {
      setDirectorError(err.message || 'AI Director failed.');
      showToast(err.message, 'error');
    } finally {
      setIsDirecting(false);
    }
  };

  const handleImportJsonInstant = async (parsedJson) => {
    const extracted = extractScenesFromJson(parsedJson, voiceVault);
    if (!extracted.scenes.length) {
      showToast('Could not find spoken lines in this JSON. Try AI Split instead.', 'error');
      return;
    }
    const rawCount = extracted.scenes.reduce((acc, s) => acc + s.lines.length, 0);
    const finalScenes =
      settings.quotaSaver && rawCount > 4
        ? packScenesIntoEpisodeBlocks(extracted.scenes)
        : extracted.scenes;

    await deleteProjectAudios(activeProject.id);
    updateActiveProject({
      title: extracted.projectTitle || activeProject.title,
      contentMode: extracted.contentMode || activeProject.contentMode,
      ...(Array.isArray(parsedJson?.genres) && parsedJson.genres.length > 0
        ? { genres: parsedJson.genres }
        : {}),
      cast: extracted.cast,
      scenes: finalScenes,
    });
    setActiveTab('studio');
    const total = finalScenes.reduce((acc, s) => acc + s.lines.length, 0);
    showToast(
      settings.uiLang === 'km'
        ? `ទាញចូល JSON ជោគជ័យ (${finalScenes.length} Scene, ${total} ប្លុក/ជួរ)!`
        : `Imported JSON (${finalScenes.length} ${finalScenes.length === 1 ? 'scene' : 'scenes'}, ${total} blocks)!`,
      'success'
    );
  };

  const handleDocxUploaded = ({ text, detectedTitle, fileName, paragraphCount, error }) => {
    if (error) {
      showToast(
        settings.uiLang === 'km'
          ? `មិនអាចអានឯកសារ Word (.docx) បានទេ៖ ${error}`
          : `Could not read .docx file: ${error}`,
        'error'
      );
      return;
    }
    const fallbackTitle = String(fileName || '').replace(/\.docx$/i, '').replace(/[_-]+/g, ' ').trim();
    const detectedGenres = detectGenresFromScript(text);
    updateActiveProject({
      rawScript: text,
      ...(detectedTitle || fallbackTitle ? { title: detectedTitle || fallbackTitle } : {}),
      ...(detectedGenres.length > 0 ? { genres: detectedGenres } : {}),
    });
    showToast(
      settings.uiLang === 'km'
        ? `អានឯកសារ .docx ជោគជ័យ (${paragraphCount} កថាខណ្ឌ)! ចុច "បំបែករហ័ស" ឬ "Copy → Gemini" ដើម្បីចូល Studio។`
        : `Loaded .docx (${paragraphCount} paragraphs)! Tap Quick Split or Copy → Gemini to move to Studio.`,
      'success'
    );
  };

  const handleQuickSplitOffline = async () => {
    const extracted = quickSplitRawScript(activeProject.rawScript, voiceVault, {
      quotaSaver: Boolean(settings.quotaSaver),
      contentMode: activeProject.contentMode || 'drama',
      genres: activeProject.genres || [],
      narratorGender: settings.preferredNarratorGender || 'male',
      narratorAge: settings.preferredNarratorAge || 'adult',
    });
    if (!extracted.scenes.length) {
      showToast('Paste some lines first.', 'error');
      return;
    }
    await deleteProjectAudios(activeProject.id);
    updateActiveProject({
      title: extracted.projectTitle || activeProject.title,
      cast: extracted.cast,
      scenes: extracted.scenes,
    });
    setActiveTab('studio');
    const totalBlocks = extracted.scenes.reduce((acc, s) => acc + s.lines.length, 0);
    showToast(
      settings.uiLang === 'km'
        ? settings.quotaSaver
          ? `បង្រួមរួចរាល់! ${totalBlocks} ប្លុក (សន្សំ Quota Free Tier)`
          : `បំបែក Script រួចរាល់ (${totalBlocks} ជួរ)!`
        : settings.quotaSaver
          ? `Auto-packed into ${totalBlocks} ${totalBlocks === 1 ? 'block' : 'blocks'} (Free-Tier friendly)!`
          : `Script split into ${totalBlocks} lines!`,
      'success'
    );
  };

  // --- Studio Line Synthesis & Editing ---

  const synthesizeSingleLine = async (
    sceneId,
    line,
    { autoPlay = false, silentError = false } = {}
  ) => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      showToast(
        settings.uiLang === 'km'
          ? 'សូមដាក់ API Key ជាមុនសិន!'
          : 'Please add your API Key first!',
        'error'
      );
      return { ok: false, isRateLimit: false };
    }

    const isMulti = Boolean(line.isMultiSpeaker && Array.isArray(line.speakers) && line.speakers.length >= 2);
    const voiceId = activeProject.cast?.[line.speaker]?.voice || 'Charon';

    setGeneratingLineIds((prev) => new Set(prev).add(line.id));
    try {
      const nowTs = Date.now();
      recentTtsTimestampsRef.current = [
        ...recentTtsTimestampsRef.current.filter((ts) => nowTs - ts < 62_000),
        nowTs,
      ];

      let synthResult;
      if (isMulti) {
        const parsedTurns = parseMultiSpeakerBlockText(
          line.text,
          line.speakers,
          line.turns || [],
          line.style
        );
        synthResult = await synthesizeDialogueTurns({
          apiKey: settings.apiKey,
          model: settings.defaultModel,
          turns: parsedTurns,
          castMap: activeProject.cast || {},
          smartBilingualSplit: settings.smartBilingualSplit !== false,
          pronunciationRules: settings.pronunciationRules || '',
        });
      } else {
        synthResult = await synthesizeLine({
          apiKey: settings.apiKey,
          model: settings.defaultModel,
          text: line.text,
          voice: voiceId,
          style: line.style,
          smartBilingualSplit: settings.smartBilingualSplit !== false,
          pronunciationRules: settings.pronunciationRules || '',
        });
      }

      const { blob, durationSec } = synthResult;

      // Keep lossless WAV inside project IndexedDB so merging stays crystal clear
      await saveAudioBlob(activeProject.id, line.id, blob);

      // Also archive an MP3 (or WAV) copy in History automatically!
      const histFormat = settings.audioFormat || 'mp3';
      const histBlob = histFormat === 'wav' ? blob : await wavBlobToMp3Blob(blob);
      await recordHistoryEntry({
        kind: 'line',
        projectId: activeProject.id,
        projectTitle: activeProject.title,
        contentMode: activeProject.contentMode || 'anime',
        speaker: line.speaker,
        voice: voiceId,
        text: line.text,
        durationSec,
        format: histFormat,
        blob: histBlob,
      });

      updateActiveProject((proj) => ({
        ...proj,
        scenes: proj.scenes.map((sc) =>
          sc.id !== sceneId
            ? sc
            : {
                ...sc,
                lines: sc.lines.map((ln) =>
                  ln.id !== line.id
                    ? ln
                    : {
                        ...ln,
                        hasAudio: true,
                        durationSec,
                        takeCount: (ln.takeCount || 0) + 1,
                      }
                ),
              }
        ),
      }));

      if (autoPlay) {
        playBlob(blob, { lineId: line.id });
      }
      setStudioError('');
      return { ok: true, isRateLimit: false };
    } catch (err) {
      if (!silentError) {
        setStudioError(err.message || 'Voice synthesis failed.');
        showToast(err.message, 'error');
      }
      return { ok: false, isRateLimit: Boolean(err?.isRateLimit), error: err.message };
    } finally {
      setGeneratingLineIds((prev) => {
        const next = new Set(prev);
        next.delete(line.id);
        return next;
      });
    }
  };

  const sleepWithCancel = async (seconds, onTick) => {
    for (let s = seconds; s > 0; s--) {
      if (stopBatchRef.current) return false;
      onTick?.(s);
      await new Promise((r) => setTimeout(r, 1000));
    }
    return !stopBatchRef.current;
  };

  const handleBatchGenerate = async (mode = 'missing') => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      return;
    }
    const queue = [];
    for (const sc of activeProject.scenes || []) {
      for (const ln of sc.lines || []) {
        if (!ln.text.trim()) continue;
        if (mode === 'all' || !ln.hasAudio) {
          queue.push({ sceneId: sc.id, line: ln });
        }
      }
    }
    if (queue.length === 0) return;

    stopBatchRef.current = false;
    setBatchProgress({ done: 0, total: queue.length, statusText: '' });

    let succeeded = 0;
    const backoffSeconds = [25, 45, 65];

    for (let i = 0; i < queue.length; i++) {
      if (stopBatchRef.current) break;

      // Smart 3-RPM sliding-window pacing: only waits if 3 calls already happened in the last 62s
      const now = Date.now();
      recentTtsTimestampsRef.current = recentTtsTimestampsRef.current.filter((ts) => now - ts < 62_000);
      if (recentTtsTimestampsRef.current.length >= 3) {
        const oldest = recentTtsTimestampsRef.current[0];
        const waitSec = Math.max(2, Math.ceil((62_000 - (now - oldest)) / 1000));
        const keptGoing = await sleepWithCancel(waitSec, (secLeft) => {
          setBatchProgress({
            done: i,
            total: queue.length,
            statusText:
              settings.uiLang === 'km'
                ? `រក្សាល្បឿនសុវត្ថិភាព Free Tier (3 Req/នាទី) — បន្តក្នុង ${secLeft} វិនាទី...`
                : `Smart 3-RPM Free Tier pacing — resuming in ${secLeft}s...`,
          });
        });
        if (!keptGoing) break;
      }

      let result = null;
      for (let attempt = 0; attempt <= backoffSeconds.length; attempt++) {
        if (stopBatchRef.current) break;
        setBatchProgress({ done: i, total: queue.length, statusText: '' });
        result = await synthesizeSingleLine(queue[i].sceneId, queue[i].line, {
          autoPlay: false,
          silentError: attempt < backoffSeconds.length,
        });

        if (result.ok || !result.isRateLimit || attempt === backoffSeconds.length) {
          break;
        }

        const waitSec = backoffSeconds[attempt];
        const keptGoing = await sleepWithCancel(waitSec, (secLeft) => {
          setBatchProgress({
            done: i,
            total: queue.length,
            statusText:
              settings.uiLang === 'km'
                ? `ជាប់កម្រិតល្បឿន Free Tier — រង់ចាំ ${secLeft} វិនាទី រួចបន្តដោយស្វ័យប្រវត្តិ...`
                : `Free-tier rate limit — auto-retrying in ${secLeft}s...`,
          });
        });
        if (!keptGoing) break;
      }

      if (result?.ok) {
        succeeded++;
      } else if (result?.error) {
        setStudioError(result.error);
        showToast(result.error, 'error');
      }

      setBatchProgress({ done: i + 1, total: queue.length, statusText: '' });

      // Short 2s breathing room if under 3-RPM window (long blocks naturally stay under 3 RPM!)
      if (i < queue.length - 1 && !stopBatchRef.current && result?.ok) {
        await sleepWithCancel(2);
      }
    }

    setBatchProgress(null);
    showToast(
      settings.uiLang === 'km'
        ? `បង្កើតសំឡេងរួច ${succeeded}/${queue.length} ជួរ!`
        : `Generated ${succeeded}/${queue.length} lines!`,
      succeeded > 0 ? 'success' : 'error'
    );
  };

  const handlePlayLine = async (lineId) => {
    if (playingLineId === lineId) {
      stopAudioPlayback();
      return;
    }
    const blob = await getAudioBlob(activeProject.id, lineId);
    if (!blob) {
      showToast('Audio not found. Tap Generate to create it.', 'error');
      return;
    }
    playBlob(blob, { lineId });
  };

  const handleDownloadLine = async (sceneNumber, lineNumber, line) => {
    const wavBlob = await getAudioBlob(activeProject.id, line.id);
    if (!wavBlob) {
      showToast('Generate this line first.', 'error');
      return;
    }
    const fmt = settings.audioFormat || 'mp3';
    const outBlob = fmt === 'wav' ? wavBlob : await wavBlobToMp3Blob(wavBlob);
    const sPad = String(sceneNumber).padStart(2, '0');
    const lPad = String(lineNumber).padStart(2, '0');
    const spk = sanitizeFilename(line.speaker);
    await saveFileWithFeedback(outBlob, `S${sPad}_L${lPad}_${spk}.${fmt}`);
  };

  const handleUpdateLine = (sceneId, lineId, patch) => {
    updateActiveProject((proj) => ({
      ...proj,
      scenes: proj.scenes.map((sc) =>
        sc.id !== sceneId
          ? sc
          : {
              ...sc,
              lines: sc.lines.map((ln) => (ln.id !== lineId ? ln : { ...ln, ...patch })),
            }
      ),
    }));
  };

  const handleAddLine = (sceneId) => {
    const firstSpeaker = Object.keys(activeProject.cast || {})[0] || 'Narrator';
    updateActiveProject((proj) => {
      const nextCast = { ...proj.cast };
      if (!nextCast[firstSpeaker]) {
        nextCast[firstSpeaker] = { name: firstSpeaker, role: '', voice: 'Aoede' };
      }
      return {
        ...proj,
        cast: nextCast,
        scenes: proj.scenes.map((sc) =>
          sc.id !== sceneId
            ? sc
            : {
                ...sc,
                lines: [
                  ...sc.lines,
                  {
                    id: makeId('ln'),
                    speaker: firstSpeaker,
                    text: '',
                    style: 'natural expressive delivery',
                    pauseAfterMs: 300,
                    takeCount: 0,
                    durationSec: 0,
                    hasAudio: false,
                  },
                ],
              }
        ),
      };
    });
  };

  const handleDeleteLine = async (sceneId, lineId) => {
    if (playingLineId === lineId) stopAudioPlayback();
    await deleteAudioBlob(activeProject.id, lineId);
    updateActiveProject((proj) => ({
      ...proj,
      scenes: proj.scenes.map((sc) =>
        sc.id !== sceneId ? sc : { ...sc, lines: sc.lines.filter((ln) => ln.id !== lineId) }
      ),
    }));
  };

  const handleMoveLine = (sceneId, index, delta) => {
    updateActiveProject((proj) => ({
      ...proj,
      scenes: proj.scenes.map((sc) => {
        if (sc.id !== sceneId) return sc;
        const arr = [...sc.lines];
        const target = index + delta;
        if (target < 0 || target >= arr.length) return sc;
        [arr[index], arr[target]] = [arr[target], arr[index]];
        return { ...sc, lines: arr };
      }),
    }));
  };

  const handleAddScene = () => {
    const nextNum = (activeProject.scenes?.length || 0) + 1;
    const firstSpeaker = Object.keys(activeProject.cast || {})[0] || 'Narrator';
    updateActiveProject((proj) => ({
      ...proj,
      scenes: [
        ...(proj.scenes || []),
        {
          id: makeId('sc'),
          sceneNumber: nextNum,
          title: `Scene ${nextNum}`,
          mood: '',
          lines: [
            {
              id: makeId('ln'),
              speaker: firstSpeaker,
              text: '',
              style: 'natural expressive delivery',
              pauseAfterMs: 300,
              takeCount: 0,
              durationSec: 0,
              hasAudio: false,
            },
          ],
        },
      ],
    }));
  };

  const handleUpdateSceneTitle = (sceneId, title) => {
    updateActiveProject((proj) => ({
      ...proj,
      scenes: proj.scenes.map((sc) => (sc.id !== sceneId ? sc : { ...sc, title })),
    }));
  };

  const handleDeleteScene = async (sceneId) => {
    const sc = activeProject.scenes.find((s) => s.id === sceneId);
    if (sc) {
      for (const ln of sc.lines || []) {
        await deleteAudioBlob(activeProject.id, ln.id);
      }
    }
    updateActiveProject((proj) => ({
      ...proj,
      scenes: proj.scenes.filter((s) => s.id !== sceneId),
    }));
  };

  // --- Cast & Voice Vault Handlers ---

  const handleUpdateSpeakerVoice = (speakerName, voiceId) => {
    updateActiveProject((proj) => ({
      ...proj,
      cast: {
        ...proj.cast,
        [speakerName]: {
          ...(proj.cast?.[speakerName] || { name: speakerName, role: '' }),
          voice: voiceId,
        },
      },
    }));
  };

  const handleAddSpeaker = (name) => {
    const vaultMatch = voiceVault[name.toLowerCase()];
    updateActiveProject((proj) => ({
      ...proj,
      cast: {
        ...proj.cast,
        [name]: {
          name,
          role: vaultMatch?.role || '',
          voice: vaultMatch?.voice || 'Kore',
        },
      },
    }));
  };

  const handleMergeSpeaker = async (fromName, toName) => {
    if (!fromName || !toName || fromName === toName) return;

    const remappedScenes = (activeProject.scenes || []).map((sc) => {
      const nextLines = [];
      for (const ln of sc.lines || []) {
        if (ln.isMultiSpeaker && Array.isArray(ln.speakers)) {
          const turns = parseMultiSpeakerBlockText(
            ln.text,
            ln.speakers,
            ln.turns || [],
            ln.style
          ).map((turn) => ({
            ...turn,
            speaker: turn.speaker === fromName ? toName : turn.speaker,
          }));
          for (const turn of turns) {
            nextLines.push({
              id: makeId('ln'),
              speaker: turn.speaker,
              text: turn.text,
              style: turn.style || ln.style || '',
              pauseAfterMs: 350,
              takeCount: 0,
              durationSec: 0,
              hasAudio: false,
            });
          }
        } else {
          nextLines.push({
            ...ln,
            speaker: ln.speaker === fromName ? toName : ln.speaker,
            hasAudio: false,
            durationSec: 0,
          });
        }
      }
      return { ...sc, lines: nextLines };
    });

    const finalScenes = settings.quotaSaver
      ? packScenesIntoEpisodeBlocks(remappedScenes)
      : remappedScenes;

    const nextCast = { ...(activeProject.cast || {}) };
    delete nextCast[fromName];

    await deleteProjectAudios(activeProject.id);
    updateActiveProject({
      cast: nextCast,
      scenes: finalScenes,
    });

    const totalBlocks = finalScenes.reduce((acc, s) => acc + s.lines.length, 0);
    showToast(
      settings.uiLang === 'km'
        ? `រួមតួ "${fromName}" → "${toName}" ជោគជ័យ! (${totalBlocks} ប្លុក)`
        : `Merged "${fromName}" → "${toName}" (${totalBlocks} blocks)!`,
      'success'
    );
  };

  const handleTestVoice = async (voiceId, speakerName) => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      return;
    }
    setTestingVoiceId(voiceId);
    try {
      const sampleText =
        settings.uiLang === 'km'
          ? `សួស្តី! ខ្ញុំឈ្មោះ ${speakerName} ហើយនេះជាសំឡេងសាកល្បងរបស់ខ្ញុំ។`
          : `Hello! I'm ${speakerName}, and this is a quick voice preview for your story.`;
      const { blob } = await synthesizeLine({
        apiKey: settings.apiKey,
        model: settings.defaultModel,
        text: sampleText,
        voice: voiceId,
        style: 'warm, clear, natural voice test',
        smartBilingualSplit: settings.smartBilingualSplit !== false,
        pronunciationRules: settings.pronunciationRules || '',
      });
      playBlob(blob, {});
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setTestingVoiceId(null);
    }
  };

  const handleSaveToVault = (name, voice, role = '') => {
    const key = name.toLowerCase();
    setVoiceVault((prev) => ({
      ...prev,
      [key]: { name, voice, role },
    }));
    showToast(
      settings.uiLang === 'km'
        ? `បានរក្សាទុកសំឡេង "${name}" ក្នុងឃ្លាំង!`
        : `Saved "${name}" to your Voice Vault!`,
      'success'
    );
  };

  const handleRemoveFromVault = (key) => {
    setVoiceVault((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSyncStudioVoices = async () => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      return;
    }
    setSyncingVoices(true);
    try {
      const list = await listCustomStudioVoices(settings.apiKey);
      setCustomStudioVoices(list);
      showToast(
        list.length > 0
          ? `Synced ${list.length} custom AI Studio voice(s)!`
          : 'No custom designed/replicated voices found in your AI Studio project yet.',
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSyncingVoices(false);
    }
  };

  const handleDesignVoice = async ({
    displayName,
    gender,
    ageGroup,
    prompt,
    assignToSpeaker = '',
  }) => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      showToast(
        settings.uiLang === 'km'
          ? 'សូមដាក់ API Key ជាមុនសិន!'
          : 'Please add your API Key first!',
        'error'
      );
      return;
    }
    setDesignVoiceError('');
    setDesigningVoice(true);
    try {
      const { voice, previewBlob, usedModel } = await designCustomVoice({
        apiKey: settings.apiKey,
        model: settings.defaultModel,
        displayName,
        gender,
        ageGroup,
        prompt,
      });

      setCustomStudioVoices((prev) => [voice, ...prev.filter((v) => v.id !== voice.id)]);

      if (assignToSpeaker) {
        handleUpdateSpeakerVoice(assignToSpeaker, voice.id);
      }

      if (previewBlob) {
        playBlob(previewBlob, {});
      }

      const modelTag = usedModel === 'gemini-3.8-flash-lite-tts' ? 'Flash-Lite' : 'Flash';
      showToast(
        settings.uiLang === 'km'
          ? assignToSpeaker
            ? `បង្កើតសំឡេង "${voice.displayName}" (${modelTag}) និងដាក់ឲ្យតួ ${assignToSpeaker} រួចរាល់!`
            : `បង្កើតសំឡេង "${voice.displayName}" (${modelTag}) រួចរាល់!`
          : assignToSpeaker
            ? `Created "${voice.displayName}" (${modelTag}) and assigned to ${assignToSpeaker}!`
            : `Created custom voice "${voice.displayName}" (${modelTag})!`,
        'success'
      );
    } catch (err) {
      setDesignVoiceError(err.message || 'Voice design failed.');
      showToast(err.message, 'error');
    } finally {
      setDesigningVoice(false);
    }
  };

  const handleLoadExtendedVoices = async ({ pitch = '', gender = '', search = '' } = {}) => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      showToast(
        settings.uiLang === 'km'
          ? 'សូមដាក់ API Key ជាមុនសិន!'
          : 'Please add your API Key first!',
        'error'
      );
      return;
    }
    setExtendedVoicesError('');
    setLoadingExtendedVoices(true);
    try {
      const list = await listExtendedPrebuiltVoices(settings.apiKey, {
        pitch,
        gender,
        search,
      });
      setExtendedVoices(list);
      if (list.length === 0) {
        setExtendedVoicesError(
          settings.uiLang === 'km'
            ? 'រកមិនឃើញសំឡេងត្រូវនឹងលក្ខខណ្ឌនេះទេ — សាកដាក់ "គ្រប់ Pitch" ឬលុបពាក្យស្វែងរក។'
            : 'No voices matched that filter — try "All Pitch" or clear the search text.'
        );
      }
    } catch (err) {
      setExtendedVoicesError(err.message || 'Could not load extended voices.');
      showToast(err.message, 'error');
    } finally {
      setLoadingExtendedVoices(false);
    }
  };

  // --- Export & Studio Quick Merge Handlers ---

  const collectOrderedVoicedItems = async () => {
    const items = [];
    const scenes = activeProject.scenes || [];
    for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
      const sc = scenes[sIdx];
      const lines = sc.lines || [];
      for (let lIdx = 0; lIdx < lines.length; lIdx++) {
        const ln = lines[lIdx];
        if (!ln.hasAudio) continue;
        const blob = await getAudioBlob(activeProject.id, ln.id);
        if (!blob) continue;
        const isLastLineInScene = lIdx === lines.length - 1;
        const pauseAfterMs = isLastLineInScene ? settings.sceneGapMs : settings.lineGapMs;
        const dur = ln.durationSec || (await getWavDurationSec(blob));
        items.push({
          sceneNumber: sIdx + 1,
          lineIndex: lIdx + 1,
          speaker: ln.speaker,
          text: ln.text,
          durationSec: dur,
          pauseAfterMs,
          blob,
        });
      }
    }
    return items;
  };

  const buildMasterAudio = async (requestedFormat = null) => {
    const fmt = requestedFormat || settings.audioFormat || 'mp3';
    const items = await collectOrderedVoicedItems();
    if (!items.length) {
      showToast('No voiced lines found.', 'error');
      return null;
    }
    const mergedWav = await mergeWavSegments(items);
    const durationSec = await getWavDurationSec(mergedWav);
    const finalBlob = fmt === 'wav' ? mergedWav : await wavBlobToMp3Blob(mergedWav);

    let driveUploaded = false;
    if (settings.googleDriveAutoBackup && driveSession?.accessToken) {
      try {
        const stamp = new Date().toISOString().slice(0, 10);
        const fname = `${sanitizeFilename(activeProject.title)}_master_${stamp}.${fmt}`;
        await uploadFileToDrive(driveSession.accessToken, {
          filename: fname,
          blob: finalBlob,
          mimeType: fmt === 'wav' ? 'audio/wav' : 'audio/mpeg',
          description: `Master ${fmt.toUpperCase()} (${items.length} lines, ${durationSec.toFixed(1)}s)`,
          contentMode: activeProject.contentMode || 'anime',
          projectTitle: activeProject.title,
          isLineClip: false,
          kind: 'master',
        });
        const refreshed = await listDriveFiles(driveSession.accessToken);
        setDriveFiles(refreshed);
        driveUploaded = true;
      } catch {
        // Non-blocking: local master still succeeds
      }
    }

    await recordHistoryEntry({
      kind: 'master',
      projectId: activeProject.id,
      projectTitle: activeProject.title,
      contentMode: activeProject.contentMode || 'anime',
      speaker: `${items.length} lines`,
      text: items
        .slice(0, 2)
        .map((x) => x.text)
        .join(' · '),
      durationSec,
      format: fmt,
      blob: finalBlob,
      driveUploaded,
    });

    return { blob: finalBlob, durationSec, format: fmt, items };
  };

  const handleQuickMergeDownloadInStudio = async () => {
    setQuickMerging(true);
    try {
      const res = await buildMasterAudio(settings.audioFormat || 'mp3');
      if (!res) return;
      const filename = `${sanitizeFilename(activeProject.title)}_master.${res.format}`;
      await saveFileWithFeedback(
        res.blob,
        filename,
        settings.uiLang === 'km' ? '(រក្សាទុកក្នុងប្រវត្តិផងដែរ)' : '(also saved in History)'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setQuickMerging(false);
    }
  };

  const handleDownloadMasterBlob = async (blob, format = 'mp3') => {
    if (!blob) return;
    const filename = `${sanitizeFilename(activeProject.title)}_master.${format}`;
    await saveFileWithFeedback(blob, filename);
  };

  const handleExportZip = async ({ stripTags, includeSpeaker, format }) => {
    try {
      const items = await collectOrderedVoicedItems();
      if (!items.length) {
        showToast('No voiced lines to export.', 'error');
        return;
      }
      const srt = generateSrtContent(items, { stripTags, includeSpeaker });
      const res = await exportLinesAsZip(
        activeProject.title,
        items,
        srt,
        format || 'mp3',
        settings.downloadMode || 'picker'
      );
      if (res?.method !== 'cancelled') {
        showToast(
          settings.uiLang === 'km'
            ? `រក្សាទុក ZIP (${(format || 'mp3').toUpperCase()}) រួចរាល់!`
            : `ZIP (${(format || 'mp3').toUpperCase()}) pack saved!`,
          'success'
        );
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleExportSrt = async (srtOpts) => {
    const items = await collectOrderedVoicedItems();
    if (!items.length) {
      showToast('No voiced lines yet.', 'error');
      return;
    }
    const srt = generateSrtContent(items, srtOpts);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    await saveFileWithFeedback(blob, `${sanitizeFilename(activeProject.title)}.srt`);
  };

  const handleExportProjectJson = async () => {
    const payload = {
      projectTitle: activeProject.title,
      contentMode: activeProject.contentMode,
      genres: activeProject.genres || [],
      languageMode: activeProject.languageMode,
      cast: activeProject.cast,
      scenes: activeProject.scenes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    await saveFileWithFeedback(blob, `${sanitizeFilename(activeProject.title)}.json`);
  };

  const handleBackupEpisodeToDrive = async ({ stripTags, includeSpeaker, format }) => {
    const session = await ensureDriveConnected();
    if (!session) return;
    try {
      const fmt = format || settings.audioFormat || 'mp3';
      const res = await buildMasterAudio(fmt);
      if (!res) return;
      const base = sanitizeFilename(activeProject.title);
      const stamp = new Date().toISOString().slice(0, 10);
      const contentMode = activeProject.contentMode || 'anime';
      const projectTitle = activeProject.title;

      // 1. Upload Master audio into Story Voice Studio / <Category> / <Project Title> /
      const masterRes = await uploadFileToDrive(session.accessToken, {
        filename: `${base}_Master_${stamp}.${res.format}`,
        blob: res.blob,
        mimeType: res.format === 'wav' ? 'audio/wav' : 'audio/mpeg',
        description: `Master ${res.format.toUpperCase()} (${res.items.length} lines, ${res.durationSec.toFixed(1)}s)`,
        contentMode,
        projectTitle,
        isLineClip: false,
        kind: 'master',
      });

      // 2. Upload Subtitles (.srt)
      const srt = generateSrtContent(res.items, { stripTags, includeSpeaker });
      await uploadFileToDrive(session.accessToken, {
        filename: `${base}_${stamp}.srt`,
        blob: new Blob([srt], { type: 'text/plain;charset=utf-8' }),
        mimeType: 'text/plain',
        description: `SRT Subtitles for ${projectTitle}`,
        contentMode,
        projectTitle,
        isLineClip: false,
        kind: 'srt',
      });

      // 3. Upload restorable Project Backup (.json)
      const projPayload = {
        projectTitle,
        contentMode,
        genres: activeProject.genres || [],
        languageMode: activeProject.languageMode,
        cast: activeProject.cast,
        scenes: activeProject.scenes,
      };
      await uploadFileToDrive(session.accessToken, {
        filename: `project_${stamp}.json`,
        blob: new Blob([JSON.stringify(projPayload, null, 2)], { type: 'application/json' }),
        mimeType: 'application/json',
        description: `Restorable project backup for ${projectTitle}`,
        contentMode,
        projectTitle,
        isLineClip: false,
        kind: 'project',
      });

      // 4. Upload every individual voiced line into .../ <Project Title> / Lines /
      for (const item of res.items) {
        const sPad = String(item.sceneNumber).padStart(2, '0');
        const lPad = String(item.lineIndex).padStart(2, '0');
        const spk = sanitizeFilename(item.speaker);
        const lineBlob = fmt === 'wav' ? item.blob : await wavBlobToMp3Blob(item.blob);
        await uploadFileToDrive(session.accessToken, {
          filename: `S${sPad}_L${lPad}_${spk}.${fmt}`,
          blob: lineBlob,
          mimeType: fmt === 'wav' ? 'audio/wav' : 'audio/mpeg',
          description: `${item.speaker}: ${String(item.text || '').slice(0, 120)}`,
          contentMode,
          projectTitle,
          isLineClip: true,
          kind: 'line',
        });
      }

      const refreshed = await listDriveFiles(session.accessToken);
      setDriveFiles(refreshed);
      showToast(
        settings.uiLang === 'km'
          ? `រក្សាទុកចូល "${masterRes.folderPath}" ជោគជ័យ! (Master + ${res.items.length} Lines + SRT + JSON)`
          : `Saved to "${masterRes.folderPath}" (Master + ${res.items.length} Lines + SRT + JSON)!`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // --- History & Drive Action Handlers ---

  const handlePlayHistoryItem = async (item) => {
    if (playingHistoryId === item.id) {
      stopAudioPlayback();
      return;
    }
    const blob = await getHistoryBlob(item.id);
    if (!blob) {
      showToast('Local audio file no longer in cache.', 'error');
      return;
    }
    playBlob(blob, { historyId: item.id });
  };

  const handleDownloadHistoryItem = async (item) => {
    const blob = await getHistoryBlob(item.id);
    if (!blob) {
      showToast('Local audio file no longer in cache.', 'error');
      return;
    }
    const fmt = (item.format || 'mp3').toLowerCase();
    const base = sanitizeFilename(
      item.kind === 'master' ? `${item.projectTitle}_master` : `${item.projectTitle}_${item.speaker}`
    );
    await saveFileWithFeedback(blob, `${base}.${fmt}`);
  };

  const handleUploadHistoryToDrive = async (item) => {
    const session = await ensureDriveConnected();
    if (!session) return;
    setUploadingHistoryId(item.id);
    try {
      const blob = await getHistoryBlob(item.id);
      if (!blob) {
        showToast('Audio not found in phone cache.', 'error');
        return;
      }
      const fmt = (item.format || 'mp3').toLowerCase();
      const base = sanitizeFilename(
        item.kind === 'master' ? `${item.projectTitle}_master` : `${item.projectTitle}_${item.speaker}`
      );
      const uploaded = await uploadFileToDrive(session.accessToken, {
        filename: `${base}.${fmt}`,
        blob,
        mimeType: fmt === 'wav' ? 'audio/wav' : 'audio/mpeg',
        description: `${item.projectTitle} — ${item.speaker || 'Master'}`,
        contentMode: item.contentMode || activeProject.contentMode || 'anime',
        projectTitle: item.projectTitle || activeProject.title,
        isLineClip: item.kind === 'line',
        kind: item.kind === 'master' ? 'master' : 'line',
      });
      setHistoryItems((prev) =>
        prev.map((h) => (h.id === item.id ? { ...h, driveUploaded: true } : h))
      );
      const refreshed = await listDriveFiles(session.accessToken);
      setDriveFiles(refreshed);
      showToast(
        settings.uiLang === 'km'
          ? `ផ្ញើចូល "${uploaded.folderPath}" ជោគជ័យ!`
          : `Uploaded to "${uploaded.folderPath}"!`,
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUploadingHistoryId(null);
    }
  };

  const handleDeleteHistoryItem = async (id) => {
    if (playingHistoryId === id) stopAudioPlayback();
    await deleteHistoryBlob(id);
    setHistoryItems((prev) => prev.filter((h) => h.id !== id));
  };

  const handleClearHistory = async () => {
    stopAudioPlayback();
    await clearAllHistoryBlobs();
    setHistoryItems([]);
    showToast(settings.uiLang === 'km' ? 'បានសម្អាតប្រវត្តិក្នុងទូរស័ព្ទ!' : 'Local history cleared!', 'info');
  };

  const handlePlayDriveFile = async (file) => {
    const key = `drive::${file.id}`;
    if (playingHistoryId === key) {
      stopAudioPlayback();
      return;
    }
    const session = await ensureDriveConnected();
    if (!session) return;
    try {
      const blob = await downloadDriveFileBlob(session.accessToken, file.id);
      playBlob(blob, { historyId: key });
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDownloadDriveFile = async (file) => {
    const session = await ensureDriveConnected();
    if (!session) return;
    try {
      const blob = await downloadDriveFileBlob(session.accessToken, file.id);
      await saveFileWithFeedback(blob, file.name || 'drive_audio.mp3');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRestoreDriveProject = async (file) => {
    const session = await ensureDriveConnected();
    if (!session) return;
    try {
      const blob = await downloadDriveFileBlob(session.accessToken, file.id);
      const text = await blob.text();
      const parsed = JSON.parse(text);
      const extracted = extractScenesFromJson(parsed, voiceVault);
      const restored = {
        ...createEmptyProject(extracted.projectTitle || file.name.replace(/\.json$/i, '')),
        contentMode: extracted.contentMode || 'anime',
        genres: Array.isArray(parsed?.genres) ? parsed.genres : [],
        cast: extracted.cast,
        scenes: extracted.scenes,
      };
      setProjects((prev) => [restored, ...prev]);
      setActiveProjectId(restored.id);
      setActiveTab('studio');
      showToast(
        settings.uiLang === 'km' ? 'ទាញគម្រោងពី Google Drive ជោគជ័យ!' : 'Restored project from Google Drive!',
        'success'
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteDriveFile = async (file) => {
    const session = await ensureDriveConnected();
    if (!session) return;
    try {
      await deleteDriveFile(session.accessToken, file.id);
      setDriveFiles((prev) => prev.filter((f) => f.id !== file.id));
      showToast('Deleted from Google Drive.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // --- Project Management ---

  const handleCreateProject = () => {
    const proj = createEmptyProject(`Story ${projects.length + 1}`);
    setProjects((prev) => [proj, ...prev]);
    setActiveProjectId(proj.id);
    setActiveTab('import');
  };

  const handleDeleteProject = async (id) => {
    if (projects.length <= 1) return;
    await deleteProjectAudios(id);
    const remaining = projects.filter((p) => p.id !== id);
    setProjects(remaining);
    if (activeProjectId === id) {
      setActiveProjectId(remaining[0].id);
    }
  };

  const handleRenameProject = (id, title) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, title } : p)));
  };

  const handleOpenProjectFromHistory = (projId) => {
    if (projects.some((p) => p.id === projId)) {
      stopAudioPlayback();
      setActiveProjectId(projId);
      setActiveTab('studio');
    } else {
      showToast('That project was deleted from local projects.', 'error');
    }
  };

  const allLines = (activeProject?.scenes || []).flatMap((s) => s.lines || []);
  const voicedCount = allLines.filter((l) => l.hasAudio).length;
  const castCount = Object.keys(activeProject?.cast || {}).length;

  return (
    <div className="app-shell">
      <TopBar
        lang={settings.uiLang}
        onToggleLang={() =>
          updateSettings({ uiLang: settings.uiLang === 'km' ? 'en' : 'km' })
        }
        projectTitle={activeProject?.title || 'Story Voice Studio'}
        hasApiKey={Boolean(settings.apiKey?.trim())}
        onOpenProjects={() => setShowProjects(true)}
        onOpenSettings={() => setShowSettings(true)}
      />

      <main className="main-content">
        {activeTab === 'import' && (
          <ImportTab
            lang={settings.uiLang}
            rawScript={activeProject.rawScript || ''}
            onChangeRawScript={handleChangeRawScript}
            onDocxUploaded={handleDocxUploaded}
            contentMode={activeProject.contentMode || 'anime'}
            onChangeContentMode={(val) => updateActiveProject({ contentMode: val })}
            genres={activeProject.genres || []}
            onChangeGenres={(val) => updateActiveProject({ genres: val })}
            languageMode={activeProject.languageMode || 'auto'}
            onChangeLanguageMode={(val) => updateActiveProject({ languageMode: val })}
            ttsModel={settings.defaultModel}
            onChangeTtsModel={(val) => updateSettings({ defaultModel: val })}
            narratorGender={settings.preferredNarratorGender || 'male'}
            onChangeNarratorGender={(val) => updateSettings({ preferredNarratorGender: val })}
            narratorAge={settings.preferredNarratorAge || 'adult'}
            onChangeNarratorAge={(val) => updateSettings({ preferredNarratorAge: val })}
            onGoToCast={() => setActiveTab('cast')}
            quotaSaver={Boolean(settings.quotaSaver)}
            onChangeQuotaSaver={(val) => updateSettings({ quotaSaver: val })}
            directorError={directorError}
            isDirecting={isDirecting}
            hasApiKey={Boolean(settings.apiKey?.trim())}
            onOpenSettings={() => setShowSettings(true)}
            onCopyPromptForGeminiPro={handleCopyPromptForGeminiPro}
            onPasteGeminiProJson={handlePasteGeminiProJson}
            onRunAiDirector={handleRunAiDirector}
            onImportJsonInstant={handleImportJsonInstant}
            onQuickSplitOffline={handleQuickSplitOffline}
          />
        )}

        {activeTab === 'studio' && (
          <StudioTab
            lang={settings.uiLang}
            project={activeProject}
            customStudioVoices={[...customStudioVoices, ...extendedVoices]}
            ttsModel={settings.defaultModel}
            audioFormat={settings.audioFormat || 'mp3'}
            studioError={studioError}
            onClearStudioError={() => setStudioError('')}
            onChangeTtsModel={(val) => updateSettings({ defaultModel: val })}
            onUpdateSpeakerVoice={handleUpdateSpeakerVoice}
            playingLineId={playingLineId}
            generatingLineIds={generatingLineIds}
            batchProgress={batchProgress}
            quickMerging={quickMerging}
            onPlayLine={handlePlayLine}
            onGenerateLine={(sceneId, line) => synthesizeSingleLine(sceneId, line, { autoPlay: true })}
            onDownloadLine={handleDownloadLine}
            onQuickMergeDownload={handleQuickMergeDownloadInStudio}
            onBatchGenerate={handleBatchGenerate}
            onStopBatch={() => {
              stopBatchRef.current = true;
            }}
            onUpdateLine={handleUpdateLine}
            onAddLine={handleAddLine}
            onDeleteLine={handleDeleteLine}
            onMoveLine={handleMoveLine}
            onAddScene={handleAddScene}
            onUpdateSceneTitle={handleUpdateSceneTitle}
            onDeleteScene={handleDeleteScene}
            onGoToImport={() => setActiveTab('import')}
          />
        )}

        {activeTab === 'cast' && (
          <CastTab
            lang={settings.uiLang}
            project={activeProject}
            voiceVault={voiceVault}
            customStudioVoices={customStudioVoices}
            extendedVoices={extendedVoices}
            loadingExtendedVoices={loadingExtendedVoices}
            extendedVoicesError={extendedVoicesError}
            testingVoiceId={testingVoiceId}
            syncingVoices={syncingVoices}
            designingVoice={designingVoice}
            designVoiceError={designVoiceError}
            onUpdateSpeakerVoice={handleUpdateSpeakerVoice}
            onAddSpeaker={handleAddSpeaker}
            onMergeSpeaker={handleMergeSpeaker}
            onTestVoice={handleTestVoice}
            onSaveToVault={handleSaveToVault}
            onRemoveFromVault={handleRemoveFromVault}
            onSyncStudioVoices={handleSyncStudioVoices}
            onDesignVoice={handleDesignVoice}
            onLoadExtendedVoices={handleLoadExtendedVoices}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            lang={settings.uiLang}
            historyItems={historyItems}
            playingHistoryId={playingHistoryId}
            driveSession={driveSession}
            driveFiles={driveFiles}
            loadingDrive={loadingDrive}
            uploadingHistoryId={uploadingHistoryId}
            hasDriveClientId={Boolean(settings.googleDriveClientId?.trim())}
            onPlayHistoryItem={handlePlayHistoryItem}
            onDownloadHistoryItem={handleDownloadHistoryItem}
            onUploadHistoryToDrive={handleUploadHistoryToDrive}
            onDeleteHistoryItem={handleDeleteHistoryItem}
            onClearHistory={handleClearHistory}
            onOpenProject={handleOpenProjectFromHistory}
            onConnectDrive={() => ensureDriveConnected()}
            onRefreshDrive={handleRefreshDrive}
            onPlayDriveFile={handlePlayDriveFile}
            onDownloadDriveFile={handleDownloadDriveFile}
            onRestoreDriveProject={handleRestoreDriveProject}
            onDeleteDriveFile={handleDeleteDriveFile}
            onOpenSettings={() => setShowSettings(true)}
          />
        )}

        {activeTab === 'export' && (
          <ExportTab
            lang={settings.uiLang}
            project={activeProject}
            settings={settings}
            driveConnected={Boolean(driveSession?.accessToken)}
            onUpdateSettings={updateSettings}
            onBuildMasterAudio={buildMasterAudio}
            onDownloadMasterBlob={handleDownloadMasterBlob}
            onExportZip={handleExportZip}
            onExportSrt={handleExportSrt}
            onExportProjectJson={handleExportProjectJson}
            onBackupEpisodeToDrive={handleBackupEpisodeToDrive}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        lang={settings.uiLang}
        lineCount={allLines.length}
        voicedCount={voicedCount}
        castCount={castCount}
        historyCount={historyItems.length}
      />

      {showSettings && (
        <SettingsModal
          lang={settings.uiLang}
          settings={settings}
          driveSession={driveSession}
          onUpdateSettings={(patch) => {
            updateSettings(patch);
            if ('apiKey' in patch) {
              showToast(
                settings.uiLang === 'km' ? 'បានរក្សាទុកការកំណត់!' : 'Settings saved!',
                'success'
              );
            }
          }}
          onConnectDrive={(cid) => ensureDriveConnected(cid)}
          onDisconnectDrive={() => {
            setDriveSession(null);
            setDriveFiles([]);
            showToast('Disconnected Google Drive.', 'info');
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showProjects && (
        <ProjectsModal
          lang={settings.uiLang}
          projects={projects}
          activeProjectId={activeProject.id}
          onSelectProject={(id) => {
            stopAudioPlayback();
            setActiveProjectId(id);
          }}
          onCreateProject={handleCreateProject}
          onDeleteProject={handleDeleteProject}
          onRenameProject={handleRenameProject}
          onClose={() => setShowProjects(false)}
        />
      )}

      {toast && (
        <div className={`toast ${toast.type}`} role="status" aria-live="polite">
          {toast.message}
        </div>
      )}
    </div>
  );
}
