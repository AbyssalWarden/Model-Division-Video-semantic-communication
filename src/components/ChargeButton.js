import React, { useState, useRef } from 'react';
import './Interactions.css';

const ChargeButton = ({ onClick, children, className = '', duration = 1000, disabled = false, ...props }) => {
    const [progress, setProgress] = useState(0);
    const [isCharging, setIsCharging] = useState(false);
    const requestRef = useRef();
    const startTimeRef = useRef();

    const animate = (time) => {
        if (!startTimeRef.current) startTimeRef.current = time;
        const deltaTime = time - startTimeRef.current;
        const newProgress = Math.min((deltaTime / duration) * 100, 100);

        setProgress(newProgress);

        if (newProgress < 100) {
            requestRef.current = requestAnimationFrame(animate);
        } else {
            // Charged complete
            setIsCharging(false);
            if (onClick) onClick();
            setProgress(0); // Reset after action
        }
    };

    const handleMouseDown = (e) => {
        if (disabled) return;
        setIsCharging(true);
        startTimeRef.current = null;
        requestRef.current = requestAnimationFrame(animate);

        // Optional: Trigger Haptic loop here if API allows
        if (navigator.vibrate) navigator.vibrate(50);
    };

    const handleMouseUp = () => {
        cancelAnimationFrame(requestRef.current);
        setIsCharging(false);
        setProgress(0);
        startTimeRef.current = null;
    };

    const handleMouseLeave = () => {
        if (isCharging) handleMouseUp();
    };

    return (
        <button
            className={`charge-btn ${className} ${isCharging ? 'charging' : ''}`}
            onMouseDown={handleMouseDown}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            onTouchStart={handleMouseDown}
            onTouchEnd={handleMouseUp}
            disabled={disabled}
            {...props}
            style={{
                ...props.style,
                position: 'relative',
                userSelect: 'none'
            }}
        >
            <div
                className="charge-fill"
                style={{
                    width: `${progress}%`,
                    backgroundColor: progress >= 100 ? '#fff' : 'rgba(206, 19, 19, 0.5)'
                }}
            />
            <span style={{ position: 'relative', zIndex: 2 }}>{children}</span>
        </button>
    );
};

export default ChargeButton;
