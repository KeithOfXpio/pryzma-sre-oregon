import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  safelist: [
    /* NavBar menuAccent() builds these dynamically — Tailwind cannot detect them */
    'text-orange-700', 'hover:bg-orange-50', 'hover:text-orange-900',
    'text-amber-700',  'hover:bg-amber-50',  'hover:text-amber-900',
    'text-blue-700',   'hover:bg-blue-50',   'hover:text-blue-900',
    'text-purple-700', 'hover:bg-purple-50', 'hover:text-purple-900',
    'text-indigo-700', 'hover:bg-indigo-50', 'hover:text-indigo-900',
    /* Pending page — left-border validation indicators */
    'border-l-green-500', 'border-l-red-500', 'border-l-amber-500', 'border-l-blue-500',
  ],
  theme: {
    extend: {
      colors: {
        /* Surface & Text — from CSS vars in globals.css */
        background:     "var(--background)",
        foreground:     "var(--foreground)",
        surface: {
          DEFAULT:      "var(--surface)",
          muted:        "var(--surface-muted)",
          hover:        "var(--surface-hover)",
        },

        /* Semantic border tokens */
        border: {
          DEFAULT:      "var(--border)",
          strong:       "var(--border-strong)",
        },

        /* Primary — actions, links, nav */
        primary: {
          DEFAULT:      "var(--primary)",
          hover:        "var(--primary-hover)",
          light:        "var(--primary-light)",
          surface:      "var(--primary-surface)",
        },

        /* Success — accepted, passed */
        success: {
          DEFAULT:      "var(--success)",
          hover:        "var(--success-hover)",
          light:        "var(--success-light)",
          surface:      "var(--success-surface)",
        },

        /* Danger — errors, rejections */
        danger: {
          DEFAULT:      "var(--danger)",
          hover:        "var(--danger-hover)",
          light:        "var(--danger-light)",
          surface:      "var(--danger-surface)",
        },

        /* Warning — holds, expiring */
        warning: {
          DEFAULT:      "var(--warning)",
          hover:        "var(--warning-hover)",
          light:        "var(--warning-light)",
          surface:      "var(--warning-surface)",
        },

        /* Info — informational */
        info: {
          DEFAULT:      "var(--info)",
          hover:        "var(--info-hover)",
          light:        "var(--info-light)",
          surface:      "var(--info-surface)",
        },

        /* Accent — AI, optional features */
        accent: {
          DEFAULT:      "var(--accent)",
          hover:        "var(--accent-hover)",
          light:        "var(--accent-light)",
          surface:      "var(--accent-surface)",
        },

        /* Training — learning resources */
        training: {
          DEFAULT:      "var(--training)",
          hover:        "var(--training-hover)",
        },

        /* Admin — admin-level UI, settings */
        admin: {
          DEFAULT:      "var(--admin)",
          hover:        "var(--admin-hover)",
        },

        /* ADT Message Types — clinical lifecycle.
         * These mirror the --adt-* CSS custom properties in globals.css.
         * Each has DEFAULT, light, and surface variants so Tailwind
         * classes like bg-adt-admit-surface resolve to the CSS var.
         * When adding a new ADT type, add the CSS vars first, then
         * add a matching entry here. */
        'adt-admit': {
          DEFAULT:      "var(--adt-admit)",
          light:        "var(--adt-admit-light)",
          surface:      "var(--adt-admit-surface)",
        },
        'adt-update': {
          DEFAULT:      "var(--adt-update)",
          light:        "var(--adt-update-light)",
          surface:      "var(--adt-update-surface)",
        },
        'adt-discharge': {
          DEFAULT:      "var(--adt-discharge)",
          light:        "var(--adt-discharge-light)",
          surface:      "var(--adt-discharge-surface)",
        },
        'adt-preadmit': {
          DEFAULT:      "var(--adt-preadmit)",
          light:        "var(--adt-preadmit-light)",
          surface:      "var(--adt-preadmit-surface)",
        },

        /* Nav */
        nav: {
          DEFAULT:      "var(--nav-bg)",
          end:          "var(--nav-bg-end)",
          hover:        "var(--nav-hover)",
        },
      },

      borderRadius: {
        sm:   "var(--radius-sm)",
        md:   "var(--radius-md)",
        lg:   "var(--radius-lg)",
        xl:   "var(--radius-xl)",
      },

      boxShadow: {
        sm:   "var(--shadow-sm)",
        md:   "var(--shadow-md)",
        lg:   "var(--shadow-lg)",
      },

      transitionDuration: {
        fast: "150ms",
        base: "200ms",
      },

      /* Ring color for focus states */
      ringColor: {
        focus: "var(--focus-ring)",
      },
    },
  },
  plugins: [],
};
export default config;
