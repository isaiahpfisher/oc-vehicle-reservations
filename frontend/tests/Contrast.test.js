/**
 * Feature 24 — Demo Feedback
 * Spec: features/feature-24-demo.md
 */
import { describe, it, expect } from "vitest";
import { ocAcademic } from "../src/plugins/vuetify.js";

const { colors, variables } = ocAcademic;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const channel = (value) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast ratio between two opaque colors. */
const contrast = (a, b) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
/** `color` at `alpha` over `background`, as an opaque hex color. */
const over = (color, background, alpha) =>
  `#${rgb(color)
    .map((value, i) => Math.round(value * alpha + rgb(background)[i] * (1 - alpha)))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;

const WHITE = "#FFFFFF";
/** Vuetify's tonal variant (alerts, chips) puts the color's text on a 12% tint of itself. */
const TONAL_TINT = 0.12;
const TEXT_COLORS = ["primary", "secondary", "error", "success", "warning", "info", "staff"];
const FILLED_COLORS = ["primary", "secondary", "error", "success", "warning", "staff"];
/** Tonal chips and alerts in these colors use `<color>-accent` for tint, icon, and edge, with on-surface text (App.vue). */
const ACCENTED = ["secondary", "outline", "error", "success", "warning", "info"];
/** Request calendar event tints (Feature 24); each has an `on-` text color and an `-edge` stripe. */
const CALENDAR = Object.keys(colors).filter((name) => /^cal-[a-z]+$/.test(name));

describe("Feature 24 — Demo Feedback", () => {
  describe("US-24.3 — Read every screen easily", () => {
    it("Theme text colors meet AAA", () => {
      const failures = [];
      const check = (label, ratio) => ratio < 7 && failures.push(`${label}: ${ratio.toFixed(2)}`);

      for (const name of TEXT_COLORS) {
        const color = colors[name];
        check(`${name} on white`, contrast(color, WHITE));
        check(`${name} on surface`, contrast(color, colors.surface));
        check(`${name} on its tonal tint`, contrast(color, over(color, colors.surface, TONAL_TINT)));
      }

      // Secondary text (`text-medium-emphasis`, hints, captions) is on-surface at the medium-emphasis opacity.
      const opacity = variables["medium-emphasis-opacity"];
      for (const [label, background] of [["white", WHITE], ["surface", colors.surface], ["staff notes", colors["staff-container"]]]) {
        check(`medium-emphasis text on ${label}`, contrast(over(colors["on-surface"], background, opacity), background));
      }

      // Filled buttons and chips: white text on the color.
      for (const name of FILLED_COLORS) {
        check(`white on ${name}`, contrast(WHITE, colors[name]));
      }

      // Tonal chips and alerts: near-black text on the accent's tint.
      for (const name of ACCENTED) {
        const tint = over(colors[`${name}-accent`], colors.surface, TONAL_TINT);
        check(`on-surface on the ${name} accent tint`, contrast(colors["on-surface"], tint));
      }

      // Request calendar events: their text on their status tint.
      for (const name of CALENDAR) {
        check(`text on the ${name} tint`, contrast(colors[`on-${name}`], colors[name]));
      }

      check("staff on its container", contrast(colors.staff, colors["staff-container"]));
      check("primary on its container", contrast(colors.primary, colors["primary-container"]));

      expect(failures).toEqual([]);
    });

    it("Borders and icons meet non-text contrast", () => {
      expect(contrast(colors.outline, WHITE)).toBeGreaterThanOrEqual(3);
      expect(contrast(colors.outline, colors.surface)).toBeGreaterThanOrEqual(3);
      // Calendar stripes stand out from the day cell and from their own tint.
      expect(CALENDAR).toHaveLength(6);
      for (const name of CALENDAR) {
        const edge = colors[`${name}-edge`];
        expect([name, contrast(edge, WHITE) >= 3 && contrast(edge, colors[name]) >= 3]).toEqual([name, true]);
      }
      // A tonal chip's or alert's icon and edge are the accent, on the accent's own tint.
      for (const name of ACCENTED) {
        const accent = colors[`${name}-accent`];
        expect([name, contrast(accent, over(accent, colors.surface, TONAL_TINT)) >= 3]).toEqual([name, true]);
      }
      // Sanity check on the math: the darkest and lightest colors are 21:1, the same color 1:1.
      expect(contrast("#000000", WHITE)).toBeCloseTo(21, 5);
      expect(contrast(colors.primary, colors.primary)).toBe(1);
    });
  });
});
