import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { Layout } from './components/Layout.tsx';
import { TodayPage } from './pages/Today.tsx';
import { PracticePage } from './pages/Practice.tsx';
import { AnswerPage } from './pages/Answer.tsx';
import { ConversationPage } from './pages/Conversation.tsx';
import { SoundPage } from './pages/Sound.tsx';
import { ExpressionsPage } from './pages/Expressions.tsx';
import { ReviewPage } from './pages/Review.tsx';
import { ProgressPage } from './pages/Progress.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { PrepPage } from './pages/Prep.tsx';
import { warmVoices } from './lib/tts.ts';

warmVoices();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<TodayPage />} />
          <Route path="practice" element={<PracticePage />} />
          <Route path="practice/answer/:questionId" element={<AnswerPage />} />
          <Route path="exercise/:exerciseId" element={<AnswerPage />} />
          <Route path="practice/conversation/:scenarioId" element={<ConversationPage />} />
          <Route path="conversation/:conversationId" element={<ConversationPage />} />
          <Route path="practice/sound" element={<SoundPage />} />
          <Route path="expressions" element={<ExpressionsPage />} />
          <Route path="expressions/review" element={<ReviewPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="prep" element={<PrepPage />} />
          <Route path="*" element={<div className="text-body">Page not found.</div>} />
        </Route>
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
