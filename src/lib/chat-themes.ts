export interface ChatThemePreset {
  value: string;
  label: string;
  category: string;
  light: string;
  dark: string;
}

export const chatThemePresets: ChatThemePreset[] = [
  {
    value: "ocean-blue",
    label: "Ocean Blue",
    category: "Colorful",
    light: "#dceef8",
    dark: "#102a38",
  },
  { value: "lavender", label: "Lavender", category: "Colorful", light: "#eee8ff", dark: "#2b223d" },
  {
    value: "rose-pink",
    label: "Rose Pink",
    category: "Colorful",
    light: "#f9e3eb",
    dark: "#3a202a",
  },
  {
    value: "mint-green",
    label: "Mint Green",
    category: "Colorful",
    light: "#dff4e9",
    dark: "#183328",
  },
  {
    value: "royal-purple",
    label: "Royal Purple",
    category: "Colorful",
    light: "#e7e1fb",
    dark: "#28213f",
  },
  { value: "midnight", label: "Midnight", category: "Colorful", light: "#dfe5f4", dark: "#161d32" },
  { value: "coral", label: "Coral", category: "Colorful", light: "#ffe3da", dark: "#3b241d" },
  { value: "peach", label: "Peach", category: "Colorful", light: "#ffeadc", dark: "#3a2a20" },
  { value: "emerald", label: "Emerald", category: "Colorful", light: "#d9f0e2", dark: "#173126" },
  { value: "neon", label: "Neon", category: "Colorful", light: "#e6f4a8", dark: "#252e13" },
  { value: "forest", label: "Forest", category: "Nature", light: "#e0eadc", dark: "#202e22" },
  { value: "mountains", label: "Mountains", category: "Nature", light: "#e4e9ec", dark: "#252d32" },
  {
    value: "green-valley",
    label: "Green Valley",
    category: "Nature",
    light: "#e5efd9",
    dark: "#283321",
  },
  { value: "tropical", label: "Tropical", category: "Nature", light: "#d9f0e6", dark: "#1c3229" },
  { value: "waterfall", label: "Waterfall", category: "Nature", light: "#dcecf0", dark: "#1a2c31" },
  {
    value: "ocean-waves",
    label: "Ocean Waves",
    category: "Nature",
    light: "#dbeef2",
    dark: "#172d32",
  },
  { value: "beach", label: "Beach", category: "Nature", light: "#f4ead7", dark: "#332d21" },
  {
    value: "rainforest",
    label: "Rainforest",
    category: "Nature",
    light: "#dce9dc",
    dark: "#1d2c20",
  },
  {
    value: "sunrise",
    label: "Sunrise",
    category: "Sunrise, sunset and sky",
    light: "#f9e4d7",
    dark: "#38241f",
  },
  {
    value: "sunset",
    label: "Sunset",
    category: "Sunrise, sunset and sky",
    light: "#f7dfd8",
    dark: "#38221f",
  },
  {
    value: "golden-hour",
    label: "Golden Hour",
    category: "Sunrise, sunset and sky",
    light: "#f5ebd2",
    dark: "#342e1d",
  },
  {
    value: "starry-night",
    label: "Starry Night",
    category: "Sunrise, sunset and sky",
    light: "#e2e4f2",
    dark: "#1c2035",
  },
  {
    value: "aurora",
    label: "Aurora",
    category: "Sunrise, sunset and sky",
    light: "#deeee8",
    dark: "#1c302d",
  },
  {
    value: "cloudy-sky",
    label: "Cloudy Sky",
    category: "Sunrise, sunset and sky",
    light: "#e8edf0",
    dark: "#272e33",
  },
  {
    value: "moonlight",
    label: "Moonlight",
    category: "Sunrise, sunset and sky",
    light: "#e3e7f2",
    dark: "#202638",
  },
  {
    value: "blue-sky",
    label: "Blue Sky",
    category: "Sunrise, sunset and sky",
    light: "#e0eef8",
    dark: "#172b3a",
  },
  { value: "default", label: "Default", category: "Minimal", light: "#f3ead7", dark: "#20211f" },
  { value: "cream", label: "Cream", category: "Minimal", light: "#f5efdf", dark: "#29271f" },
  {
    value: "pure-white",
    label: "Pure White",
    category: "Minimal",
    light: "#ffffff",
    dark: "#191919",
  },
  {
    value: "soft-gray",
    label: "Soft Gray",
    category: "Minimal",
    light: "#eceeef",
    dark: "#25282a",
  },
  {
    value: "dark-slate",
    label: "Dark Slate",
    category: "Minimal",
    light: "#dce1e4",
    dark: "#26313a",
  },
  {
    value: "amoled-black",
    label: "AMOLED Black",
    category: "Minimal",
    light: "#e3e3e3",
    dark: "#000000",
  },
];

export const chatThemeCategories = [
  "Colorful",
  "Nature",
  "Sunrise, sunset and sky",
  "Minimal",
] as const;
