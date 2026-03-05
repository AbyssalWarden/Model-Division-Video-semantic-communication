import React from 'react';
import './GlitchText.css';

const GlitchText = ({ text, as = 'span', className = '', ...props }) => {
    const Component = as;
    return (
        <Component className={`glitch-wrapper ${className}`} {...props}>
            <span className="glitch-text" data-text={text}>
                {text}
            </span>
        </Component>
    );
};

export default GlitchText;
