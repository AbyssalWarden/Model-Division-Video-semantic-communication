import React from 'react';
import './Step.css';

const EnergyArc = ({ className = '' }) => {
    return (
        <div className={`energy-arc-container ${className}`}>
            <svg className="energy-svg" viewBox="0 0 100 20" preserveAspectRatio="none">
                <path
                    d="M0,10 Q25,0 50,10 T100,10"
                    className="arc-path"
                />
                <path
                    d="M0,10 Q25,20 50,10 T100,10"
                    className="arc-path secondary"
                />
            </svg>
        </div>
    );
};

export default EnergyArc;
