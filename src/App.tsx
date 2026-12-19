import React, { useEffect } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { StationPage } from './pages/StationPage';
import { CatalogsPage } from './pages/CatalogsPage';
import { HowToPlayPage } from './pages/HowToPlayPage';
import { QAGamePage } from './pages/QAGamePage';
import { LettersGamePage } from './pages/LettersGamePage';
import { MafiaGamePage } from './pages/MafiaGamePage';
import { BoxOfLiesPage } from './pages/BoxOfLiesPage';
import { OutsiderGamePage } from './pages/OutsiderGamePage';
import { BombGamePage } from './pages/BombGamePage';
import { SpectrumGamePage } from './pages/SpectrumGamePage';
import { WhoAmIGamePage } from './pages/WhoAmIGamePage';
import { CodeRadarPage } from './pages/CodeRadarPage';
import { ChatPlayPage } from './pages/ChatPlayPage';
import { MyGamesPage } from './pages/MyGamesPage';
import { TopUpPage } from './pages/TopUpPage';
import { HelpCenterPage } from './pages/HelpCenterPage';
import { StudioPage } from './pages/StudioPage';
import { LoginPage } from './pages/LoginPage';
import { LegalPage } from './pages/LegalPage';
import { ToastContainer } from './components/ToastContainer';
import { CookieBanner } from './components/CookieBanner';

const ScrollToTop: React.FC = () => {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return null;
};

export function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/arena" element={<StationPage />} />
        <Route path="/station" element={<StationPage />} />
        <Route path="/station/" element={<StationPage />} />
        <Route path="/catalogs" element={<CatalogsPage />} />
        <Route path="/how-to-play" element={<HowToPlayPage />} />
        <Route path="/games/qa/play" element={<QAGamePage />} />
        <Route path="/games/letters/play" element={<LettersGamePage />} />
        <Route path="/games/mafia/play" element={<MafiaGamePage />} />
        <Route path="/games/lies/play" element={<BoxOfLiesPage />} />
        <Route path="/games/outsider/play" element={<OutsiderGamePage />} />
        <Route path="/games/bomb/play" element={<BombGamePage />} />
        <Route path="/games/scale/play" element={<SpectrumGamePage />} />
        <Route path="/games/whoami/play" element={<WhoAmIGamePage />} />
        <Route path="/games/radar/play" element={<CodeRadarPage />} />
        <Route path="/chat-play" element={<ChatPlayPage />} />
        <Route path="/chat-play/*" element={<ChatPlayPage />} />
        <Route path="/mygames" element={<MyGamesPage />} />
        <Route path="/topup" element={<TopUpPage />} />
        <Route path="/helpcenter" element={<HelpCenterPage />} />
        <Route path="/helpcenter/*" element={<HelpCenterPage />} />
        <Route path="/studio" element={<StudioPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/terms-and-conditions" element={<LegalPage kind="terms" />} />
        <Route path="/privacy-policy" element={<LegalPage kind="privacy" />} />
        <Route path="/delete-account" element={<LegalPage kind="delete" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastContainer />
      <CookieBanner />
    </>
  );
}

export default App;
