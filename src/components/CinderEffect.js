import React, { useEffect, useRef } from 'react';
import './CinderEffect.css';

const CinderEffect = () => {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        let animationFrameId;
        let particles = [];

        const resizeCanvas = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };

        window.addEventListener('resize', resizeCanvas);
        resizeCanvas();

        class Particle {
            constructor() {
                this.reset();
            }

            reset() {
                this.x = Math.random() * canvas.width;
                this.y = canvas.height + Math.random() * 100;
                this.size = Math.random() * 3 + 1;
                this.speedY = Math.random() * 1 + 0.5;
                this.speedX = Math.random() * 0.5 - 0.25;
                this.life = Math.random() * 100 + 50;
                this.opacity = Math.random() * 0.5 + 0.2;
                this.color = `rgba(255, ${Math.floor(Math.random() * 100)}, 0, ${this.opacity})`;
            }

            update() {
                this.x += this.speedX;
                this.y -= this.speedY;
                this.life--;
                this.opacity -= 0.005;

                // Turbulence
                this.x += Math.sin(this.life * 0.05) * 0.2;

                if (this.life <= 0 || this.opacity <= 0 || this.y < -10) {
                    this.reset();
                }
            }

            draw() {
                ctx.fillStyle = `rgba(255, ${Math.floor(Math.random() * 80)}, 0, ${this.opacity})`;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
                ctx.fill();

                // Glow
                ctx.shadowBlur = 10;
                ctx.shadowColor = "red";
            }
        }

        const initParticles = () => {
            const particleCount = 150;
            for (let i = 0; i < particleCount; i++) {
                particles.push(new Particle());
            }
        };

        const animate = () => {
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            particles.forEach(p => {
                p.update();
                p.draw();
            });

            animationFrameId = requestAnimationFrame(animate);
        };

        initParticles();
        animate();

        return () => {
            window.removeEventListener('resize', resizeCanvas);
            cancelAnimationFrame(animationFrameId);
        };
    }, []);

    return <canvas ref={canvasRef} className="cinder-canvas" />;
};

export default CinderEffect;
