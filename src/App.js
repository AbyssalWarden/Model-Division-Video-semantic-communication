import React, { useState, useEffect, useRef } from 'react';
import './App.css';
import Step1 from './components/Step1';
import Step2 from './components/Step2';
import Step3 from './components/Step3';
import Step4 from './components/Step4';
import LogPanel from './components/LogPanel';
import CinderEffect from './components/CinderEffect';
import SplashScreen from './components/SplashScreen';
import CRTOverlay from './components/CRTOverlay';
import GlitchText from './components/GlitchText';
import RuneText from './components/RuneText';
import { io } from 'socket.io-client';
import doomBg from './doom_slayer_bg.webp'; // Import the new background image
import crucibleSmall from './crucible_small.png'; // Small header icon
import slayerHelmet from './slayer_helmet.png'; // Slayer Helmet icon
import './components/Interactions.css';
import './Crucible.css';
import doomTheme from './assets/audio/doom_theme.mp3'; // Doom Eternal Theme

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';
console.log('configured API_URL:', API_URL);

const SLAYER_THREAT_LEVEL = [
  "DEMONIC PRESENCE DETECTED",
  "RIP AND TEAR UNTIL IT IS DONE",
  "ARGENT ENERGY CRITICAL",
  "THE ONLY THING THEY FEAR IS YOU",
  "ENTER THE SLAYER",
  "HELL WALKER ENGAGED"
];

const DOOM_DIRECTIVES = [
  "Rip and tear until it is done.",
  "Against all the evil that Hell can conjure...",
  "We send unto them... only you.",
  "The longer the Icon of Sin remains on Earth..."
];

