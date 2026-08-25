import React, { useState } from 'https://esm.sh/react@18';
import { useApp } from './AppContext.js';

export const RecordTypePill = () => {
  const { recordType, setRecordType } = useApp();
  const [isOpen, setIsOpen] = useState(false);

  const options = ['Sentence', 'Word-by-Word', 'Live Continuous'];

  return (
    <div className="record-type-container" style={{ position: 'relative' }}>
      <button 
        className="record-type-pill" 
        onClick={() => setIsOpen(!isOpen)}
        title="Select Record Type"
      >
        <span>Record Type: {recordType}</span>
        <span style={{ fontSize: '0.65rem' }}>▼</span>
      </button>

      {isOpen && (
        <div style={{
          position: 'absolute',
          top: '110%',
          left: '50%',
          transform: 'translateX(-50%)',
          background: '#ffffff',
          borderRadius: '12px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          border: '1px solid #eceef5',
          padding: '0.35rem',
          zIndex: 30,
          minWidth: '160px',
          display: 'flex',
          flexDirection: 'column',
          gap: '2px'
        }}>
          {options.map((opt) => (
            <button
              key={opt}
              style={{
                padding: '0.45rem 0.8rem',
                border: 'none',
                background: opt === recordType ? '#f2effe' : 'transparent',
                color: opt === recordType ? '#5e48e8' : '#1e1f2a',
                fontWeight: opt === recordType ? '700' : '500',
                borderRadius: '8px',
                fontSize: '0.8rem',
                textAlign: 'left',
                cursor: 'pointer'
              }}
              onClick={() => {
                setRecordType(opt);
                setIsOpen(false);
              }}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
