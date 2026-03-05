import React from 'react';
import ReceiverRadar from './ReceiverRadar';
import './Step.css';

function Step2b({ senders = [], isScanning = true, startReceiver, stopReceiver, onConnectToSender }) {
  return (
    <div className="step-container">
      <div className="step-card" style={{padding: 24, minHeight: '520px'}}>
        <div className="step-number">02b</div>
        <h2 className="step-title">Receiver — Radar</h2>
        <p className="step-description">Radar view for discovered senders. This page shows active senders on the network.</p>

        <div style={{display: 'flex', justifyContent: 'center', marginTop: 8, gap: 8}}>
          <button className="start-button" onClick={startReceiver} disabled={isScanning}>Start Scan</button>
          <button className="stop-button" onClick={stopReceiver} disabled={!isScanning}>Stop Scan</button>
          <div style={{marginLeft: 12, alignSelf: 'center'}}>
            {isScanning ? <span style={{color: '#0a0'}}>Scanning…</span> : <span style={{color: '#666'}}>Idle</span>}
          </div>
        </div>

        <div style={{display: 'flex', justifyContent: 'center', marginTop: 12}}>
          <ReceiverRadar senders={senders} isScanning={isScanning} onConnectToSender={onConnectToSender} />
        </div>
      </div>
    </div>
  );
}

export default Step2b;
