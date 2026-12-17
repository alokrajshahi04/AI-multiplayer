import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { App } from './App';
import { SampleRoom } from './pages/SampleRoom';
import { AuthProvider } from './store/auth';
import './styles.css';

const container = document.getElementById('root');
if (!container) throw new Error('missing #root');

createRoot(container).render(
    <StrictMode>
        <BrowserRouter>
            <Routes>
                <Route path="/demo" element={<SampleRoom />} />
                <Route path="/*" element={<AuthProvider><App /></AuthProvider>} />
            </Routes>
        </BrowserRouter>
    </StrictMode>,
);
