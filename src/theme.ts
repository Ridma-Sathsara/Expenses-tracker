import { useColorScheme } from 'react-native';

// iOS system colours (UIColor names in the comments).
const light = {
  bg: '#F2F2F7', // systemGroupedBackground
  card: '#FFFFFF', // secondarySystemGroupedBackground
  sheet: '#F2F2F7',
  sheetCard: '#FFFFFF',
  bar: '#F9F9F9',
  text: '#000000', // label
  muted: '#6C6C70', // secondaryLabel (accessible)
  placeholder: '#A1A1A6',
  border: '#C6C6C8', // separator
  fill: '#E4E4E9', // tertiarySystemFill
  segment: '#FFFFFF',
  primary: '#007AFF', // systemBlue
  primaryText: '#FFFFFF',
  danger: '#E0281E', // systemRed, darkened for text
  success: '#248A3D', // systemGreen (accessible)
  switchOn: '#34C759',
  bubbleMe: '#007AFF',
  bubbleMeText: '#FFFFFF',
  bubbleBot: '#E9E9EB',
  chatBg: '#FFFFFF',
};

const dark: typeof light = {
  bg: '#000000',
  card: '#1C1C1E',
  sheet: '#1C1C1E',
  sheetCard: '#2C2C2E',
  bar: '#121212',
  text: '#FFFFFF',
  muted: '#98989F',
  placeholder: '#636366',
  border: '#38383A',
  fill: '#2C2C2E',
  segment: '#636366',
  primary: '#0A84FF',
  primaryText: '#FFFFFF',
  danger: '#FF453A',
  success: '#30D158',
  switchOn: '#30D158',
  bubbleMe: '#0A84FF',
  bubbleMeText: '#FFFFFF',
  bubbleBot: '#26262A',
  chatBg: '#000000',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
