import { SplashScreen, Stack, DarkTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import 'react-native-reanimated';
import { WIDE_EDITOR_WIDTH } from '@/components/editor/DesktopWorkspace';

import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  const [fontLoaded, error] = useFonts({
    'Bricolage': require('../assets/fonts/BricolageGrotesque_72pt-ExtraBold.ttf'),
    'RadioCanadaBig': require('../assets/fonts/RadioCanadaBig-Regular.ttf'),
    'RadioCanadaBig-Medium': require('../assets/fonts/RadioCanadaBig-Medium.ttf'),
    'RadioCanadaBig-Semibold': require('../assets/fonts/RadioCanadaBig-SemiBold.ttf'),
    'RadioCanadaBig-Bold': require('../assets/fonts/RadioCanadaBig-Bold.ttf')
  })

  useEffect(() => {
    if (error) throw error;
  }, [error])

  useEffect(() => {
    if (fontLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontLoaded])

  if (!fontLoaded && Platform.OS !== 'web') {
    return null;
  }
  return <RootLayoutNav />
}
function RootLayoutNav() {
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (Platform.OS === 'android') {
      SystemUI.setBackgroundColorAsync('#1d1d1d');
    }
  }, []);
  return (
    <ThemeProvider value={DarkTheme}>
      <Stack 

      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#1d1d1d' },
      }}
      >
      <Stack.Screen 
        name="(tabs)" 
        options={{ headerShown: false }} 
      />
      <Stack.Screen 
        name="editor" 
        options={{ 
        presentation: Platform.OS !== 'web' && width >= WIDE_EDITOR_WIDTH ? 'fullScreenModal' : 'modal',
        title: 'Modal',
        }} 
      />
      </Stack>
      <StatusBar style="light" />
    </ThemeProvider>
  );
}
