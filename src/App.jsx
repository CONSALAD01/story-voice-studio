import { useState, useEffect, useRef, useMemo } from 'react';
import TopBar from './components/TopBar';
import BottomNav from './components/BottomNav';
import ImportTab from './components/ImportTab';
import StudioTab from './components/StudioTab';
import CastTab from './components/CastTab';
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
  saveAudioBlob,
  getAudioBlob,
  deleteAudioBlob,
  deleteProjectAudios,
} from './services/storage';
import {
  directScriptWithAI,
  synthesizeLine,
  listCustomStudioVoices,
} from './services/geminiClient';
import {
  extractScenesFromJson,
  quickSplitRawScript,
  makeId,
} from './services/scriptParser';
import {
  mergeWavSegments,
  generateSrtContent,
  downloadBlob,
  exportLinesAsZip,
  sanitizeFilename,
  getWavDurationSec,
} from './services/wavUtils';

function createEmptyProject(title = 'Untitled Story') {
  return {
    id: makeId('proj'),
    title,
    contentMode: 'anime',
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
  const [generatingLineIds, setGeneratingLineIds] = useState(() => new Set());
  const [batchProgress, setBatchProgress] = useState(null);
  const [playingLineId, setPlayingLineId] = useState(null);
  const [testingVoiceId, setTestingVoiceId] = useState(null);
  const [customStudioVoices, setCustomStudioVoices] = useState([]);
  const [syncingVoices, setSyncingVoices] = useState(false);
  const [toast, setToast] = useState(null);

  const audioRef = useRef(null);
  const activeAudioUrlRef = useRef(null);
  const stopBatchRef = useRef(false);
  const toastTimerRef = useRef(null);

  // Ensure activeProject always resolves to an existing project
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
    toastTimerRef.current = setTimeout(() => setToast(null), 3800);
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
  };

  const playBlob = (blob, idForState = null) => {
    stopAudioPlayback();
    const url = URL.createObjectURL(blob);
    activeAudioUrlRef.current = url;
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingLineId(idForState);
    audio.onended = () => {
      setPlayingLineId(null);
    };
    audio.onerror = () => {
      setPlayingLineId(null);
      showToast('Could not play audio clip.', 'error');
    };
    audio.play().catch(() => {
      setPlayingLineId(null);
    });
  };

  // --- Import Handlers ---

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

    setIsDirecting(true);
    try {
      const result = await directScriptWithAI({
        apiKey: settings.apiKey,
        rawInput: activeProject.rawScript,
        contentMode: activeProject.contentMode,
        languageMode: activeProject.languageMode,
        voiceVault,
      });

      await deleteProjectAudios(activeProject.id);
      updateActiveProject({
        title: result.projectTitle || activeProject.title,
        cast: result.cast,
        scenes: result.scenes,
      });
      setActiveTab('studio');
      const total = result.scenes.reduce((acc, s) => acc + s.lines.length, 0);
      showToast(
        settings.uiLang === 'km'
          ? `រួចរាល់! បំបែកបាន ${result.scenes.length} Scene (${total} ជួរ)`
          : `Directed ${result.scenes.length} scenes (${total} lines)!`,
        'success'
      );
    } catch (err) {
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
    await deleteProjectAudios(activeProject.id);
    updateActiveProject({
      title: extracted.projectTitle || activeProject.title,
      contentMode: extracted.contentMode || activeProject.contentMode,
      cast: extracted.cast,
      scenes: extracted.scenes,
    });
    setActiveTab('studio');
    const total = extracted.scenes.reduce((acc, s) => acc + s.lines.length, 0);
    showToast(
      settings.uiLang === 'km'
        ? `ទាញចូល JSON ជោគជ័យ (${extracted.scenes.length} Scene, ${total} ជួរ)!`
        : `Imported JSON (${extracted.scenes.length} scenes, ${total} lines)!`,
      'success'
    );
  };

  const handleQuickSplitOffline = async () => {
    const extracted = quickSplitRawScript(activeProject.rawScript, voiceVault);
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
    showToast(
      settings.uiLang === 'km' ? 'បំបែក Script រួចរាល់!' : 'Script split into scenes!',
      'success'
    );
  };

  // --- Studio Line Synthesis & Editing ---

  const synthesizeSingleLine = async (sceneId, line, { autoPlay = false } = {}) => {
    if (!settings.apiKey.trim()) {
      setShowSettings(true);
      showToast(
        settings.uiLang === 'km'
          ? 'សូមដាក់ API Key ជាមុនសិន!'
          : 'Please add your API Key first!',
        'error'
      );
      return false;
    }

    const voiceId = activeProject.cast?.[line.speaker]?.voice || 'Kore';

    setGeneratingLineIds((prev) => new Set(prev).add(line.id));
    try {
      const { blob, durationSec } = await synthesizeLine({
        apiKey: settings.apiKey,
        model: settings.defaultModel,
        text: line.text,
        voice: voiceId,
        style: line.style,
      });

      await saveAudioBlob(activeProject.id, line.id, blob);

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
        playBlob(blob, line.id);
      }
      return true;
    } catch (err) {
      showToast(err.message, 'error');
      return false;
    } finally {
      setGeneratingLineIds((prev) => {
        const next = new Set(prev);
        next.delete(line.id);
        return next;
      });
    }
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
    setBatchProgress({ done: 0, total: queue.length });

    let succeeded = 0;
    for (let i = 0; i < queue.length; i++) {
      if (stopBatchRef.current) break;
      const ok = await synthesizeSingleLine(queue[i].sceneId, queue[i].line, { autoPlay: false });
      if (ok) succeeded++;
      setBatchProgress({ done: i + 1, total: queue.length });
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
    playBlob(blob, lineId);
  };

  const handleDownloadLine = async (sceneNumber, lineNumber, line) => {
    const blob = await getAudioBlob(activeProject.id, line.id);
    if (!blob) {
      showToast('Generate this line first.', 'error');
      return;
    }
    const sPad = String(sceneNumber).padStart(2, '0');
    const lPad = String(lineNumber).padStart(2, '0');
    const spk = sanitizeFilename(line.speaker);
    downloadBlob(blob, `S${sPad}_L${lPad}_${spk}.wav`);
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
      });
      playBlob(blob, null);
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

  // --- Export Handlers ---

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

  const handleBuildMasterWav = async () => {
    try {
      const items = await collectOrderedVoicedItems();
      if (!items.length) {
        showToast('No voiced lines found.', 'error');
        return null;
      }
      const blob = await mergeWavSegments(items);
      const durationSec = await getWavDurationSec(blob);
      showToast(
        settings.uiLang === 'km' ? 'ផ្គុំសំឡេងរួមជោគជ័យ!' : 'Master audio combined!',
        'success'
      );
      return { blob, durationSec };
    } catch (err) {
      showToast(err.message, 'error');
      return null;
    }
  };

  const handleExportZip = async (srtOpts) => {
    try {
      const items = await collectOrderedVoicedItems();
      if (!items.length) {
        showToast('No voiced lines to export.', 'error');
        return;
      }
      const srt = generateSrtContent(items, srtOpts);
      await exportLinesAsZip(activeProject.title, items, srt);
      showToast('ZIP audio pack downloaded!', 'success');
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
    downloadBlob(blob, `${sanitizeFilename(activeProject.title)}.srt`);
    showToast('SRT subtitles downloaded!', 'success');
  };

  const handleExportProjectJson = () => {
    const payload = {
      projectTitle: activeProject.title,
      contentMode: activeProject.contentMode,
      languageMode: activeProject.languageMode,
      cast: activeProject.cast,
      scenes: activeProject.scenes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${sanitizeFilename(activeProject.title)}.json`);
    showToast('Project backup saved!', 'success');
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

  const allLines = (activeProject?.scenes || []).flatMap((s) => s.lines || []);
  const voicedCount = allLines.filter((l) => l.hasAudio).length;
  const castCount = Object.keys(activeProject?.cast || {}).length;

  return (
    <div className="app-shell">
      <TopBar
        lang={settings.uiLang}
        onToggleLang={() =>
          setSettings((prev) => ({ ...prev, uiLang: prev.uiLang === 'km' ? 'en' : 'km' }))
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
            onChangeRawScript={(val) => updateActiveProject({ rawScript: val })}
            contentMode={activeProject.contentMode || 'anime'}
            onChangeContentMode={(val) => updateActiveProject({ contentMode: val })}
            languageMode={activeProject.languageMode || 'auto'}
            onChangeLanguageMode={(val) => updateActiveProject({ languageMode: val })}
            ttsModel={settings.defaultModel}
            onChangeTtsModel={(val) => setSettings((prev) => ({ ...prev, defaultModel: val }))}
            isDirecting={isDirecting}
            hasApiKey={Boolean(settings.apiKey?.trim())}
            onOpenSettings={() => setShowSettings(true)}
            onRunAiDirector={handleRunAiDirector}
            onImportJsonInstant={handleImportJsonInstant}
            onQuickSplitOffline={handleQuickSplitOffline}
          />
        )}

        {activeTab === 'studio' && (
          <StudioTab
            lang={settings.uiLang}
            project={activeProject}
            ttsModel={settings.defaultModel}
            onChangeTtsModel={(val) => setSettings((prev) => ({ ...prev, defaultModel: val }))}
            playingLineId={playingLineId}
            generatingLineIds={generatingLineIds}
            batchProgress={batchProgress}
            onPlayLine={handlePlayLine}
            onGenerateLine={(sceneId, line) => synthesizeSingleLine(sceneId, line, { autoPlay: true })}
            onDownloadLine={handleDownloadLine}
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
            testingVoiceId={testingVoiceId}
            syncingVoices={syncingVoices}
            onUpdateSpeakerVoice={handleUpdateSpeakerVoice}
            onAddSpeaker={handleAddSpeaker}
            onTestVoice={handleTestVoice}
            onSaveToVault={handleSaveToVault}
            onRemoveFromVault={handleRemoveFromVault}
            onSyncStudioVoices={handleSyncStudioVoices}
          />
        )}

        {activeTab === 'export' && (
          <ExportTab
            lang={settings.uiLang}
            project={activeProject}
            settings={settings}
            onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
            onBuildMasterWav={handleBuildMasterWav}
            onExportZip={handleExportZip}
            onExportSrt={handleExportSrt}
            onExportProjectJson={handleExportProjectJson}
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
      />

      {showSettings && (
        <SettingsModal
          lang={settings.uiLang}
          apiKey={settings.apiKey}
          onSaveApiKey={(key) => {
            setSettings((prev) => ({ ...prev, apiKey: key }));
            showToast(
              settings.uiLang === 'km' ? 'បានរក្សាទុក API Key!' : 'API Key saved!',
              'success'
            );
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
