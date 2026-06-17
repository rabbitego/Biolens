import React from 'react';
import ReactDOM from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import App from './App';
import './styles/globals.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <Toaster
      position="bottom-right"
      toastOptions={{
        style: {
          background: '#161625',
          color: '#e8e8f5',
          border: '1px solid #1e1e32',
          borderRadius: '10px',
          fontSize: '13px',
          fontFamily: 'Space Grotesk, sans-serif',
        },
        success: { iconTheme: { primary: '#34d399', secondary: '#0a0a12' } },
        error: { iconTheme: { primary: '#fb7185', secondary: '#0a0a12' } },
      }}
    />
  </React.StrictMode>
);
