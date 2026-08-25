import React from 'https://esm.sh/react@18';
import { useApp } from './AppContext.js';
import { BackArrowIcon, RestartIcon, ExitIcon } from './Icons.js';

export const ScreenHeader = ({ title = "Text To Sign Language" }) => {
  const { setActiveScreen, restartSequence } = useApp();

  return (
    <div className="screen-top-bar">
      <div className="left-group">
        <button 
          className="icon-btn-ghost" 
          onClick={() => setActiveScreen('home')}
          title="Back to Home"
          aria-label="Back"
        >
          <BackArrowIcon size={20} />
        </button>
        <h2 className="screen-page-title">{title}</h2>
      </div>

      <div className="header-actions-group">
        <button 
          className="header-action-btn"
          onClick={restartSequence}
          title="Replay signing from beginning"
        >
          <RestartIcon size={16} />
          <span>Restart</span>
        </button>

        <button 
          className="header-action-btn"
          onClick={() => setActiveScreen('home')}
          title="Exit to home"
        >
          <ExitIcon size={16} />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
};
