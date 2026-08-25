import React from 'https://esm.sh/react@18';
import { AppProvider, useApp } from './AppContext.js';
import { HomeScreen } from './HomeScreen.js';
import { TranslatorScreen } from './TranslatorScreen.js';
import { SignToTextScreen } from './SignToTextScreen.js';
import { SettingsModal } from './SettingsModal.js';

const MainRouter = () => {
  const { activeScreen } = useApp();

  return (
    <div className="mobile-app-wrapper">
      {activeScreen === 'home' && <HomeScreen />}
      {activeScreen === 'translator' && <TranslatorScreen />}
      {activeScreen === 'sign_to_text' && <SignToTextScreen />}
      <SettingsModal />
    </div>
  );
};

export const App = () => {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
};
