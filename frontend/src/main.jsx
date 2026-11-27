import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles/global.css';
import './styles/components.css';

import { captureVerificationToken } from './utils/verification';
const verificationToken = captureVerificationToken(window);
if (window.location.pathname !== '/verify-email') {
  const fonts = document.createElement('link');
  fonts.rel = 'stylesheet';
  fonts.href = 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&family=DM+Sans:wght@300;400;500;600&display=swap';
  document.head.appendChild(fonts);
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App verificationToken={verificationToken} />
    </BrowserRouter>
  </React.StrictMode>
);