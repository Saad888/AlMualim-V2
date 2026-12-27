import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import 'semantic-ui-css/semantic.min.css';
import '@fontsource/raleway/300.css';
import '@fontsource/raleway/400.css';
import '@fontsource/raleway/700.css';
import '@fontsource/scheherazade-new/400.css';
import './styles/globals.css';
import Header from './components/Header';
import { FullPageLoader } from './components/common';
import * as Public from './pages/public';

const Admin = lazy(() => import('./pages/admin'));
const Login = lazy(() => import('./pages/login'));

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <div className="page">
      <Header />
      <Suspense fallback={<FullPageLoader />}>
        <Routes>
          <Route path="/" element={<Public.Home />} />
          <Route path="/surah" element={<Public.SurahList />} />
          <Route path="/surah/:id" element={<Public.Surah />} />
          <Route path="/prophets" element={<Public.ProphetList />} />
          <Route path="/prophets/:name" element={<Public.Prophet />} />
          <Route path="/topics" element={<Public.TopicList />} />
          <Route path="/topics/:name" element={<Public.Topic />} />
          <Route path="/history" element={<Public.History />} />
          <Route path="/search" element={<Public.Search />} />
          <Route path="/about" element={<Public.About />} />
          <Route path="/notes/:id" element={<Public.Note />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin/*" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </div>
  </BrowserRouter>
);
