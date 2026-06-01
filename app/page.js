'use client';

import { useState, useEffect, useRef } from 'react';

const createUniqueId = () => {
  return Date.now().toString() + '_' + Math.random().toString(36).substring(2, 9);
};

export default function Home() {
  // Config & Env states
  const [envStatus, setEnvStatus] = useState({
    hasGeminiKey: false,
    hasDashscopeKey: false,
    hasGoogleClient: false,
  });

  // Tab Navigation State (creator | storyboard | history)
  const [activeTab, setActiveTab] = useState('creator');

  // Scene Creator States (Unified)
  const [duration, setDuration] = useState(5); // Video target length in seconds
  const [batchItems, setBatchItems] = useState([]);
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [activeRecordingBatchId, setActiveRecordingBatchId] = useState(null);
  const activeRecordingBatchIdRef = useRef(null);

  const updateActiveRecordingBatchId = (val) => {
    activeRecordingBatchIdRef.current = val;
    setActiveRecordingBatchId(val);
  };

  // Audio states
  const [isRecording, setIsRecording] = useState(false);

  // Storyboard / Collection States
  const [scenesList, setScenesList] = useState([]);
  const [bgm, setBgm] = useState('none');
  const [storyTitle, setStoryTitle] = useState('My Magic Storybook');
  const [storyDescription, setStoryDescription] = useState('A wonderful story created with AI magic.');
  const [isMerging, setIsMerging] = useState(false);
  const [mergedVideo, setMergedVideo] = useState('');

  // Helper to play an audio blob client-side
  const playAudioBlob = (blob) => {
    if (!blob) return;
    try {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.play();
    } catch (e) {
      console.error("Failed to play audio:", e);
    }
  };

  // History Gallery States
  const [historyList, setHistoryList] = useState([]);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);

  // YouTube states
  const [youtubeSuccess, setYoutubeSuccess] = useState(false);
  const [youtubeVideoId, setYoutubeVideoId] = useState('');
  const [youtubeError, setYoutubeError] = useState('');

  // Google Drive states
  const [driveSuccess, setDriveSuccess] = useState(false);
  const [driveLink, setDriveLink] = useState('');
  const [driveError, setDriveError] = useState('');

  // History picker modal (used in Storyboard tab)
  const [showHistoryPicker, setShowHistoryPicker] = useState(false);

  // Refs for recording
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  // Load Env & Check YouTube Redirect parameters & Load History
  useEffect(() => {
    // Request notification permission
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission();
      }
    }

    // Load History and Scenes from Server with localStorage fallback/migration
    fetch('/api/history?t=' + Date.now())
      .then(res => res.json())
      .then(serverData => {
        let finalScenes = serverData.scenes || [];
        let finalHistory = serverData.history || [];

        // If server data is empty, try migrating from legacy localStorage
        if (finalScenes.length === 0 && finalHistory.length === 0) {
          const localScenes = localStorage.getItem('magic_storybook_scenes');
          const localHistory = localStorage.getItem('magic_storybook_history');
          let migrated = false;

          if (localScenes) {
            try {
              finalScenes = JSON.parse(localScenes);
              migrated = true;
            } catch (e) {
              console.error(e);
            }
          }
          if (localHistory) {
            try {
              finalHistory = JSON.parse(localHistory);
              migrated = true;
            } catch (e) {
              console.error(e);
            }
          }

          if (migrated) {
            console.log("Migrating legacy localStorage history to server...");
            fetch('/api/history', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ scenes: finalScenes, history: finalHistory })
            }).catch(err => console.error("Migration to server failed:", err));
          }
        }

        setTimeout(() => {
          setScenesList(finalScenes);
          setHistoryList(finalHistory);
        }, 0);
      })
      .catch(err => {
        console.error("Failed to load history from server, falling back to localStorage:", err);
        // Fallback
        const localScenes = localStorage.getItem('magic_storybook_scenes');
        const localHistory = localStorage.getItem('magic_storybook_history');
        if (localScenes) {
          try {
            const parsed = JSON.parse(localScenes);
            setTimeout(() => setScenesList(parsed), 0);
          } catch (e) {
            console.error(e);
          }
        }
        if (localHistory) {
          try {
            const parsed = JSON.parse(localHistory);
            setTimeout(() => setHistoryList(parsed), 0);
          } catch (e) {
            console.error(e);
          }
        }
      });

    // Check env values (with cache buster)
    fetch('/api/env-check?t=' + Date.now())
      .then(res => res.json())
      .then(data => setEnvStatus(data))
      .catch(err => console.error(err));

    // Handle OAuth Callback Parameters
    const params = new URLSearchParams(window.location.search);
    if (params.get('youtubeSuccess') === 'true') {
      const yid = params.get('youtubeVideoId');
      setTimeout(() => {
        setYoutubeSuccess(true);
        setYoutubeVideoId(yid);
      }, 0);
      window.history.replaceState({}, document.title, "/");
    } else if (params.get('youtubeError')) {
      const yerr = params.get('youtubeError');
      setTimeout(() => {
        setYoutubeError(yerr);
      }, 0);
      window.history.replaceState({}, document.title, "/");
    } else if (params.get('driveSuccess') === 'true') {
      const dlink = params.get('driveLink');
      setTimeout(() => {
        setDriveSuccess(true);
        if (dlink) setDriveLink(dlink);
      }, 0);
      window.history.replaceState({}, document.title, "/");
    } else if (params.get('driveError')) {
      const derr = params.get('driveError');
      setTimeout(() => {
        setDriveError(derr);
      }, 0);
      window.history.replaceState({}, document.title, "/");
    }
  }, []);

  // Sync Scenes to LocalStorage and Server
  const saveScenes = (newList) => {
    setScenesList(newList);
    localStorage.setItem('magic_storybook_scenes', JSON.stringify(newList));
    fetch('/api/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenes: newList, history: historyList })
    }).catch(err => console.error("Failed to save scenes to server:", err));
  };

  // Sync History to LocalStorage and Server
  const saveHistory = (newList) => {
    setHistoryList(newList);
    localStorage.setItem('magic_storybook_history', JSON.stringify(newList));
    fetch('/api/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scenes: scenesList, history: newList })
    }).catch(err => console.error("Failed to save history to server:", err));
  };

  const playMagicChime = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.12);
        gain.gain.setValueAtTime(0.15, ctx.currentTime + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.12 + 0.4);
        osc.start(ctx.currentTime + idx * 0.12);
        osc.stop(ctx.currentTime + idx * 0.12 + 0.5);
      });
    } catch (e) {
      console.warn("Sound synthesis failed:", e);
    }
  };

  const triggerNotification = (title, body) => {
    playMagicChime();
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: '🐱' });
    }
  };

  // startRecording
  const startRecording = async (batchId = null) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      updateActiveRecordingBatchId(batchId);

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        const audioUrl = URL.createObjectURL(audioBlob);
        const audioObj = new Audio(audioUrl);
        audioObj.addEventListener('loadedmetadata', () => {
          const dur = audioObj.duration;
          if (activeRecordingBatchIdRef.current) {
            const bId = activeRecordingBatchIdRef.current;
            setBatchItems(prev => prev.map(item => 
              item.id === bId ? { ...item, audioBlob, audioDuration: dur } : item
            ));
            updateActiveRecordingBatchId(null);
          }
        });
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (err) {
      alert("Unable to open microphone. Please check permissions: " + err.message);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }
  };

  // Delete Scene from Timeline
  const deleteScene = (id) => {
    const newList = scenesList.filter(s => s.id !== id);
    saveScenes(newList);
  };

  // Add Item from History to Timeline
  const handleAddHistoryItemToTimeline = (item) => {
    const newScene = {
      id: createUniqueId(),
      videoUrl: item.videoUrl,
      thumbnail: item.thumbnail,
      prompt: item.prompt,
      duration: item.duration
    };
    const newList = [...scenesList, newScene];
    saveScenes(newList);
    alert("🎉 Added scene to storyboard!");
  };

  // Delete Item from History
  const deleteHistoryItem = (id) => {
    const newList = historyList.filter(item => item.id !== id);
    saveHistory(newList);
  };

  // Batch Creator Functions
  const handleBatchImageChange = (e) => {
    const files = Array.from(e.target.files);
    const newItems = files.map((file, idx) => ({
      id: createUniqueId() + '_' + idx,
      file,
      previewUrl: URL.createObjectURL(file),
      prompt: '',
      audioBlob: null,
      audioDuration: 0,
      status: 'pending',
      progressText: '',
      videoUrl: ''
    }));
    setBatchItems([...batchItems, ...newItems]);
  };

  const updateBatchItemPrompt = (id, text) => {
    setBatchItems(prev => prev.map(item => item.id === id ? { ...item, prompt: text } : item));
  };

  const removeBatchItem = (id) => {
    setBatchItems(prev => prev.filter(item => item.id !== id));
  };

  const handleBatchGenerate = async () => {
    if (batchItems.length === 0) {
      alert("Please upload at least one drawing first!");
      return;
    }
    const pendingItems = batchItems.filter(item => item.status !== 'completed');
    if (pendingItems.length === 0) {
      alert("All uploaded drawings have already been generated!");
      return;
    }

    setIsGeneratingBatch(true);

    try {
      for (const item of pendingItems) {
        // 1. Update status to enhancing
        setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'enhancing', progressText: 'Enhancing prompt with AI...' } : b));
        
        let finalPrompt = item.prompt || "Cute story drawing, fairytale style";
        try {
          const formData = new FormData();
          formData.append("prompt", finalPrompt);
          formData.append("image", item.file);

          const res = await fetch("/api/enhance-prompt", {
            method: "POST",
            body: formData,
          });
          const data = await res.json();
          if (res.ok && data.enhancedPrompt) {
            finalPrompt = data.enhancedPrompt;
          }
        } catch (err) {
          console.warn("Prompt enhancement failed for batch item:", err);
        }

        // 2. Submit task to Alibaba DashScope
        setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'generating', progressText: 'Submitting video task...' } : b));

        const videoForm = new FormData();
        videoForm.append("image", item.file);
        videoForm.append("prompt", finalPrompt);
        videoForm.append("duration", duration);

        const videoRes = await fetch("/api/generate-video", {
          method: "POST",
          body: videoForm,
        });

        const videoData = await videoRes.json();
        if (!videoRes.ok) {
          setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'failed', progressText: videoData.error || "Submission failed" } : b));
          continue; // skip to next item
        }

        const taskId = videoData.taskId;
        let rawVideoUrl = "";
        let elapsed = 0;
        const pollInterval = 10000;
        let isSuccess = false;

        setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'polling', progressText: 'Waiting: 0s...' } : b));

        // Polling loop
        while (true) {
          await new Promise(resolve => setTimeout(resolve, pollInterval));
          elapsed += pollInterval / 1000;

          setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, progressText: `Waiting: ${elapsed}s...` } : b));

          try {
            const statusRes = await fetch(`/api/generate-video?taskId=${taskId}`);
            const statusData = await statusRes.json();

            if (statusData.status === "SUCCEEDED") {
              rawVideoUrl = statusData.videoUrl;
              isSuccess = true;
              break;
            } else if (statusData.status === "FAILED") {
              setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'failed', progressText: statusData.error || "Video generation failed" } : b));
              break;
            } else if (elapsed > 450) {
              setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'failed', progressText: "Timeout" } : b));
              break;
            }
          } catch (pollErr) {
            console.error("Poll status error:", pollErr);
          }
        }

        if (!isSuccess) continue;

        // 3. Merge audio
        setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'merging', progressText: 'Merging voiceover...' } : b));

        const mergeForm = new FormData();
        mergeForm.append("videoUrl", rawVideoUrl);
        if (item.audioBlob) {
          mergeForm.append("audio", item.audioBlob, "recording.wav");
        }

        const mergeRes = await fetch("/api/merge-scene-audio", {
          method: "POST",
          body: mergeForm,
        });

        const mergeData = await mergeRes.json();
        if (!mergeRes.ok) {
          setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'failed', progressText: mergeData.error || "Audio merge failed" } : b));
          continue;
        }

        const finalVideoUrl = mergeData.videoUrl;

        // Mark as completed
        setBatchItems(prev => prev.map(b => b.id === item.id ? { ...b, status: 'completed', videoUrl: finalVideoUrl, progressText: 'Completed!', previewUrl: videoData.imageUrl || b.previewUrl } : b));

        // 4. Save to timeline and history
        const newScene = {
          id: createUniqueId(),
          videoUrl: finalVideoUrl,
          thumbnail: videoData.imageUrl || item.previewUrl,
          prompt: item.prompt || "Untitled Scene",
          duration: duration
        };

        let updatedScenes = [];
        setScenesList(prevScenes => {
          const updated = [...prevScenes, newScene];
          updatedScenes = updated;
          localStorage.setItem('magic_storybook_scenes', JSON.stringify(updated));
          return updated;
        });

        setHistoryList(prevHistory => {
          const updated = [newScene, ...prevHistory];
          localStorage.setItem('magic_storybook_history', JSON.stringify(updated));
          
          // Save both to server in a single request to avoid race conditions
          fetch('/api/history', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ scenes: updatedScenes, history: updated })
          }).catch(err => console.error("Failed to save batch generation to server:", err));
          
          return updated;
        });
      }

      triggerNotification("🎉 Storybook Scenes Created!", "All drawings have been generated into videos and added to your Storyboard!");
      alert("🎉 All videos generated successfully and added to your Storyboard!");
    } catch (e) {
      console.error(e);
      triggerNotification("😢 Magic failed...", `An error occurred during generation: ${e.message}`);
      alert("An error occurred during generation: " + e.message);
    } finally {
      setIsGeneratingBatch(false);
    }
  };

  // Reorder Scenes (Move left/right)
  const moveScene = (index, direction) => {
    const newList = [...scenesList];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= scenesList.length) return;
    
    // Swap
    const temp = newList[index];
    newList[index] = newList[targetIndex];
    newList[targetIndex] = temp;
    saveScenes(newList);
  };

  // Merge entire timeline to complete story
  const mergeStoryboard = async () => {
    if (scenesList.length === 0) {
      alert("Your storyboard is empty! Please create or add scenes first.");
      return;
    }

    setIsMerging(true);
    setMergedVideo("");
    
    try {
      const res = await fetch("/api/merge-collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenes: scenesList.map(s => s.videoUrl),
          bgmKey: bgm
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setMergedVideo(data.videoUrl);
      } else {
        alert("Failed to merge storyboard: " + (data.error || "Unknown error"));
      }
    } catch (e) {
      console.error(e);
      alert("Connection unstable, please try merging again.");
    } finally {
      setIsMerging(false);
    }
  };

  // Direct OAuth upload via link redirect
  const handleUploadToYoutube = () => {
    if (!mergedVideo) return;
    window.location.href = `/api/youtube/auth?videoUrl=${encodeURIComponent(mergedVideo)}&title=${encodeURIComponent(storyTitle)}&description=${encodeURIComponent(storyDescription)}`;
  };

  return (
    <div className="container">
      {/* Header */}
      <header className="header">
        <div className="logo-container">
          <span className="logo-icon">🎨</span>
          <div className="title-container">
            <h1>Magic Storybook AI Creator Studio</h1>
            <p>Upload your drawings, bring them to life with magic, and create a wonderful story movie!</p>
          </div>
        </div>

        {/* Tab Navigation Buttons */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <div className="audio-option-tabs" style={{ margin: 0 }}>
            <div
              className={`audio-tab ${activeTab === 'creator' ? 'active' : ''}`}
              onClick={() => setActiveTab('creator')}
              style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}
            >
              🌟 Create Scenes
            </div>
            <div
              className={`audio-tab ${activeTab === 'storyboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('storyboard')}
              style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}
            >
              📚 Storyboard
            </div>
            <div
              className={`audio-tab ${activeTab === 'history' ? 'active' : ''}`}
              onClick={() => setActiveTab('history')}
              style={{ padding: '8px 16px', whiteSpace: 'nowrap' }}
            >
              🎞️ History
            </div>
          </div>

          {/* Setup Indicators */}
          {!envStatus.hasDashscopeKey && (
            <span className="env-badge warn">⚠️ DASHSCOPE KEY MISSING</span>
          )}
          {envStatus.hasDashscopeKey && envStatus.hasGeminiKey && (
            <span className="env-badge ok">✨ Ready</span>
          )}
        </div>
      </header>

      {/* YouTube Success Banner */}
      {youtubeSuccess && (
        <div className="success-banner" style={{ marginBottom: '12px' }}>
          <span className="success-icon">🎉</span>
          <h3>Successfully Uploaded to YouTube!</h3>
          <a
            href={`https://www.youtube.com/watch?v=${youtubeVideoId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="youtube-link"
            style={{ marginTop: '8px' }}
          >
            📺 Watch on YouTube
          </a>
          <button type="button" className="btn" style={{ marginTop: '8px', padding: '6px 16px', fontSize: '0.85rem', background: '#e2e8f0' }} onClick={() => setYoutubeSuccess(false)}>✕ Close</button>
        </div>
      )}
      {youtubeError && (
        <div className="success-banner" style={{ background: '#fef2f2', borderColor: '#fca5a5', marginBottom: '12px' }}>
          <span className="success-icon">😢</span>
          <h3 style={{ color: '#991b1b' }}>YouTube Upload Failed</h3>
          <p style={{ color: '#7f1d1d', fontSize: '0.9rem' }}>{youtubeError}</p>
          <button type="button" className="btn" style={{ marginTop: '8px', padding: '6px 16px', fontSize: '0.85rem', background: '#e2e8f0' }} onClick={() => setYoutubeError('')}>✕ Close</button>
        </div>
      )}

      {/* Drive Success Banner */}
      {driveSuccess && (
        <div className="success-banner" style={{ background: '#ecfdf5', borderColor: '#a7f3d0', marginBottom: '12px' }}>
          <span className="success-icon">📁</span>
          <h3 style={{ color: '#065f46' }}>Successfully Backed Up to Google Drive!</h3>
          {driveLink ? (
            <a href={driveLink} target="_blank" rel="noopener noreferrer" className="youtube-link" style={{ background: '#10b981', marginTop: '8px' }}>
              📁 Click Here to View Backup File
            </a>
          ) : (
            <a href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener noreferrer" className="youtube-link" style={{ background: '#10b981', marginTop: '8px' }}>
              📁 Go to Google Drive
            </a>
          )}
          <button type="button" className="btn" style={{ marginTop: '8px', padding: '6px 16px', fontSize: '0.85rem', background: '#e2e8f0' }} onClick={() => setDriveSuccess(false)}>✕ Close</button>
        </div>
      )}
      {driveError && (
        <div className="success-banner" style={{ background: '#fef2f2', borderColor: '#fca5a5', marginBottom: '12px' }}>
          <span className="success-icon">😢</span>
          <h3 style={{ color: '#991b1b' }}>Google Drive Backup Failed</h3>
          <p style={{ color: '#7f1d1d', fontSize: '0.9rem' }}>{driveError}</p>
          <p style={{ fontSize: '0.8rem', color: '#b91c1c', marginTop: '4px' }}>Please check if Drive API is enabled in Google Cloud Console and your account is added to the test users.</p>
          <button type="button" className="btn" style={{ marginTop: '8px', padding: '6px 16px', fontSize: '0.85rem', background: '#e2e8f0' }} onClick={() => setDriveError('')}>✕ Close</button>
        </div>
      )}

      <main style={{ flex: 1, overflowY: 'auto' }}>
        {/* ========== TAB: Creator ========== */}
        {activeTab === 'creator' && <div className="card">
          <h2 className="card-title"><span>🌟</span>Create Story Scenes</h2>

          {/* Unified Creator Mode */}
          <div className="form-group">
            <label className="form-label">🧑‍🎨 Upload Story Drawings (Select one or more)</label>
            <div
              className="upload-box"
              onClick={() => document.getElementById('batchImageInput').click()}
              style={{ borderStyle: 'dashed', background: 'rgba(255,255,255,0.4)' }}
            >
              <span className="upload-box-icon">📁</span>
              <span>Click here to select your drawing(s)...</span>
              <input id="batchImageInput" type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleBatchImageChange} disabled={isGeneratingBatch} />
            </div>
          </div>

          {batchItems.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px', marginTop: '16px' }}>
              {batchItems.map((item, index) => (
                <div key={item.id} style={{ padding: '16px', background: 'rgba(255,255,255,0.7)', borderRadius: '16px', border: '1px solid rgba(140,124,240,0.15)', position: 'relative', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <button type="button" onClick={() => removeBatchItem(item.id)} disabled={isGeneratingBatch} style={{ position: 'absolute', top: '8px', right: '8px', border: 'none', background: 'none', cursor: 'pointer', fontSize: '1rem' }}>❌</button>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <img src={item.previewUrl} alt="preview" style={{ width: '100px', height: '100px', borderRadius: '10px', objectFit: 'cover', flexShrink: 0 }} />
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <span style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>Scene {index + 1}</span>
                      <input type="text" className="text-input" placeholder="What is happening in this drawing?" value={item.prompt} onChange={(e) => updateBatchItemPrompt(item.id, e.target.value)} disabled={isGeneratingBatch} style={{ margin: 0, padding: '8px 12px', fontSize: '0.9rem' }} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className={`btn ${item.audioBlob ? 'btn-accent' : ''}`} onClick={() => { if (activeRecordingBatchId === item.id) stopRecording(); else startRecording(item.id); }} disabled={isGeneratingBatch || (activeRecordingBatchId && activeRecordingBatchId !== item.id)} style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                      {activeRecordingBatchId === item.id ? '⏹️ Stop' : item.audioBlob ? '🎙️ Re-record' : '🎙️ Record'}
                    </button>
                    {item.audioBlob && (
                      <button 
                        type="button" 
                        onClick={() => playAudioBlob(item.audioBlob)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '0.8rem',
                          color: 'var(--success)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 8px',
                          borderRadius: '8px',
                          backgroundColor: 'rgba(16,185,129,0.1)'
                        }}
                        title="Click to play recording"
                      >
                        🔊 {item.audioDuration.toFixed(1)}s
                      </button>
                    )}
                    {activeRecordingBatchId === item.id && <span style={{ fontSize: '0.8rem', color: '#ef4444' }}>🔴 Recording...</span>}
                  </div>
                  <div>
                    {item.status === 'pending' && <span className="env-badge" style={{ background: '#e2e8f0', color: '#475569' }}>⏳ Pending</span>}
                    {item.status === 'enhancing' && <span className="env-badge" style={{ background: '#bfdbfe', color: '#1e3a8a' }}>🪄 Enhancing</span>}
                    {item.status === 'generating' && <span className="env-badge" style={{ background: '#fef08a', color: '#713f12' }}>🎥 Submitting</span>}
                    {item.status === 'polling' && <span className="env-badge" style={{ background: '#fde047', color: '#713f12' }}>🎥 {item.progressText}</span>}
                    {item.status === 'merging' && <span className="env-badge" style={{ background: '#c084fc', color: '#581c87' }}>🎙️ Merging</span>}
                    {item.status === 'completed' && <span className="env-badge ok">✅ Completed!</span>}
                    {item.status === 'failed' && <span className="env-badge warn">❌ {item.progressText}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="form-group" style={{ marginTop: '20px' }}>
            <label className="form-label">⏰ Duration per scene: <span style={{ color: 'var(--primary)' }}>{duration}s</span></label>
            <div className="slider-container">
              <input type="range" min="2" max="10" value={duration} onChange={(e) => setDuration(parseInt(e.target.value))} className="slider" disabled={isGeneratingBatch} />
              <span className="slider-val">{duration}s</span>
            </div>
          </div>
          <div style={{ textAlign: 'center', marginTop: '20px' }}>
            <button type="button" className={`btn btn-primary btn-lg ${isGeneratingBatch || batchItems.length === 0 ? 'btn-disabled' : ''}`} onClick={handleBatchGenerate} disabled={isGeneratingBatch || batchItems.length === 0} style={{ padding: '14px 32px', fontSize: '1.1rem', width: '100%' }}>
              🚀 {isGeneratingBatch ? '🪄 Generating...' : 'Create Story Scenes!'}
            </button>
          </div>
        </div>}

        {/* ========== TAB: Storyboard ========== */}
        {activeTab === 'storyboard' && <div className="card">
          <h2 className="card-title"><span>📚</span>My Storyboard</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '16px' }}>Arrange your scenes and add background music to merge them into a complete story movie!</p>

          {/* Add from history button */}
          <button type="button" className="btn btn-accent" onClick={() => setShowHistoryPicker(true)} style={{ marginBottom: '16px', padding: '10px 20px' }}>
            ➕ Add Videos from History
          </button>

          {/* Scene list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
            {scenesList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', background: 'rgba(255,255,255,0.4)', borderRadius: '16px', border: '2px dashed rgba(140,124,240,0.2)', color: 'var(--text-muted)' }}>
                <span style={{ fontSize: '2.5rem' }}>🧚</span>
                <p style={{ marginTop: '8px' }}>Create some scenes first or click the button above to add from history!</p>
              </div>
            ) : (
              scenesList.map((scene, index) => (
                <div key={scene.id} style={{ display: 'flex', gap: '14px', alignItems: 'center', background: 'white', padding: '12px', borderRadius: '14px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                  <span style={{ fontWeight: 'bold', color: 'var(--primary)', minWidth: '28px', textAlign: 'center' }}>{index + 1}</span>
                  <video src={scene.videoUrl} style={{ width: '120px', height: '68px', borderRadius: '8px', objectFit: 'cover', background: '#000' }} muted />
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <p style={{ fontWeight: 'bold', fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{scene.prompt}</p>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>⏱️ {scene.duration}s</p>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <button type="button" className="scene-order-btn" onClick={() => moveScene(index, -1)} disabled={index === 0} style={{ opacity: index === 0 ? 0.3 : 1 }}>⬆️</button>
                    <button type="button" className="scene-order-btn" onClick={() => moveScene(index, 1)} disabled={index === scenesList.length - 1} style={{ opacity: index === scenesList.length - 1 ? 0.3 : 1 }}>⬇️</button>
                  </div>
                  <button type="button" className="scene-delete-btn" onClick={() => deleteScene(scene.id)} style={{ position: 'static', width: '28px', height: '28px' }}>✕</button>
                </div>
              ))
            )}
          </div>

          {/* BGM */}
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label className="form-label">🎵 Background Music (BGM)</label>
            <div className="bgm-selection">
              {[['none','🔇','No BGM'], ['happy','🦄','Joyful Fairytale'], ['adventure','⛵','Adventure Voyage'], ['magic','✨','Mystical Magic']].map(([val, icon, label]) => (
                <button key={val} type="button" className={`bgm-btn ${bgm === val ? 'active' : ''}`} onClick={() => setBgm(val)} style={{ padding: '8px', fontSize: '0.8rem' }}>
                  <span className="bgm-icon">{icon}</span><span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Custom Story Metadata */}
          <div className="form-group" style={{ marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label className="form-label">📖 Story Title</label>
              <input 
                type="text" 
                className="text-input" 
                value={storyTitle} 
                onChange={(e) => setStoryTitle(e.target.value)} 
                placeholder="Enter your story title..."
                style={{ margin: 0 }}
              />
            </div>
            <div>
              <label className="form-label">📝 Story Description</label>
              <textarea 
                className="text-input" 
                value={storyDescription} 
                onChange={(e) => setStoryDescription(e.target.value)} 
                placeholder="Enter a description for your story..."
                rows={2}
                style={{ margin: 0, width: '100%', resize: 'vertical', fontFamily: 'inherit' }}
              />
            </div>
          </div>

          <button type="button" className={`btn btn-secondary ${isMerging || scenesList.length === 0 ? 'btn-disabled' : ''}`} onClick={mergeStoryboard} disabled={isMerging || scenesList.length === 0} style={{ width: '100%', padding: '14px', fontSize: '1.05rem' }}>
            🔮 {isMerging ? 'Merging story scenes...' : 'Merge into Complete Story!'}
          </button>

          {isMerging && (
            <div className="loading-box" style={{ padding: '24px 0' }}>
              <span className="mascot-star" style={{ fontSize: '2.5rem' }}>🌟</span>
              <span className="loading-text" style={{ marginTop: '12px' }}>Stitching your masterpiece video...</span>
            </div>
          )}

          {mergedVideo && (
            <div className="preview-output-box" style={{ marginTop: '20px' }}>
              <h3 style={{ color: 'var(--primary)', marginBottom: '10px' }}>📖 Your complete story video is ready!</h3>
              <video src={mergedVideo} controls className="preview-video" />
              <div style={{ marginTop: '14px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="btn" style={{ background: '#0f9d58', color: 'white', flex: 1 }} onClick={() => window.location.href = `/api/drive/auth?videoUrl=${encodeURIComponent(mergedVideo)}&title=${encodeURIComponent(storyTitle)}`}>
                  📁 Backup to Google Drive
                </button>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={handleUploadToYoutube}>
                  📺 Upload to YouTube
                </button>
                <a href={mergedVideo} download={`${storyTitle.replace(/\s+/g, '_')}_story.mp4`} className="btn" style={{ background: '#e2e8f0', color: 'var(--text-dark)', textDecoration: 'none', flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  💾 Download to Computer
                </a>
              </div>
            </div>
          )}
        </div>}

        {/* ========== TAB: History ========== */}
        {activeTab === 'history' && <div className="card">
          <h2 className="card-title"><span>🎞️</span>Creation History</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '16px' }}>Click any video card to view details or upload to the cloud.</p>

          {historyList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
              <span style={{ fontSize: '3rem' }}>🏜️</span>
              <p style={{ marginTop: '12px', fontWeight: 'bold' }}>No history found. Go create some scenes!</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '20px' }}>
              {historyList.map((item) => (
                <div key={item.id} onClick={() => setSelectedHistoryItem(item)} style={{ background: 'rgba(255,255,255,0.75)', backdropFilter: 'blur(10px)', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.07)', cursor: 'pointer', transition: 'transform 0.2s' }}
                  onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-4px)'}
                  onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
                >
                  <video src={item.videoUrl} style={{ width: '100%', aspectRatio: '16/9', display: 'block', background: '#000', objectFit: 'cover' }} muted preload="metadata" />
                  <div style={{ padding: '12px' }}>
                    <p style={{ fontWeight: 'bold', fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={item.prompt}>{item.prompt}</p>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>⏱️ {item.duration}s</p>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '10px' }} onClick={e => e.stopPropagation()}>
                      <button type="button" className="btn btn-accent" style={{ flex: 1, padding: '6px', fontSize: '0.8rem' }} onClick={() => handleAddHistoryItemToTimeline(item)}>➕ Add to Storyboard</button>
                      <button type="button" className="btn" style={{ background: '#fca5a5', color: '#991b1b', padding: '6px', fontSize: '0.8rem' }} onClick={() => deleteHistoryItem(item.id)}>🗑️</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>}
      </main>

      {/* History Picker Modal (used in Storyboard tab) */}
      {showHistoryPicker && (
        <div className="modal-overlay" onClick={() => setShowHistoryPicker(false)}>
          <div className="modal-content" style={{ maxWidth: '680px', maxHeight: '80vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setShowHistoryPicker(false)}>❌</button>
            <h2 style={{ fontSize: '1.2rem', color: 'var(--primary)', fontWeight: 'bold', marginBottom: '16px' }}>🎞️ Select Scene from History</h2>
            {historyList.length === 0 ? (
              <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '30px' }}>No history records found. Please create videos first!</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '14px' }}>
                {historyList.map(item => (
                  <div key={item.id} onClick={() => { handleAddHistoryItemToTimeline(item); setShowHistoryPicker(false); }} style={{ cursor: 'pointer', borderRadius: '12px', overflow: 'hidden', border: '2px solid rgba(140,124,240,0.2)', background: 'white', transition: 'border-color 0.2s' }}
                    onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--primary)'}
                    onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(140,124,240,0.2)'}
                  >
                    <video src={item.videoUrl} style={{ width: '100%', aspectRatio: '16/9', display: 'block', background: '#000', objectFit: 'cover' }} muted preload="metadata" />
                    <div style={{ padding: '8px' }}>
                      <p style={{ fontSize: '0.8rem', fontWeight: 'bold', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.prompt}</p>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>⏱️ {item.duration}s</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Detail Modal (History item details) */}
      {selectedHistoryItem && (
        <div className="modal-overlay" onClick={() => setSelectedHistoryItem(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setSelectedHistoryItem(null)}>❌</button>
            <h2 style={{ fontSize: '1.2rem', color: 'var(--primary)', fontWeight: 'bold', marginBottom: '12px' }}>🎥 Video Details</h2>
            <video src={selectedHistoryItem.videoUrl} controls style={{ width: '100%', borderRadius: '12px', display: 'block', background: 'black' }} />
            <div style={{ marginTop: '12px', background: '#f8fafc', padding: '12px', borderRadius: '10px', borderLeft: '4px solid var(--primary)' }}>
              <strong style={{ fontSize: '0.85rem' }}>✨ Prompt:</strong>
              <p style={{ marginTop: '4px', fontSize: '0.85rem', wordBreak: 'break-all' }}>{selectedHistoryItem.prompt}</p>
            </div>
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', flexWrap: 'wrap' }}>
              <button type="button" className="btn" style={{ background: '#0f9d58', color: 'white', flex: 1, padding: '10px', fontSize: '0.9rem' }} onClick={() => window.location.href = `/api/drive/auth?videoUrl=${encodeURIComponent(selectedHistoryItem.videoUrl)}&title=${encodeURIComponent(selectedHistoryItem.prompt)}`}>
                📁 Backup to Drive
              </button>
              <button type="button" className="btn btn-secondary" style={{ flex: 1, padding: '10px', fontSize: '0.9rem' }} onClick={() => window.location.href = `/api/youtube/auth?videoUrl=${encodeURIComponent(selectedHistoryItem.videoUrl)}&title=${encodeURIComponent(selectedHistoryItem.prompt)}`}>
                📺 Upload YouTube
              </button>
              <button type="button" className="btn btn-accent" style={{ flex: 1, padding: '10px', fontSize: '0.9rem' }} onClick={() => { handleAddHistoryItemToTimeline(selectedHistoryItem); setSelectedHistoryItem(null); }}>
                ➕ Add to Storyboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