function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [currentStep, setCurrentStep] = useState(1);
  const [mode, setMode] = useState(null); // 'sender' or 'receiver'
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  const [mediaType, setMediaType] = useState(null); // 'image' or 'video'
  const [isTransmitting, setIsTransmitting] = useState(false);
  const [transmissionProgress, setTransmissionProgress] = useState(0); // Kept for future use
  const [logs, setLogs] = useState(["System Initialized..."]);
  const [isConnected, setIsConnected] = useState(false);
  const [networkInfo, setNetworkInfo] = useState(null);
  const [networkInterfaces, setNetworkInterfaces] = useState([]);
  const [discoveredDevices, setDiscoveredDevices] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [mediaInfo, setMediaInfo] = useState(null);
  const [devModeActive, setDevModeActive] = useState(false);
  const [dudTraffic, setDudTraffic] = useState(false); // Dummy Receiver Toggle
  const [showLog, setShowLog] = useState(false); // Used in JSX

  // Doom Theme State
  const [slayerThreat, setSlayerThreat] = useState(SLAYER_THREAT_LEVEL[0]);
  const [currentDirective, setCurrentDirective] = useState(DOOM_DIRECTIVES[0]);

  const logsEndRef = useRef(null);

  const [shake, setShake] = useState(null); // 'mild' or 'hard'

  const triggerShake = React.useCallback((intensity = 'mild') => {
    setShake(intensity);
    setTimeout(() => setShake(null), 500); // Reset after animation
  }, []);

  const addLog = React.useCallback((message) => {
    const time = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${time}] ${message} `]);

    // Auto-shake on error or warning
    if (message.toLowerCase().includes('error') || message.toLowerCase().includes('failed') || message.includes('CRITICAL')) {
      triggerShake('hard');
    }
  }, [triggerShake]);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const [audio] = useState(new Audio(doomTheme));

  useEffect(() => {
    audio.loop = true;
    audio.volume = 0.5;
    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
  }, [audio]);

  // Rotators for Doom Theme
  useEffect(() => {
    const statusInterval = setInterval(() => {
      setSlayerThreat(SLAYER_THREAT_LEVEL[Math.floor(Math.random() * SLAYER_THREAT_LEVEL.length)]);
    }, 5000);

    const directiveInterval = setInterval(() => {
      setCurrentDirective(DOOM_DIRECTIVES[Math.floor(Math.random() * DOOM_DIRECTIVES.length)]);
    }, 8000);

    return () => {
      clearInterval(statusInterval);
      clearInterval(directiveInterval);
    };
  }, []);

  // Manage Dummy Device
  useEffect(() => {
    const dummyDevice = {
      ip: '100.100.100.100',
      port: 5000,
      name: 'UAC_SECURE_RELAY_ALPHA',
      type: 'ethernet',
      is_wifi: false
    };

    if (dudTraffic) {
      setDiscoveredDevices(prev => {
        const clean = prev.filter(d => d.ip !== '666.666.666.666'); // Legacy cleanup
        if (clean.find(d => d.ip === dummyDevice.ip)) return clean;
        return [...clean, dummyDevice];
      });
      addLog('WARNING: SIMULATED TRAFFIC INSERTED [UAC_SECURE_RELAY]');
    } else {
      setDiscoveredDevices(prev => prev.filter(d => d.ip !== "100.100.100.100" && d.ip !== '666.666.666.666'));
      if (networkInfo?.host === "100.100.100.100") {
        setNetworkInfo(prev => ({ ...prev, host: "127.0.0.1" })); // Reset if dummy was selected
      }
    }
  }, [dudTraffic, networkInfo?.host, addLog]);

  const socketRef = useRef(null);
  const appRef = useRef(null);

  useEffect(() => {
    // Initialize socket connection
    socketRef.current = io(API_URL, {
      transports: ['websocket', 'polling']
    });

    socketRef.current.on('connect', () => {
      addLog('Connected to server');
      setIsConnected(true);
    });

    socketRef.current.on('disconnect', () => {
      addLog('Disconnected from server');
      setIsConnected(false);
    });

    socketRef.current.on('log', (message) => {
      addLog(message);
    });

    socketRef.current.on('reconstructed', () => {
      addLog('Live reconstruction received!');
    });

    socketRef.current.on('connection_status', (status) => {
      if (status.connected) {
        setIsConnected(true);
        addLog(`Receiver connected: ${status.address} `);
      }
    });

    socketRef.current.on('network_info', (info) => {
      setNetworkInfo(info);
    });

    socketRef.current.on('sender_found', (sender) => {
      setDiscoveredDevices(prev => {
        // Prevent duplicates
        const exists = prev.find(d => d.ip === sender.ip);
        if (exists) return prev;
        return [...prev, sender];
      });
      addLog(`Discovered Sender: ${sender.name || sender.ip} `);
    });

    socketRef.current.on('discovery_status', (status) => {
      setIsScanning(status.scanning);
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [addLog]);

  useEffect(() => {
    if (appRef.current) {
      appRef.current.style.setProperty('--cursor-x', '50%');
      appRef.current.style.setProperty('--cursor-y', '50%');
    }
  }, []);

  const handlePointerMove = (event) => {
    if (!appRef.current) return;
    const rect = appRef.current.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    appRef.current.style.setProperty('--cursor-x', `${x}% `);
    appRef.current.style.setProperty('--cursor-y', `${y}% `);
  };

  const handleScanNetworks = async () => {
    setIsScanning(true);
    addLog('Scanning network interfaces...');

    // As per request: "when i select sender it should execute the sender_mods() when i click on scan network button"
    if (mode === 'sender' && socketRef.current) {
      // Pass the current video ID if available (needs to be stored in state, or backend picks latest)
      socketRef.current.emit('start_sender_mode', { video_id: mediaInfo?.id }); // Assuming mediaInfo might have ID
      addLog('Initiating Sender Protocol (Scanning for Receivers)...');
    }

    try {
      const response = await fetch(`${API_URL}/api/scan`, {
        method: 'POST'
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status} `);
      }
      const data = await response.json();
      if (data.success) {
        setNetworkInterfaces(data.interfaces || []);
        if (data.current_host) {
          setNetworkInfo(prev => ({ ...prev, host: data.current_host }));
        }
        addLog(`Found ${data.interfaces.length} network interface(s)`);
      }
    } catch (error) {
      addLog(`Error scanning networks: ${error.message} `);
      // Try to fetch basic network info as fallback
      try {
        await fetchNetworkData();
      } catch (fallbackError) {
        addLog(`Failed to fetch network information`);
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleSetHost = async (ip) => {
    try {
      const response = await fetch(`${API_URL}/api/set-host`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host: ip })
      });
      const data = await response.json();
      if (data.success) {
        setNetworkInfo(prev => ({ ...prev, host: data.host }));
        addLog(`Host set to ${data.host} `);
      }
    } catch (error) {
      addLog(`Error setting host: ${error.message} `);
    }
  };

  const handleConnect = async () => {
    if (socketRef.current) {
      // Fetch network info before connecting (especially for sender)
      if (mode === 'sender' && !networkInfo) {
        await fetchNetworkData();
      }

      if (mode === 'sender') {
        socketRef.current.emit('start_server');
        addLog('Starting sender server...');
      } else {
        // Receiver connects to sender
        addLog('Connecting to sender...');
      }
      addLog('Connection established');
    }
  };

  const handleMediaSelect = (file) => {
    if (!file) return;

    if (mediaPreview) {
      URL.revokeObjectURL(mediaPreview);
    }

    const previewUrl = URL.createObjectURL(file);

    const type = file.type?.startsWith('video/') ? 'video' : 'image';
    setMediaFile(file);
    setMediaPreview(previewUrl);
    setMediaType(type);

    const baseInfo = {
      name: file.name,
      size: file.size,
      type: file.type,
      sizeFormatted: formatFileSize(file.size)
    };

    const advance = () => {
      if (mode === 'sender') {
        setCurrentStep(3);
      } else {
        setCurrentStep(4);
      }
    };

    if (type === 'image') {
      const img = new Image();
      img.onload = () => {
        setMediaInfo({
          ...baseInfo,
          width: img.width,
          height: img.height,
          still: previewUrl
        });
        advance();
      };
      img.src = previewUrl;
    } else {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.onloadedmetadata = () => {
        setMediaInfo({
          ...baseInfo,
          width: Math.round(video.videoWidth),
          height: Math.round(video.videoHeight),
          duration: video.duration
        });
        advance();
      };
      const handleLoadedData = () => {
        try {
          if (video.videoWidth && video.videoHeight) {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const still = canvas.toDataURL('image/png');
            setMediaInfo(prev => ({ ...prev, still }));
          }
        } catch (captureError) {
          addLog('Unable to capture reference frame from video');
        }
        video.removeEventListener('loadeddata', handleLoadedData);
      };
      video.addEventListener('loadeddata', handleLoadedData, { once: true });
      video.onerror = () => {
        addLog('Error loading video metadata');
      };
      video.src = previewUrl;
      video.load();
    }

    addLog(`Media loaded: ${file.name} (${formatFileSize(file.size)})`);
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const fetchNetworkData = async () => {
    try {
      const [infoRes, interfacesRes] = await Promise.all([
        fetch(`${API_URL}/api/network`),
        fetch(`${API_URL}/api/scan`)
      ]);
      const infoData = await infoRes.json();
      const interfacesData = await interfacesRes.json();
      setNetworkInfo(infoData);
      setNetworkInterfaces(interfacesData.interfaces || []);
      addLog('Network information loaded');
    } catch (err) {
      addLog(`Error fetching network info: ${err.message} `);
      // Set default network info if fetch fails
      setNetworkInfo({ host: '', port: 5000, device: 'cpu' });
      setNetworkInterfaces([]);
    }
  };


  const handleModeSelect = async (selectedMode) => {
    setMode(selectedMode);
    addLog(`Mode selected: ${selectedMode} `);

    // Play Doom Theme
    try {
      await audio.play();
      addLog('Audio system engaged: The Only Thing They Fear Is You');
    } catch (err) {
      addLog('Audio system error: Autoplay blocked or missing file');
    }

    if (selectedMode === 'receiver') {
      await fetchNetworkData();
      if (socketRef.current) {
        socketRef.current.emit('start_receiver_mode');
      }
      setCurrentStep(4);
      addLog('Receiver path engaged → Listening for incoming transmission...');
    } else {
      setCurrentStep(2);
    }
  };

  const handleSend = async () => {
    if (!mediaFile) return;

    setIsTransmitting(true);
    addLog('Transmitting media...');

    const formData = new FormData();
    const isVideo = mediaType === 'video';
    const endpoint = isVideo ? '/api/upload-video' : '/api/send-image';
    // Backend expects 'video' key for video uploads, 'image' for image uploads
    formData.append(isVideo ? 'video' : 'image', mediaFile);

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        if (data.video_id) {
          addLog(`Video queued(ID: ${data.video_id})`);
        } else {
          addLog(`Media sent successfully`);
        }
        setTransmissionProgress(100);
      } else {
        const errorData = await response.json().catch(() => ({}));
        addLog(`Error transmitting media: ${errorData.error || response.statusText} `);
      }
    } catch (error) {
      addLog(`Error: ${error.message} `);
    } finally {
      setIsTransmitting(false);
    }
  };

  const handleSkipStep2 = () => {
    setCurrentStep(3);
    addLog('Skipped upload, proceeding to reconstruction');
  };

  const startBroadcast = () => socketRef.current?.emit('start_broadcast');
  const stopBroadcast = () => socketRef.current?.emit('stop_discovery');

  const setHost = handleSetHost;
  const loadNetworks = fetchNetworkData;
  const startDiscovery = () => {
    setDiscoveredDevices([]);
    socketRef.current?.emit('start_discovery');
  };
  const stopDiscovery = () => socketRef.current?.emit('stop_discovery');

  const toggleDevMode = () => setDevModeActive(prev => !prev);

  const handleSplashStart = () => {
    setShowSplash(false);
    if (audio.paused) {
      audio.play().catch(e => console.log("Audio autoplay prevented"));
    }
  };


  return (
    <div className={`app ${shake ? `shake-${shake}` : ''}`} ref={appRef} onMouseMove={handlePointerMove}>
      <CRTOverlay />
      {showSplash && <SplashScreen onStart={handleSplashStart} />}

      {!showSplash && (
        <>
          <CinderEffect />
          <div className="app-container">
            {/* Doom Background */}
            <div className="doom-background-layer" style={{
              position: 'fixed',
              top: 0,
              left: 0,
              width: '100vw',
              height: '100vh',
              zIndex: -1,
              backgroundImage: `url(${doomBg})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              backgroundRepeat: 'no-repeat',
              filter: 'brightness(0.6) contrast(1.2)'
            }} />

            <div className="content-wrapper">
              <header className="app-header">
                <div className="header-decoration left">
                  <img src={slayerHelmet} alt="Slayer" className="header-slayer-icon" />
                  <span className="rune-text fire-text">SLAYER</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                  <div className="header-logo">
                    <div onClick={toggleDevMode} style={{ cursor: 'pointer' }}>
                      <h1 className="main-title">
                        <GlitchText text="UAC NETWORK" as="span" />
                      </h1>
                      <p className="sub-title">{slayerThreat}</p>
                    </div>
                  </div>
                  <button
                    className="dud-button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDudTraffic(prev => !prev);
                    }}
                    style={{
                      background: 'transparent',
                      border: '1px solid #333',
                      color: dudTraffic ? 'var(--doom-red)' : '#333',
                      fontSize: '0.7rem',
                      fontFamily: 'var(--terminal-font)',
                      padding: '5px 10px',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      opacity: 0.7
                    }}
                    title="Toggle Simulated Traffic"
                  >
                    {dudTraffic ? '[DUD: ON]' : '[DUD: OFF]'}
                  </button>
                </div>
                <div className="header-decoration right">
                  <span className="rune-text fire-text">CRUCIBLE</span>
                  <img src={crucibleSmall} alt="Crucible" className="header-crucible-icon" />
                </div>

                {/* Dev Mode Indicator (Doom Style) */}
                {devModeActive && (
                  <div className="dev-mode-indicator">
                    <span className="dev-mode-text">IDDQD ACTIVE</span>
                  </div>
                )}
              </header>

              <main className="app-main">
                {currentStep === 1 && (
                  <Step1 onModeSelect={handleModeSelect} />
                )}
                {currentStep === 2 && (
                  <Step2
                    onMediaSelect={handleMediaSelect}
                    mediaPreview={mediaPreview}
                    mediaType={mediaType}
                    isConnected={isConnected}
                    mediaInfo={mediaInfo}
                    mode={mode}
                    onSkip={handleSkipStep2}
                  />
                )}
                {currentStep === 3 && (
                  <Step3
                    onSend={handleSend}
                    isTransmitting={isTransmitting}
                    transmissionProgress={transmissionProgress}
                    mediaPreview={mediaPreview}
                    mediaType={mediaType}
                    mode={mode}
                    devModeActive={devModeActive}
                    mediaStill={mediaInfo?.still}
                    onStepChange={setCurrentStep}
                    startBroadcast={startBroadcast}
                    stopBroadcast={stopBroadcast}
                  />
                )}
                {currentStep === 4 && (
                  <Step4
                    onConnect={handleConnect}
                    isConnected={isConnected}
                    networkInfo={networkInfo}
                    networkInterfaces={networkInterfaces}
                    onScanNetworks={handleScanNetworks} // Use the handleScanNetworks wrapper
                    onSetHost={setHost}
                    isScanning={isScanning}
                    mode={mode}
                    onLoadNetworks={loadNetworks}
                    devModeActive={devModeActive}
                    apiUrl={API_URL}
                    discoveredDevices={discoveredDevices}
                    startDiscovery={startDiscovery}
                    stopDiscovery={stopDiscovery}
                    addLog={addLog}
                    dudTraffic={dudTraffic} // Pass prop
                    socket={socketRef.current} // Pass socket instance
                  />
                )}
              </main>

              <footer className="app-footer">
                <div className="footer-status-bar">
                  <div className="status-item">
                    <span className="label">THREAT LEVEL</span>
                    <span className="value high pulse-critical">CRITICAL</span>
                  </div>
                  <div className="status-item">
                    <span className="label">OBJECTIVE</span>
                    {/* eslint-disable-next-line jsx-a11y/no-distracting-elements */}
                    <marquee className="value-scroll">{currentDirective}</marquee>
                  </div>
                  <div className="status-item">
                    <span className="label">ARGENT</span>
                    <span className="value"><RuneText text="MAXIMUM" /></span>
                  </div>
                </div>

                <div className="log-panel-toggle" onClick={() => setShowLog(!showLog)}>
                  {showLog ? '▼ CLOSE SYSTEM LOG' : '▲ OPEN SYSTEM LOG'}
                </div>

                {showLog && (
                  <LogPanel
                    logs={logs.map(l => {
                      // Parse timestamp and message if possible, or just pass as is
                      // App.js stores strings like "[Time] Message"
                      const match = l.match(/^\[(.*?)\] (.*)/);
                      return match ? { timestamp: match[1], message: match[2] } : { timestamp: '', message: l };
                    })}
                    onDevModeChange={setDevModeActive}
                    isActive={devModeActive} // Pass current state if needed, though LogPanel tracks it internally too. 
                  // We'll update LogPanel to respect this prop or just sync updates.
                  />
                )}

                <audio id="sfx-player" style={{ display: 'none' }}></audio>
              </footer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default App;
