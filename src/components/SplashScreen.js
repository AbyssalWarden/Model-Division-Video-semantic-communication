import React, { useState } from 'react';
import markIcon from '../assets/start/mark.png';

const SplashScreen = ({ onStart }) => {
    const [faded, setFaded] = useState(false);

    // Auto-fade in logic if needed, but for now we just show it.

    const handleClick = () => {
        setFaded(true);
        setTimeout(() => {
            onStart();
        }, 500); // Wait for fade out animation
    };

    return (
        <div
            onClick={handleClick}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100vw',
                height: '100vh',
                backgroundColor: '#000',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                zIndex: 9999,
                cursor: 'pointer',
                opacity: faded ? 0 : 1,
                transition: 'opacity 0.5s ease-out',
            }}
        >
            <div
                className="splash-icon-container"
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    animation: 'pulse-glow 2s infinite ease-in-out'
                }}
            >
                <img
                    src={markIcon}
                    alt="Mark of the Slayer"
                    style={{
                        width: '600px',
                        height: 'auto',
                        filter: 'drop-shadow(0 0 10px #CE1313)'
                    }}
                />
                <p style={{
                    color: '#555',
                    fontFamily: "'Courier New', monospace",
                    marginTop: '20px',
                    letterSpacing: '5px',
                    fontSize: '0.8rem'
                }}>
                    CLICK TO INITIALIZE
                </p>
            </div>

            <style>{`
        @keyframes pulse-glow {
          0% { transform: scale(1); filter: drop-shadow(0 0 7px #CE1313); }
          50% { transform: scale(1.05); filter: drop-shadow(0 0 15px #FF6600); }
          100% { transform: scale(1); filter: drop-shadow(0 0 7px #CE1313); }
        }
      `}</style>
        </div>
    );
};

export default SplashScreen;
