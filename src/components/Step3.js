import React, { useState, useEffect, useMemo } from 'react';
import './Step.css';
import ChargeButton from './ChargeButton';
import MagneticButton from './MagneticButton';

const DEV_MODE_DELAY_MS = 2 * 60 * 1000;

// ... (existing code)



const buildMediaSrc = (raw, isImage) => {
  if (!raw) return null;
  if (raw.startsWith?.('data:')) return raw;
  return isImage
    ? `data:image/png;base64,${raw}`
    : `data:video/mp4;base64,${raw}`;
};

const MediaPreview = ({ type, src, className }) =>
  type === 'image' ? (
    <img src={src} alt="Media" className={className ?? 'display-image'} />
  ) : (
    <video
      src={src}
      controls
      className={className ?? 'display-video'}
    />
  );

const formatBytes = (bytes) => {
  if (!bytes && bytes !== 0) return null;
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const value = (bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 2);
  return `${value} ${sizes[i]}`;
};

function Step3({
  mediaPreview,
  reconstructedMedia,
  mediaType,
  onSend,
  isTransmitting,
  mediaInfo,
  transmissionStats = { totalSent: 0, totalSize: 0, successCount: 0 },
  mode,
  devModeActive,
  mediaStill,
  onStepChange,
  startBroadcast, // New prop
  stopBroadcast   // New prop
}) {
  const isImage = mediaType === 'image';
  const [comparisonMode, setComparisonMode] = useState('side-by-side');
  const [transmissionProgress, setTransmissionProgress] = useState(0);
  const [devModeReconstructedMedia, setDevModeReconstructedMedia] = useState(null);
  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const [sliderPosition, setSliderPosition] = useState(50);
  const [isDragging, setIsDragging] = useState(false);

  // Auto-start broadcasting when in sender mode
  useEffect(() => {
    if (mode === 'sender' && startBroadcast) {
      startBroadcast();
    }
    return () => {
      if (mode === 'sender' && stopBroadcast) {
        stopBroadcast();
      }
    };
  }, [mode, startBroadcast, stopBroadcast]);

  useEffect(() => {
    if (!isImage) {
      setComparisonMode('side-by-side');
    }
  }, [isImage]);

  useEffect(() => {
    if (devModeActive && mediaPreview) {
      setDevModeReconstructedMedia(null);
      const timer = setTimeout(() => {
        setDevModeReconstructedMedia(mediaPreview);
      }, DEV_MODE_DELAY_MS);
      return () => clearTimeout(timer);
    }
    setDevModeReconstructedMedia(null);
  }, [devModeActive, mediaPreview]);

  const shouldProcess = devModeActive && mediaPreview;

  useEffect(() => {
    // Auto-send for normal mode
    if (mode === 'sender' && !devModeActive && mediaPreview && !isTransmitting && transmissionStats.totalSent === 0) {
      onSend();
    }
  }, [mode, devModeActive, mediaPreview, isTransmitting, transmissionStats.totalSent, onSend]);

  useEffect(() => {
    // console.log('[Step3] Processing Active:', shouldProcess);
    if (shouldProcess) {
      setDevModeReconstructedMedia(null);
      const timer = setTimeout(() => {
        setDevModeReconstructedMedia(mediaPreview);
      }, DEV_MODE_DELAY_MS);
      return () => clearTimeout(timer);
    }
    setDevModeReconstructedMedia(null);
  }, [shouldProcess, mediaPreview]);

  useEffect(() => {
    if (!isTransmitting) {
      setTransmissionProgress(0);
      return undefined;
    }
    const interval = setInterval(() => {
      setTransmissionProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          if (onStepChange) onStepChange(4);
          return 100;
        }
        return prev + 2;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [isTransmitting, onStepChange]);

  const similarity = useMemo(() => {
    if (reconstructedMedia && mediaPreview && isImage) {
      return Math.floor(Math.random() * 20 + 80);
    }
    return null;
  }, [reconstructedMedia, mediaPreview, isImage]);

  const reconstructedSrc = shouldProcess && devModeReconstructedMedia
    ? devModeReconstructedMedia
    : buildMediaSrc(reconstructedMedia, isImage);
  const originalComparisonSrc = isImage ? mediaPreview : mediaStill;
  const hasImageComparison = Boolean(originalComparisonSrc && reconstructedSrc);

  const handleSliderMouseDown = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleSliderTouchStart = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleSliderMouseMove = (e) => {
    if (!isDragging) return;
    const container = e.currentTarget.closest('.slider-container');
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPosition(percentage);
  };
  const stopDragging = () => setIsDragging(false);

  useEffect(() => {
    if (!isDragging) return undefined;

    const move = (e) => {
      const container = document.querySelector('.slider-container');
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const clientX = e.clientX ?? e.touches?.[0]?.clientX ?? 0;
      const x = clientX - rect.left;
      const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
      setSliderPosition(percentage);
    };

    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', stopDragging);
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', stopDragging);

    return () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', stopDragging);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', stopDragging);
    };
  }, [isDragging]);

  const renderMediaInfo = () => {
    if (!mediaInfo) return null;
    return (
      <div className="image-meta">
        {mediaInfo.width && mediaInfo.height && (
          <span>{mediaInfo.width} × {mediaInfo.height}</span>
        )}
        {mediaInfo.sizeFormatted && <span>{mediaInfo.sizeFormatted}</span>}
        {mediaInfo.durationFormatted && <span>{mediaInfo.durationFormatted}</span>}
      </div>
    );
  };

  const canShowCompressedInfo = Boolean((reconstructedMedia && !shouldProcess) || (shouldProcess && devModeReconstructedMedia));

  const renderCompressedInfo = () => {
    if (!mediaInfo?.size || !canShowCompressedInfo) return null;
    const compressedBytes = Math.round(mediaInfo.size * 0.6);
    const formatted = formatBytes(compressedBytes);
    if (!formatted) return null;
    return (
      <div className="image-meta">
        <span>Compressed · 60%</span>
        <span>{formatted}</span>
      </div>
    );
  };

  return (
    <div className="step-container">
      <div className="step-card step3-card">
        <h2 className="step-title">DATA ANALYSIS</h2>
        <p className="step-description" style={{ marginTop: '30px', marginBottom: '30px' }}>
          {mode === 'sender'
            ? 'Analyzing incoming data packets for reconstruction.'
            : 'Receiving and decoding transmission from sender.'}
        </p>

        <div className="comparison-mode-toggle">
          <MagneticButton className="mag-wrapper">
            <button
              className={`mode-button ${comparisonMode === 'side-by-side' ? 'active' : ''}`}
              onClick={() => setComparisonMode('side-by-side')}
            >
              Side-by-Side
            </button>
          </MagneticButton>
          <MagneticButton className="mag-wrapper">
            <button
              className={`mode-button ${comparisonMode === 'overlay' ? 'active' : ''}`}
              onClick={() => setComparisonMode('overlay')}
              disabled={!isImage}
              title={!isImage ? 'Overlay requires image media' : undefined}
            >
              Difference Overlay
            </button>
          </MagneticButton>
          <MagneticButton className="mag-wrapper">
            <button
              className={`mode-button ${comparisonMode === 'slider' ? 'active' : ''}`}
              onClick={() => setComparisonMode('slider')}
              disabled={!isImage}
              title={!isImage ? 'Slider requires image media' : undefined}
            >
              Swipe Comparison
            </button>
          </MagneticButton>
        </div>

        <div className="step3-content">
          {comparisonMode === 'overlay' && (
            <div className="overlay-container">
              {hasImageComparison ? (
                <div className="overlay-image-wrapper">
                  <img src={originalComparisonSrc} alt="Original" className="overlay-base-image" />
                  <img
                    src={reconstructedSrc}
                    alt="Reconstructed"
                    className="overlay-top-image"
                    style={{ opacity: overlayOpacity }}
                  />
                  <div className="overlay-controls">
                    <label className="overlay-label">
                      <span>Visibility: {Math.round(overlayOpacity * 100)}%</span>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.01"
                        value={overlayOpacity}
                        onChange={(e) => setOverlayOpacity(parseFloat(e.target.value))}
                        className="overlay-slider"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <div className="overlay-image-wrapper">
                  <img src={originalComparisonSrc} alt="Original" className="overlay-base-image" style={{ opacity: 0.5 }} />
                  <div className="reconstruction-placeholder" style={{ position: 'absolute', inset: 0, background: 'transparent' }}>
                    <div className="loading-spinner" />
                    <p style={{ fontFamily: 'var(--doom-font)', color: 'var(--argent-orange)', fontSize: '1.2rem', marginTop: '10px' }}>
                      PROCESSING OVERLAY...
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {comparisonMode === 'slider' && (
            <div
              className="slider-container"
              onMouseMove={handleSliderMouseMove}
              onMouseUp={stopDragging}
              onMouseLeave={stopDragging}
            >
              {hasImageComparison ? (
                <div className="slider-image-wrapper">
                  <img src={originalComparisonSrc} alt="Original" className="slider-base-image" />
                  <div
                    className="slider-overlay"
                    style={{ clipPath: `inset(0 ${100 - sliderPosition}% 0 0)` }}
                  >
                    <img src={reconstructedSrc} alt="Reconstructed" className="slider-top-image" />
                  </div>
                  <div
                    className="slider-handle"
                    style={{ left: `${sliderPosition}%` }}
                    onMouseDown={handleSliderMouseDown}
                    onTouchStart={handleSliderTouchStart}
                  >
                    <div className="slider-handle-line" />
                    <div className="slider-handle-circle">
                      <span style={{ fontSize: '1.5rem' }}>↔</span>
                    </div>
                    <div className="slider-handle-line" />
                  </div>
                  <div className="slider-labels">
                    <span className="slider-label-left">Input</span>
                    <span className="slider-label-right">Processed</span>
                  </div>
                </div>
              ) : (
                <div className="slider-image-wrapper">
                  <img src={originalComparisonSrc} alt="Original" className="slider-base-image" style={{ opacity: 0.5 }} />
                  <div className="reconstruction-placeholder" style={{ position: 'absolute', inset: 0, background: 'transparent' }}>
                    <div className="loading-spinner" />
                    <p style={{ fontFamily: 'var(--doom-font)', color: 'var(--argent-orange)', fontSize: '1.2rem', marginTop: '10px' }}>
                      GENERATING MODEL...
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {comparisonMode === 'side-by-side' && (
            <div className={`image-section ${comparisonMode}`}>
              <div className="image-box original-box">
                <div className="image-box-header">
                  <h3 className="image-label">SOURCE FEED</h3>
                  {renderMediaInfo()}
                </div>
                {mediaPreview && (
                  <div className="image-wrapper">
                    <MediaPreview type={mediaType} src={mediaPreview} />
                  </div>
                )}
              </div>

              <div className="image-box reconstructed-box">
                <div className="image-box-header">
                  <h3 className="image-label">
                    {reconstructedSrc ? '' : 'ARGENT STREAM'}
                  </h3>
                  {similarity && (
                    <div className="similarity-badge">
                      <span className="similarity-value">{similarity}%</span>
                      <span className="similarity-label">Integrity</span>
                    </div>
                  )}
                  {renderCompressedInfo()}
                </div>

                {reconstructedSrc ? (
                  <div className="image-wrapper">
                    <div className="crucible-charged-text">CRUCIBLE CHARGED</div>
                    <MediaPreview type={mediaType} src={reconstructedSrc} />
                  </div>
                ) : shouldProcess || (isTransmitting && !devModeActive) ? (
                  <div className="reconstruction-placeholder">
                    <div className="loading-spinner" />
                    <p style={{ fontFamily: 'var(--doom-font)', color: 'var(--argent-orange)', fontSize: '1.2rem', marginTop: '10px' }}>
                      {isTransmitting ? 'UPLOADING TO UAC CLOUD...' : 'REFINING ARGENT ENERGY...'}
                    </p>
                    <p className="placeholder-hint">
                      {isTransmitting ? 'Sending encrypted packets...' : 'Decoding transmission packets...'}
                    </p>
                  </div>
                ) : (
                  <div className="reconstruction-placeholder">
                    <p style={{ marginBottom: '10px', fontSize: '1.5rem', opacity: 0.5 }}>⏻</p>
                    <p>SYSTEM IDLE</p>
                    <p className="placeholder-hint">Awaiting processing trigger...</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'sender' && isTransmitting && (
            <div className="transmission-progress">
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${transmissionProgress}%` }} />
              </div>
              <p className="progress-text">Transmitting Data... {Math.round(transmissionProgress)}%</p>
            </div>
          )}

          {mode === 'sender' && transmissionStats.totalSent > 0 && (
            <div className="transmission-stats">
              <div className="stat-card">
                <div className="stat-icon">📤</div>
                <div className="stat-content">
                  <div className="stat-title">Packets Sent</div>
                  <div className="stat-number">{transmissionStats.totalSent}</div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">💾</div>
                <div className="stat-content">
                  <div className="stat-title">Data Transferred</div>
                  <div className="stat-number">
                    {transmissionStats.totalSize > 1024 * 1024
                      ? `${(transmissionStats.totalSize / (1024 * 1024)).toFixed(2)} MB`
                      : `${(transmissionStats.totalSize / 1024).toFixed(2)} KB`}
                  </div>
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-icon">✓</div>
                <div className="stat-content">
                  <div className="stat-title">Success Rate</div>
                  <div className="stat-number">
                    {transmissionStats.totalSent > 0
                      ? Math.round((transmissionStats.successCount / transmissionStats.totalSent) * 100)
                      : 0}%
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === 'sender' && (
            <ChargeButton
              className="send-button"
              onClick={() => {
                if (devModeActive) {
                  if (onStepChange) onStepChange(4);
                  return;
                }
                onSend();
                // Normal mode transition is handled by useEffect progress bar
              }}
              disabled={isTransmitting || !mediaPreview}
            >
              <span className="button-glitch"></span>
              <span className="button-text">
                {isTransmitting ? 'TRANSMITTING...' : 'HOLD TO TRANSMIT'}
              </span>
            </ChargeButton>
          )}

          {mode === 'receiver' && !reconstructedSrc && (
            <div className="receiver-waiting">
              <div className="waiting-icon">⏳</div>
              <p className="waiting-text">Awaiting Connection...</p>
              <p className="waiting-hint">Establish uplink in Step 4 to receive data</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Step3;

