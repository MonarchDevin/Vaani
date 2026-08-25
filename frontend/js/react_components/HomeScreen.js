import React from 'https://esm.sh/react@18';
import { useApp } from './AppContext.js';
import { TopHeader } from './TopHeader.js';
import { TextSignCardIcon, SignTextCardIcon, ArrowRightIcon } from './Icons.js';

export const HomeScreen = () => {
  const { setActiveScreen } = useApp();

  return (
    <div className="screen-container">
      <TopHeader />

      <h2 className="section-subtitle">Choose an Option</h2>

      <div className="option-cards-container">
        {/* Option 1: Text To Sign Language */}
        <div 
          className="option-card card-lavender"
          onClick={() => setActiveScreen('translator')}
          role="button"
          tabIndex={0}
        >
          <div className="card-icon-badge">
            <TextSignCardIcon size={32} />
          </div>
          <div className="card-content">
            <h3 className="card-title-text">Text To Sign Language</h3>
            <p className="card-desc-text">Type a sentence and see it in sign language</p>
          </div>
          <div className="card-arrow">
            <ArrowRightIcon size={20} />
          </div>
        </div>

        {/* Option 2: Sign Language To Text */}
        <div 
          className="option-card card-mint"
          onClick={() => setActiveScreen('sign_to_text')}
          role="button"
          tabIndex={0}
        >
          <div className="card-icon-badge">
            <SignTextCardIcon size={32} />
          </div>
          <div className="card-content">
            <h3 className="card-title-text">Sign Language To Text</h3>
            <p className="card-desc-text">Use sign language and get text translation</p>
          </div>
          <div className="card-arrow">
            <ArrowRightIcon size={20} />
          </div>
        </div>
      </div>
    </div>
  );
};
