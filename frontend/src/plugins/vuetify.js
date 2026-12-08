import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import { loadFonts } from "./webfontloader.js";

loadFonts();

import "vuetify/styles";
import "@mdi/font/css/materialdesignicons.css";

/**
 * OC Academic Edition
 * Design tokens: .cursor/rules/ui-style-system.mdc
 * Hex values live here only — components use theme color names.
 *
 * Feature 24 (FR-003): every color used for text reaches WCAG AAA (7:1) on white, on `surface`, and on its own 12%
 * tonal tint; `outline` reaches 3:1 for borders. tests/Contrast.test.js checks these values.
 *
 * At 7:1 the status colors are dark, so tonal chips and alerts don't use them: they take the brighter `*-accent` color for
 * their tint, icon, and edge, with near-black text (App.vue → "Status accents"). Buttons, links, and text use the
 * dark colors.
 */
/** `hex` at `alpha` over white, as an opaque hex color. */
const tint = (hex, alpha) =>
  `#${[1, 3, 5]
    .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * alpha + 255 * (1 - alpha)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;

/**
 * Feature 24: request calendar events, one hue per status so they're easy to tell apart (the dark status colors
 * aren't). Each event is the light `cal-<status>` tint with near-black text and a `cal-<status>-edge` stripe; the key
 * shows the edge color. These are the only places these colors are used.
 */
const CALENDAR_EDGES = {
  pending: "#DD4A00",
  awaiting: "#1565C0",
  reserved: "#2E7D32",
  returned: "#7B1FA2",
  cancelled: "#757575",
  denied: "#B3261E",
};
const calendarColors = Object.fromEntries(
  Object.entries(CALENDAR_EDGES).flatMap(([status, edge]) => [
    [`cal-${status}`, tint(edge, 0.2)],
    [`on-cal-${status}`, "#1C1B1F"],
    [`cal-${status}-edge`, edge],
  ]),
);

export const ocAcademic = {
  dark: false,
  colors: {
    primary: "#801328",
    "primary-container": "#FFDAD9",
    "on-primary": "#FFFFFF",
    // Slate, not a darkened dusty rose: muted chrome that stays clean at 7:1.
    secondary: "#3E495D",
    "secondary-container": "#FFDAD9",
    "on-secondary": "#FFFFFF",
    surface: "#F9F9FF",
    "surface-variant": "#E7E0E1",
    // Text on surface-variant (e.g. tooltips); without it Vuetify's default is near-white.
    "on-surface-variant": "#1C1B1F",
    "on-surface": "#1C1B1F",
    background: "#FFFFFF",
    "on-background": "#1C1B1F",
    // Also the Cancelled status color, so it's dark enough for text.
    outline: "#3F4756",
    error: "#8A1C14",
    "on-error": "#FFFFFF",
    success: "#0C5323",
    warning: "#852707",
    info: "#074788",
    // Status accents: the tint, icon, and edge of tonal chips and alerts (3:1 against their tint; text is on-surface).
    "secondary-accent": "#775656",
    "outline-accent": "#857373",
    "error-accent": "#B3261E",
    "success-accent": "#2E7D32",
    "warning-accent": "#E65100",
    "info-accent": "#1565C0",
    ...calendarColors,
    // Staff-only notes (Feature 14): a dark amber that passes AAA on white and on its container (Feature 24).
    staff: "#6A3F00",
    "staff-container": "#FFF4DE",
    "on-staff": "#FFFFFF",
  },
  variables: {
    // Feature 24 (FR-003): secondary text (`text-medium-emphasis`, hints) at 75% reaches 7:1; Vuetify's 60% doesn't.
    "medium-emphasis-opacity": 0.75,
  },
};

const vuetify = createVuetify({
  components,
  directives,
  theme: {
    defaultTheme: "ocAcademic",
    themes: { ocAcademic },
  },
  defaults: {
    VBtn: {
      rounded: "lg",
    },
    // Medium elevation for content cards (ui-style-system.mdc → Shape & Elevation)
    VCard: {
      rounded: "lg",
      color: "surface",
      elevation: 2,
    },
    VTextField: {
      density: "comfortable",
      rounded: "lg",
    },
    VSelect: {
      density: "comfortable",
      rounded: "lg",
    },
    VAutocomplete: {
      density: "comfortable",
      rounded: "lg",
    },
    VTextarea: {
      density: "comfortable",
      rounded: "lg",
    },
    VAlert: {
      density: "compact",
    },
    VDialog: {
      scrim: true,
    },
    // UI/UX backlog #52: on phones (below `sm`), every table stacks each row as label / value pairs instead of
    // scrolling sideways. A table with its own phone layout (issue reports) sets `mobile` itself.
    VDataTable: {
      mobileBreakpoint: "sm",
    },
  },
  icons: { defaultSet: "mdi" },
});

export default vuetify;
