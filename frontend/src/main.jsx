import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Tailwind: tema e base. Os estilos dos componentes são as classes no próprio JSX.
import './estilos/app.css';

import { App } from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
