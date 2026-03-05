import React, { useRef, useState } from 'react';
import './Interactions.css';

const MagneticButton = ({ children, className = '', strength = 20, onClick, ...props }) => {
    const btnRef = useRef(null);
    const [position, setPosition] = useState({ x: 0, y: 0 });

    const handleMouseMove = (e) => {
        const { clientX, clientY } = e;
        const { left, top, width, height } = btnRef.current.getBoundingClientRect();

        const centerX = left + width / 2;
        const centerY = top + height / 2;

        // Calculate distance from center
        const deltaX = clientX - centerX;
        const deltaY = clientY - centerY;

        // Apply magnetic pull (capped distance / strength)
        // We only move it if the mouse is relatively close (already handled by onMouseMove triggering only on hover usually, 
        // but for true magnetic feel we might want a wrapper. For simplicity, we just move it while hovering.)

        setPosition({
            x: deltaX * 0.4, // Sensitivity factor
            y: deltaY * 0.4
        });
    };

    const handleMouseLeave = () => {
        setPosition({ x: 0, y: 0 });
    };

    return (
        <div
            className={`magnetic-wrap ${className}`}
            ref={btnRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={onClick}
            style={{
                transform: `translate(${position.x}px, ${position.y}px)`
            }}
            {...props}
        >
            {children}
        </div>
    );
};

export default MagneticButton;
