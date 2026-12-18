import { Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Colors } from '@/constants/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors['dark'].tint,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarShowLabel: false,
        tabBarIconStyle: {
          paddingTop: 0
        },
        tabBarStyle: {
          padding: 10,
        },
        tabBarItemStyle: {
          paddingTop: 5
        }
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color == null || typeof color === 'number' ? Colors.dark.tint : color} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Designs',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="folder.fill" color={color == null || typeof color === 'number' ? Colors.dark.tint : color} />,
        }}
      />
    </Tabs>
  );
}
