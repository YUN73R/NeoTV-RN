import React from 'react';
import { ThemeProvider } from './src/context/ThemeContext';
import { MusicProvider } from './src/context/MusicContext';
import { AuthProvider } from './src/context/AuthContext';
import { FocusTrackerProvider } from './src/focus';
import Navigation from './src/navigation/Navigation';

const App: React.FC = () => {
  return (
    <FocusTrackerProvider>
      <ThemeProvider>
        <AuthProvider>
          <MusicProvider>
            <Navigation />
          </MusicProvider>
        </AuthProvider>
      </ThemeProvider>
    </FocusTrackerProvider>
  );
};

export default App;