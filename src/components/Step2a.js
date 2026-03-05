import React from 'react';
import Step2 from './Step2';
import './Step.css';

function Step2a({ onImageSelect, imagePreview, isConnected, onSend, isTransmitting, senderError }) {
  return (
    <div className="step-container">
      <div className="step-card">
        <div className="step-number">02a</div>
        <h2 className="step-title">Sender — Prepare Image</h2>
        <p className="step-description">Select an image to transmit. When ready, press Send.</p>

        {senderError && (
          <div className="error-banner" style={{background: '#ffdddd', color: '#900', padding: 10, borderRadius: 6, marginBottom: 12}}>
            <strong>Sender error:</strong> {senderError}
          </div>
        )}

        <Step2
          onImageSelect={onImageSelect}
          imagePreview={imagePreview}
          isConnected={isConnected}
        />

        <div style={{marginTop: 16}}>
          <button
            className="send-button"
            onClick={onSend}
            disabled={!isConnected || isTransmitting}
          >
            {isTransmitting ? 'Sending...' : 'Send video'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default Step2a;
