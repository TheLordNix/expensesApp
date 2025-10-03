/**
 * App color palette for light and dark themes
 */

const tintGold = '#CCA72F'; // rich gold

export const Colors = {
  light: {
    text: '#2C2C2C',            // dark text for contrast
    background: '#F5F5DC',      // beige background
    tint: tintGold,             // gold accents
    icon: tintGold,             // icons in gold
    border: '#C0C0C0',          // subtle grey border
    card: '#FFFFFF',            // white cards on beige
    mutedText: '#555555',       // subdued text
    placeholder: '#888888',     // placeholder text in inputs
    tabIconDefault: '#888888',
    tabIconSelected: tintGold,
  },
  dark: {
    text: '#EAEAEA',            // light grey text
    background: '#0D1B2A',      // deep dark blue
    tint: tintGold,             // gold accents
    icon: tintGold,             // icons in gold
    border: '#333333',          // dark border
    card: '#1B263B',            // slightly lighter dark blue card
    mutedText: '#BBBBBB',       // muted text for dark mode
    placeholder: '#666666',     // softer grey for placeholders
    tabIconDefault: '#AAAAAA',
    tabIconSelected: tintGold,
  },
};
