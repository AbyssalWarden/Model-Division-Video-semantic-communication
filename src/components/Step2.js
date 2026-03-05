import React, { useRef, useState } from 'react';
import './Step.css';

function Step2({ onMediaSelect, mediaPreview, mediaType, isConnected, mediaInfo, mode, onSkip }) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file && (file.type.startsWith('video/') || file.type.startsWith('image/'))) {
      onMediaSelect(file);
    }
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && (file.type.startsWith('video/') || file.type.startsWith('image/'))) {
      onMediaSelect(file);
    }
  };

  return (
    <div className="step-container">
      <div className="step-card step2-card">
        <div className="step-number">02</div>
        <h2 className="step-title">INSERT ORDERS</h2>
        <p className="step-description">
          {mode === 'sender'
            ? 'SELECT TACTICAL DATA (SCHEMATICS / VISUALS).'
            : 'UPLOAD CALIBRATION DATA (OPTIONAL).'}
        </p>

        {isConnected && (
          <div className="status-badge connected">
            <span className="status-dot"></span>
            Link Established
          </div>
        )}

        <div
          className={`image-upload-area ${isDragging ? 'dragging' : ''}`}
          onClick={handleClick}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />

          {mediaPreview ? (
            <div className="image-preview-container">
              {mediaType === 'video' ? (
                <video src={mediaPreview} className="image-preview" controls muted loop />
              ) : (
                <img src={mediaPreview} alt="Preview" className="image-preview" />
              )}
              <div className="image-overlay">
                <span className="change-image-text">Click to swap data</span>
              </div>
              {mediaInfo && (
                <div className="image-info-badge">
                  <div className="info-item">
                    <span className="info-label">Mass:</span>
                    <span className="info-value">{mediaInfo.sizeFormatted}</span>
                  </div>
                  {mediaInfo.width && mediaInfo.height && (
                    <div className="info-item">
                      <span className="info-label">Dimensions:</span>
                      <span className="info-value">{mediaInfo.width} × {mediaInfo.height}</span>
                    </div>
                  )}
                  {mediaInfo.durationFormatted && (
                    <div className="info-item">
                      <span className="info-label">Time:</span>
                      <span className="info-value">{mediaInfo.durationFormatted}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="upload-placeholder">
              <div className="upload-icon-wrapper">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="17 8 12 3 7 8"></polyline>
                  <line x1="12" y1="3" x2="12" y2="15"></line>
                </svg>
              </div>
              <p className="upload-text">{isDragging ? 'ENGAGING DATA LINK...' : 'INITIATE DATA TRANSFER // CLICK OR DRAG'}</p>
              <p className="upload-hint">ACCEPTED FORMATS: MP4 | MOV | AVI | PNG | JPG</p>
              {mode === 'receiver' && (
                <p className="upload-note">Note: Receiver can skip this step and wait for data</p>
              )}
            </div>
          )}
        </div>

        {mode === 'receiver' && !mediaPreview && (
          <button
            className="skip-button"
            onClick={onSkip}
            style={{ marginTop: '20px', background: 'transparent', border: '1px solid var(--stand-gold)', color: 'var(--stand-gold)', padding: '10px 20px', borderRadius: '8px', cursor: 'pointer', fontFamily: 'Cinzel' }}
          >
            <span className="button-icon">→</span>
            <span className="button-text"> Jump to Reconstruction</span>
          </button>
        )}
      </div>
    </div>
  );
}

export default Step2;
