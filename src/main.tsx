import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import { Theme } from '@astryxdesign/core/theme';
import './index.css';
import { defaultThemeSlug, themes } from './astryx-themes';
import App from './App.tsx';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <Theme theme={themes[defaultThemeSlug]} mode="system">
      <InternationalizationProvider locale="vi-VN" messages={{ 'vi-VN': viVN }}>
        <App />
      </InternationalizationProvider>
    </Theme>
  </StrictMode>,
);
