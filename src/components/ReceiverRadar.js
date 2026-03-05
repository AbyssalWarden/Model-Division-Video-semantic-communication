import React, { useEffect, useRef, useState } from 'react';
import './ReceiverRadar.css';

function ReceiverRadar({ senders, isScanning, onConnectToSender }) {
  const canvasRef = useRef(null);
  const animationFrameRef = useRef(null);
  const positionsRef = useRef([]);
  const [hovered, setHovered] = useState(null);

  useEffect(() => {

    const animate = () => {
      if (!canvasRef.current) return;
      
      // animation timing uses current time directly where needed
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;

    // Clear the canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw radar background
    ctx.beginPath();
    ctx.arc(centerX, centerY, canvas.width / 2 - 10, 0, 2 * Math.PI);
    ctx.strokeStyle = '#2196F3';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw concentric circles
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(centerX, centerY, (canvas.width / 2 - 10) * (i / 3), 0, 2 * Math.PI);
      ctx.strokeStyle = 'rgba(33, 150, 243, 0.3)';
      ctx.stroke();
    }

    // Draw scanning lines if actively scanning
    if (isScanning) {
      const time = Date.now() / 1000;
      const mainAngle = (time % 2) * Math.PI;
      
      // Draw main scanning line
      ctx.beginPath();
      ctx.moveTo(centerX, centerY);
      ctx.lineTo(
        centerX + Math.cos(mainAngle) * (canvas.width / 2 - 10),
        centerY + Math.sin(mainAngle) * (canvas.width / 2 - 10)
      );
      ctx.strokeStyle = 'rgba(33, 150, 243, 0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw secondary scanning lines
      for (let i = 1; i <= 3; i++) {
        const offset = (i * Math.PI / 8);
        const secondaryAngle = mainAngle - offset;
        
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(
          centerX + Math.cos(secondaryAngle) * (canvas.width / 2 - 10),
          centerY + Math.sin(secondaryAngle) * (canvas.width / 2 - 10)
        );
        ctx.strokeStyle = `rgba(33, 150, 243, ${0.2 - (i * 0.05)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Draw circular scanning line
      const circleRadius = (canvas.width / 4);
      const circleX = centerX + Math.cos(mainAngle * 2) * circleRadius;
      const circleY = centerY + Math.sin(mainAngle * 2) * circleRadius;
      
      ctx.beginPath();
      ctx.arc(circleX, circleY, 5, 0, 2 * Math.PI);
      ctx.fillStyle = '#2196F3';
      ctx.fill();
      
      // Add trail effect
      ctx.beginPath();
      ctx.arc(circleX, circleY, 8, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(33, 150, 243, 0.3)';
      ctx.fill();

      // Draw scanning arc with gradient
      const gradient = ctx.createConicalGradient(centerX, centerY, mainAngle);
      gradient.addColorStop(0, 'rgba(33, 150, 243, 0.2)');
      gradient.addColorStop(0.5, 'rgba(33, 150, 243, 0.1)');
      gradient.addColorStop(1, 'rgba(33, 150, 243, 0)');
      
      ctx.beginPath();
      ctx.arc(centerX, centerY, canvas.width / 2 - 10, mainAngle - Math.PI/2, mainAngle);
      ctx.strokeStyle = gradient;
      ctx.lineWidth = canvas.width / 4;
      ctx.stroke();
    }

    // Draw detected senders
    positionsRef.current = [];
    senders.forEach((sender, index) => {
      const angle = (index / (senders.length || 1)) * 2 * Math.PI;
      const distance = canvas.width / 4;
      const x = centerX + Math.cos(angle) * distance;
      const y = centerY + Math.sin(angle) * distance;

      // Store position for hit testing
      positionsRef.current.push({ x, y, sender, index });

      // Draw sender dot
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, 2 * Math.PI);
      ctx.fillStyle = '#4CAF50';
      ctx.fill();

      // Add glow effect
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, 2 * Math.PI);
      ctx.fillStyle = 'rgba(76, 175, 80, 0.3)';
      ctx.fill();

      // Draw sender info (small label)
      ctx.fillStyle = '#fff';
      ctx.font = '12px Arial';
      ctx.textAlign = 'center';
      const label = sender.name || sender.id || sender.ip || sender.host || '';
      ctx.fillText(label, x, y + 20);
    });
      
      // Request next animation frame
      animationFrameRef.current = requestAnimationFrame(animate);
    };

    // Start animation
    animate();

    // Cleanup
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [senders, isScanning]);

  // Mouse handling for tooltip
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const mouseX = (e.clientX - rect.left) * scaleX;
      const mouseY = (e.clientY - rect.top) * scaleY;

      let found = null;
      for (const p of positionsRef.current) {
        const dx = mouseX - p.x;
        const dy = mouseY - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= 12) { // hit radius
          found = { sender: p.sender, x: e.clientX - rect.left, y: e.clientY - rect.top };
          break;
        }
      }

      if (found) {
        setHovered(found);
        if (canvas) canvas.style.cursor = 'pointer';
      } else {
        setHovered(null);
        if (canvas) canvas.style.cursor = 'default';
      }
    };

    const handleLeave = () => {
      setHovered(null);
      if (canvas) canvas.style.cursor = 'default';
    };

    const handleClick = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const mouseX = (e.clientX - rect.left) * scaleX;
      const mouseY = (e.clientY - rect.top) * scaleY;

      for (const p of positionsRef.current) {
        const dx = mouseX - p.x;
        const dy = mouseY - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= 12) {
          // Found a dot; trigger connect handler if provided
          try {
            if (onConnectToSender) {
              const ip = p.sender.ip || p.sender.host || p.sender.address || p.sender.ip_address;
              onConnectToSender({ ip });
            }
          } catch (err) {
            console.error('Connect-to-sender error', err);
          }
          break;
        }
      }
    };

  canvas.addEventListener('mousemove', handleMove);
  canvas.addEventListener('mouseleave', handleLeave);
  canvas.addEventListener('click', handleClick);

    return () => {
      canvas.removeEventListener('mousemove', handleMove);
      canvas.removeEventListener('mouseleave', handleLeave);
      canvas.removeEventListener('click', handleClick);
    };
  }, [onConnectToSender]);

  return (
    <div className="radar-container">
      <canvas
        ref={canvasRef}
        width={400}
        height={400}
        className="radar-canvas"
      />
      {hovered && (
        <div
          className="radar-tooltip"
          style={{ left: hovered.x + 10, top: hovered.y + 10 }}
        >
          <div style={{fontWeight: 600}}>{hovered.sender.name || hovered.sender.id || hovered.sender.ip || hovered.sender.host}</div>
          {hovered.sender.id && <div style={{fontSize: 12, opacity: 0.9}}>ID: {hovered.sender.id}</div>}
          {hovered.sender.ip && <div style={{fontSize: 12, opacity: 0.9}}>IP: {hovered.sender.ip}</div>}
        </div>
      )}
      {isScanning && (
        <div className="scanning-status">
          Scanning for senders...
        </div>
      )}
      {senders.length > 0 && (
        <div className="senders-list">
          <h3>Available Senders:</h3>
          <ul>
            {senders.map((sender, index) => (
              <li key={index}>
                {sender.host}:{sender.port}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default ReceiverRadar;