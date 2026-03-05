import React, { useState, useEffect } from 'react';

const RUNES = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ☠ψΩΣΠ§";

const RuneText = ({ text, className = '', onComplete }) => {
    const [display, setDisplay] = useState('');

    useEffect(() => {
        let iteration = 0;
        const interval = setInterval(() => {
            setDisplay(
                text
                    .split("")
                    .map((letter, index) => {
                        if (index < iteration) {
                            return text[index];
                        }
                        return RUNES[Math.floor(Math.random() * RUNES.length)];
                    })
                    .join("")
            );

            if (iteration >= text.length) {
                clearInterval(interval);
                if (onComplete) onComplete();
            }

            iteration += 1 / 3; // Slower reveal speed
        }, 30);

        return () => clearInterval(interval);
    }, [text, onComplete]);

    return <span className={className}>{display}</span>;
};

export default RuneText;
