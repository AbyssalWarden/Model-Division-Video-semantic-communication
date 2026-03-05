import React, { useEffect, useRef, useState } from 'react';
import './LogPanel.css';

function LogPanel({ logs, onDevModeChange, isActive }) {
  const logEndRef = useRef(null);
  const [isVisible, setIsVisible] = useState(true);
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [devModeActive, setDevModeActive] = useState(isActive || false);

  // Sync with prop if it changes
  useEffect(() => {
    if (typeof isActive !== 'undefined') {
      setDevModeActive(isActive);
    }
  }, [isActive]);

  // Notify parent when dev mode changes from internal click
  const handleDevToggle = () => {
    const newState = !devModeActive;
    setDevModeActive(newState);
    if (onDevModeChange) {
      onDevModeChange(newState);
    }
  };

  useEffect(() => {
    if (isVisible) {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, isVisible]);

  const filteredLogs = logs.filter(log => {
    const matchesFilter = filter === 'all' ||
      (filter === 'success' && (log.message.includes('SUCCESS') || log.message.includes('SENT'))) ||
      (filter === 'error' && log.message.toLowerCase().includes('error')) ||
      (filter === 'info' && !log.message.toLowerCase().includes('error') && !log.message.includes('SUCCESS'));

    const matchesSearch = searchTerm === '' ||
      log.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.timestamp.includes(searchTerm);

    return matchesFilter && matchesSearch;
  });

  const getLogType = (message) => {
    if (message.includes('SUCCESS') || message.includes('SENT')) return 'success';
    if (message.toLowerCase().includes('error')) return 'error';
    return 'info';
  };

  return (
    <div className="log-panel">
      <div className="log-header">
        <div className="log-header-left">
          <span className="log-title">Activity Log</span>
          <span className="log-count">{logs.length}</span>
          <button
            className={`dev-mode-button ${devModeActive ? 'active' : ''}`}
            onClick={handleDevToggle}
            title={devModeActive ? 'Disable Dev Mode' : 'Enable Dev Mode'}
          >
            <span className="dev-mode-icon">⚙</span>
            <span className="dev-mode-label">Dev</span>
          </button>
        </div>
        <div className="log-header-right">
          <input
            type="text"
            className="log-search"
            placeholder="Search logs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <div className="log-filters">
            <button
              className={`filter-button ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All
            </button>
            <button
              className={`filter-button ${filter === 'success' ? 'active' : ''}`}
              onClick={() => setFilter('success')}
            >
              Success
            </button>
            <button
              className={`filter-button ${filter === 'error' ? 'active' : ''}`}
              onClick={() => setFilter('error')}
            >
              Errors
            </button>
            <button
              className={`filter-button ${filter === 'info' ? 'active' : ''}`}
              onClick={() => setFilter('info')}
            >
              Info
            </button>
          </div>
          <button
            className="toggle-button"
            onClick={() => setIsVisible(!isVisible)}
            title={isVisible ? 'Collapse' : 'Expand'}
          >
            {isVisible ? '▼' : '▲'}
          </button>
        </div>
      </div>
      {isVisible && (
        <div className="log-content">
          {filteredLogs.length === 0 ? (
            <div className="log-empty">
              {searchTerm ? 'No logs match your search' : 'No activity yet'}
            </div>
          ) : (
            filteredLogs.map((log, index) => {
              const logType = getLogType(log.message);
              return (
                <div key={index} className={`log-entry log-entry-${logType} ${devModeActive ? 'dev-mode' : ''}`}>
                  <span className="log-time">{log.timestamp}</span>
                  <span className="log-message">
                    {log.message}
                    {devModeActive && (
                      <span className="dev-mode-info">
                        <span className="dev-separator">|</span>
                        <span className="dev-index">#{index}</span>
                        <span className="dev-separator">|</span>
                        <span className="dev-type">{logType}</span>
                      </span>
                    )}
                  </span>
                </div>
              );
            })
          )}
          <div ref={logEndRef} />
        </div>
      )}
    </div>
  );
}

export default LogPanel;

