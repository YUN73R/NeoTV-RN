import React from 'react';
import { StyleSheet, ScrollView, Text } from 'react-native';
import { useTheme, SECONDARY_COLOR } from '../context/ThemeContext';
import { tabs } from '../config/config';
import FocusableView from '../layouts/FocusableView';
import FocusRegion from '../focus/FocusRegion';

interface TabBarProps {
  activeTab: string;
  onTabChange: (title: string) => void;
  /** 是否把本屏挂载时的初始焦点交给 tab 行。由所在屏决定，一屏最多一个 */
  initialFocus?: boolean;
}

const TabBar: React.FC<TabBarProps> = ({ activeTab, onTabChange, initialFocus = false }) => {
  const { theme } = useTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scrollView}
    >
      <FocusRegion
        id="tabs"
        autoFocus
        initialFocus={initialFocus}
        style={styles.tabsContainer}
      >
        {tabs.map((tab) => (
          <FocusableView
            key={tab.title}
            focusId={tab.title}
            style={[
              styles.tabButton,
              activeTab === tab.title && { backgroundColor: theme.accent },
            ]}
            focusBorderColor={SECONDARY_COLOR}
            onPress={() => onTabChange(tab.title)}
          >
            <Text
              style={[
                styles.tabText,
                { color: activeTab === tab.title ? 'white' : theme.text },
              ]}
            >
              {tab.title}
            </Text>
          </FocusableView>
        ))}
      </FocusRegion>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollView: {
    flex: 0,
  },
  tabsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 15,
    paddingVertical: 10,
    gap: 10,
  },
  tabButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.5)',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '500',
  },
});

export default TabBar;
