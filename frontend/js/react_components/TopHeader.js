import React from 'https://esm.sh/react@18';
import { useApp } from './AppContext.js';
import { HandLogoIcon, GearIcon } from './Icons.js';

export const TopHeader = () => {
  const { setIsSettingsOpen } = useApp();

  return (
    <header className="app-top-header">
      <div className="brand-group">
        <div className="brand-icon-wrapper">
          <HandLogoIcon size={40} />
        </div>
        <h1 className="brand-title">Sign Language<br />Translator</h1>
      </div>

      <button 
        className="icon-btn-ghost" 
        onClick={() => setIsSettingsOpen(true)}
        title="Settings & Configurations"
        aria-label="Settings"
      >
        <GearIcon size={22} />
      </button>
    </header>
  );
};
