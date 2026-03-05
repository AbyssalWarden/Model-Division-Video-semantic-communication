import React from 'react';
import './SkeletonLoader.css';

const SkeletonLoader = ({ type = 'panel' }) => {
    return (
        <div className={`skeleton-container ${type}`}>
            <div className="skeleton-header">
                <div className="skeleton-line title"></div>
                <div className="skeleton-line subtitle"></div>
            </div>
            <div className="skeleton-body">
                <div className="skeleton-box main-content"></div>
                <div className="skeleton-grid-lines"></div>
            </div>
            <div className="skeleton-footer">
                <div className="skeleton-line status"></div>
            </div>
        </div>
    );
};

export default SkeletonLoader;
