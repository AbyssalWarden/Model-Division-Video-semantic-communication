import React, { useState, useEffect } from 'react';
import './Step.css';
import EnergyArc from './EnergyArc';
import SkeletonLoader from './SkeletonLoader';

function Step4({
  onConnect,
  isConnected,
  networkInfo,
  networkInterfaces,
  onScanNetworks,
  onSetHost,
  isScanning,
  mode,
  onLoadNetworks,
  apiUrl,
  discoveredDevices, // Kept in case we re-add the list later, but logic uses events now
  addLog,
  socket, // Add socket to props
  devModeActive // Add devModeActive to props
}) {

  // Real Transmission States
  const [discoveryState, setDiscoveryState] = useState('idle'); // idle, scanning, advertising, found, connected, error
  const [transferState, setTransferState] = useState('idle'); // idle, sending, receiving, complete

  // Auto-Scan Logic
  useEffect(() => {
    let scanInterval;
    if (mode === 'sender' && !isScanning && discoveryState === 'idle' && isConnected) {
      // Only start auto-scan if socket is connected
      onScanNetworks();
    }

    // Safety retry: if idle for too long in sender mode, try again
    if (mode === 'sender' && discoveryState === 'idle' && isConnected) {
      scanInterval = setInterval(() => {
        if (!isScanning) onScanNetworks();
      }, 5000);
    }
    return () => clearInterval(scanInterval);
  }, [mode, isScanning, discoveryState, onScanNetworks, isConnected]);

  // Socket Event Listeners
  useEffect(() => {
    if (!socket) return;

    // Helper logging function
    const log = (msg) => {
      if (addLog) addLog(msg);
    };

    const handleDiscoveryStatus = (data) => {
      const { status, receiver_ip, error } = data;
      setDiscoveryState(status || 'idle');

      if (status === 'advertising') log(`Broadcasting presence on network...`);
      if (status === 'scanning') log(`Scanning for active receivers...`);
      if (status === 'found') log(`Receiver detected at ${receiver_ip}`);
      if (status === 'connected') log(`Secure connection established.`);
      if (status === 'error') log(`Discovery Error: ${error}`);
    };

    const handleTransmissionProgress = (data) => {
      const { status, filename, error } = data;
      if (status === 'sending' || status === 'receiving') {
        setTransferState(status);
      }
      if (status === 'complete') {
        setTransferState('complete');
        log(`Transmission of ${filename} successful.`);
      }
      if (status === 'error') {
        setTransferState('error');
        log(`Transmission Error: ${error}`);
      }
    };

    const handleTransferComplete = (data) => {
      const { filename, role } = data;
      if (role === 'receiver') {
        const videoUrl = `${apiUrl}/api/received/${filename}`;
        log(`Opening secured artifact: ${filename}`);
        window.open(videoUrl, '_blank', 'width=800,height=600');
      }
    };

    socket.on('discovery_status', handleDiscoveryStatus);
    socket.on('transmission_progress', handleTransmissionProgress);
    socket.on('transfer_complete', handleTransferComplete);

    return () => {
      socket.off('discovery_status', handleDiscoveryStatus);
      socket.off('transmission_progress', handleTransmissionProgress);
      socket.off('transfer_complete', handleTransferComplete);
    };
  }, [socket, apiUrl, addLog]);

  return (
    <div className="step-container">
      <div className="step-card step4-card">
        <div className="step-header">
          <h2 className="step-title">NEURAL HANDSHAKE <span style={{ color: 'var(--argent-orange)', fontSize: '0.6em' }}>[{mode.toUpperCase()}]</span></h2>
          <p className="step-description">
            {mode === 'sender' ? 'LOCATE TARGET DEVICE TO INITIATE DATA MIGRATION.' : 'OPEN FREQUENCIES FOR INCOMING TRANSMISSION.'}
          </p>
          {devModeActive && <div style={{ color: 'yellow', fontSize: '10px' }}>DEBUG MODE: {mode.toUpperCase()}</div>}
        </div>

        <div className="network-panel">
          {/* Status Display - The "Dynamic Cue" */}
          <div className={`connection-status-display ${discoveryState}`}>
            {discoveryState === 'idle' && (
              <span className="status-text blink">
                {mode === 'sender' ? 'READY TO SCAN' : 'AWAITING CONNECTION...'}
              </span>
            )}
            {(discoveryState === 'scanning' || discoveryState === 'advertising') && (
              <div style={{ width: '100%', height: '100%' }}>
                <SkeletonLoader type="panel" />
                <span className="status-overlay-text">
                  {mode === 'sender' ? 'SCANNING FREQUENCIES...' : 'BROADCASTING SIGNAL...'}
                </span>
              </div>
            )}
            {discoveryState === 'found' && (
              <div className="status-alert">
                <span className="alert-icon">⚠</span>
                <span className="alert-text">RECEIVER FOUND</span>
              </div>
            )}
            {discoveryState === 'connected' && <span className="status-text success">UPLINK ESTABLISHED</span>}

            {(discoveryState === 'found' || discoveryState === 'connected') && (
              <EnergyArc className="connection-arc" />
            )}
          </div>

          {/* Transmission Progress */}
          {transferState !== 'idle' && (
            <div className="transmission-status">
              <div className="hex-progress-bar">
                <div className="hex-progress-fill" style={{ width: '100%', animation: 'pulse-width 2s infinite' }}></div>
              </div>
              <p className="transmission-text">
                {transferState === 'sending' ? 'UPLOADING TO RECEIVER...' : 'DOWNLOADING ARTIFACT...'}
              </p>
            </div>
          )}
        </div>

        <div className="network-info">
          <div className="network-header">
            <p className="network-label">
              {mode === 'sender' ? 'Target Destination:' : 'Your Location:'}
            </p>
            {mode === 'sender' && (
              <button
                className="scan-button"
                onClick={onScanNetworks}
                disabled={isScanning || transferState === 'sending'}
                title="Refresh network"
              >
                {isScanning ? '⏳ Scanning...' : '🔄 Scan Network'}
              </button>
            )}
          </div>
          {/* Valid Network Info or Blank */}
          <p className="network-address">{networkInfo?.host || '---.---.---.---'}</p>
        </div>

        <button
          className={`connect-button ${isScanning ? 'disabled' : ''}`}
          onClick={mode === 'sender' ? onScanNetworks : null} // Sender triggers scan->send, Receiver just waits
          disabled={isScanning || discoveryState === 'connected'}
        >
          <span className="button-icon">{mode === 'sender' ? '→' : '●'}</span>
          <span className="button-text">
            {mode === 'sender' ? 'INITIATE CONNECTION' : 'AWAITING UPLINK'}
          </span>
        </button>

      </div>
    </div>
  );
}

export default Step4;

