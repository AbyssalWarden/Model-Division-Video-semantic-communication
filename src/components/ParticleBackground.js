import React, { useEffect, useRef } from 'react';
import './ParticleBackground.css';

// Jojo Motif Colors
const MOTIF_COLORS = [
  '#D4AF37', // Gold
  '#4B0082', // Purple
  '#FF1493', // Pink
  '#40E0D0', // Teal
];

const SYMBOLS = ['🐞', '🤐', '💘', '🦋', '⭐'];

function ParticleBackground({ activityLevel = 0 }) {
  const canvasRef = useRef(null);
  const activityRef = useRef(activityLevel);

  useEffect(() => {
    activityRef.current = activityLevel;
  }, [activityLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    let animationFrameId;
    let particles = [];
    let width = window.innerWidth;
    let height = window.innerHeight;

    const createParticle = () => {
      return {
        x: Math.random() * width,
        y: height + Math.random() * 100, // Start below screen
        size: Math.random() * 20 + 10,
        speedY: Math.random() * 1 + 0.5,
        speedX: (Math.random() - 0.5) * 0.5,
        symbol: SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)],
        color: MOTIF_COLORS[Math.floor(Math.random() * MOTIF_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.05,
        opacity: Math.random() * 0.5 + 0.2,
      };
    };

    const initParticles = () => {
      particles = [];
      const count = Math.floor((width * height) / 15000); // Density based on screen size
      for (let i = 0; i < count; i++) {
        const p = createParticle();
        p.y = Math.random() * height; // Distribute initially
        particles.push(p);
      }
    };

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      initParticles();
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const drawParticles = () => {
      const liveActivity = Math.max(activityRef.current, 0);
      const activityBoost = liveActivity * 2; // Speed up when active

      ctx.clearRect(0, 0, width, height);

      particles.forEach((p) => {
        // Update
        p.y -= p.speedY + activityBoost;
        p.x += p.speedX + Math.sin(p.y * 0.01) * 0.5; // Wavy motion
        p.rotation += p.rotationSpeed;

        // Reset if off screen
        if (p.y < -50) {
          p.y = height + 50;
          p.x = Math.random() * width;
        }

        // Draw
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = p.opacity;
        ctx.font = `${p.size}px Arial`; // Using emoji font
        ctx.fillStyle = p.color;

        // Shadow for "Stand Aura" effect
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;

        ctx.fillText(p.symbol, -p.size / 2, p.size / 2);
        ctx.restore();
      });

      // Overlay a subtle gold dust
      if (Math.random() > 0.8) {
        ctx.fillStyle = '#FFD700';
        ctx.fillRect(Math.random() * width, Math.random() * height, 2, 2);
      }
    };

    const animate = () => {
      drawParticles();
      animationFrameId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return <canvas ref={canvasRef} className="particle-background" aria-hidden="true" />;
}

export default ParticleBackground;

