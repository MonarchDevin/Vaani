import React from 'https://esm.sh/react@18';
import { ScreenHeader } from './ScreenHeader.js';
import { RecordTypePill } from './RecordTypePill.js';
import { VideoPlayerCanvas } from './VideoPlayerCanvas.js';
import { InputBottomSheet } from './InputBottomSheet.js';

export const TranslatorScreen = () => {
  return (
    <div className="screen-container">
      <ScreenHeader title="Text To Sign Language" />
      <RecordTypePill />
      <VideoPlayerCanvas />
      <InputBottomSheet />
    </div>
  );
};
