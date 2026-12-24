import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import { ThemeProvider } from './components/ThemeProvider';
import Landing from './views/Landing';
import './App.css';

const App = lazy(() => import('./App'));

function Home() {
    const { hash, search } = useLocation();
    // Preserve bookmarks from when the AWS dashboard was the home page.
    if (['#cheatsheets', '#practice-questions', '#interactive-diagram'].includes(hash)) {
        return <Navigate replace to={{ pathname: '/aws/clf-c02', search, hash }} />;
    }
    return <Landing />;
}

export default function Workspace() {
    return (
        <BrowserRouter>
            <ThemeProvider>
                <ErrorBoundary>
                    <Suspense fallback={<main className="page" role="status">Loading study workspace…</main>}>
                        <Routes>
                            <Route path="/" element={<Home />} />
                            <Route path="/certifications" element={<Landing searchFirst />} />
                            <Route path="*" element={<App />} />
                        </Routes>
                    </Suspense>
                </ErrorBoundary>
            </ThemeProvider>
        </BrowserRouter>
    );
}
