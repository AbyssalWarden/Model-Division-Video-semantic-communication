import React, { useMemo, useState } from 'react';
import './Step.css';

const MODE_DEFINITIONS = [
  {
    id: 'sender',
    number: 'UNIT-01',
    title: 'SENDER',
    description: 'Rip and tear until it is done. Transmit the rage.',
    spectrum: ['Rage', 'Strength', 'Speed'],
    glyph: (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="sender-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#CE1313" />
            <stop offset="100%" stopColor="#FF6600" />
          </linearGradient>
        </defs>
        <path
          d="M32 4 L56 20 V44 L32 60 L8 44 V20 Z"
          fill="url(#sender-gradient)"
          stroke="var(--doom-red)"
          strokeWidth="1.5"
        />
        <path d="M20 20 L44 44 M44 20 L20 44" stroke="#000" strokeWidth="4" />
      </svg>
    ),
  },
  {
    id: 'receiver',
    number: 'UNIT-02',
    title: 'RECEIVER',
    description: 'Accept the offering and open the portal.',
    spectrum: ['Power', 'Dominion', 'Hell'],
    glyph: (
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="receiver-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4B0082" />
            <stop offset="100%" stopColor="#000" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="28" fill="none" stroke="var(--doom-red)" strokeWidth="2" />
        <path d="M32 10 L40 28 L60 32 L40 36 L32 54 L24 36 L4 32 L24 28 Z" fill="var(--doom-red)" />
      </svg>
    ),
  },
];

function Step1({ onModeSelect }) {
  const [selectedMode, setSelectedMode] = useState(null);
  const modeCards = useMemo(() => MODE_DEFINITIONS, []);

  const handleModeClick = (modeId) => {
    setSelectedMode(modeId);
    setTimeout(() => {
      onModeSelect(modeId);
    }, 400); // Slightly longer for dramatic effect
  };

  return (
    <div className="step-container">
      <div className="step-card step1-card">
        <h2 className="step-title" style={{ fontFamily: 'Impact', color: 'var(--uac-white)' }}>CHOOSE ROLE</h2>
        <p className="step-description">
          Select your role in the battles to come.
        </p>

        <div className="mode-selection">
          {modeCards.map((mode) => (
            <div
              key={mode.id}
              className={`mode-card ${selectedMode === mode.id ? 'selected' : ''}`}
              onClick={() => handleModeClick(mode.id)}
              style={{
                borderColor: selectedMode === mode.id ? 'var(--stand-pink)' : 'var(--stand-gold)',
                background: selectedMode === mode.id ? 'rgba(75, 0, 130, 0.4)' : 'rgba(0,0,0,0.4)'
              }}
            >
              <div className="mode-holo">
                <span className="mode-holo-ring" style={{ borderColor: 'var(--stand-gold)' }} />
                <span className="mode-holo-core" />
                <div className="mode-icon" aria-hidden="true">
                  {mode.glyph}
                </div>
              </div>
              <div className="mode-meta">
                <div className="mode-chip" style={{ background: 'var(--doom-red)', color: '#fff', borderColor: 'var(--argent-orange)' }}>{mode.number}</div>
                <h3 className="mode-title" style={{ fontFamily: 'Impact' }}>{mode.title}</h3>
                <p className="mode-description">{mode.description}</p>
              </div>
              <div className="mode-spectrum">
                {mode.spectrum.map((item) => (
                  <div key={item} className="spectrum-pulse">
                    <span className="pulse-dot" style={{ background: 'var(--stand-gold)' }} />
                    <span className="pulse-label" style={{ color: 'var(--stand-teal)' }}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default Step1;
