import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

/** `connect-src 'self'` makes the browser block every request that could carry location data away. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "connect-src 'self'",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
].join('; ');

/** Only for builds. The dev server needs inline scripts and a WebSocket. */
const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
      injectTo: 'head-prepend',
    },
  ],
};

/** The preview that chat apps show for a link. They never see the recap, because it is after the `#`. */
const TITLE = 'MindsJourney';
const DESCRIPTION = 'See this Journey Recap, or replay your own Google Maps Timeline on a globe.';
const GUIDE = {
  file: 'guide.html',
  title: 'Feature guide · MindsJourney',
  description: 'What MindsJourney can do with your Google Maps Timeline, feature by feature.',
};

const linkPreview: Plugin = {
  name: 'link-preview',
  transformIndexHtml: (_html, { path }) => {
    const site = process.env.SITE_URL;
    const isGuide = path.endsWith(GUIDE.file);
    const tags: Record<string, string> = {
      'og:type': 'website',
      'og:site_name': TITLE,
      'og:title': isGuide ? GUIDE.title : TITLE,
      'og:description': isGuide ? GUIDE.description : DESCRIPTION,
      // These two work only as full addresses.
      ...(site && {
        'og:url': isGuide ? new URL(GUIDE.file, site).href : site,
        'og:image': new URL('images/link-preview.jpg', site).href,
        'og:image:width': '1200',
        'og:image:height': '630',
        'og:image:alt': 'The MindsJourney logo next to a globe with a glowing route',
      }),
    };
    return [
      ...Object.entries(tags).map(([property, content]) => ({
        tag: 'meta',
        attrs: { property, content },
      })),
      { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
    ];
  },
};

const GUIDE_PICTURES = 'assets/guide';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy,
    linkPreview,
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'MindsJourney',
        short_name: 'MindsJourney',
        description: 'Replay your Google Maps Timeline on a 3D globe.',
        theme_color: '#04070f',
        background_color: '#04070f',
        display: 'standalone',
        icons: [
          { src: 'images/mindsjourney-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'images/mindsjourney-512x512.png', sizes: '512x512', type: 'image/png' },
          // Android cuts this one into its own shape, so the logo keeps away from the edges.
          {
            src: 'images/app-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: [
          '**/*.{js,css,html,svg,woff2,bin,json,webp}',
          'images/{favicon.ico,mindsjourney-64x64.png,mindsjourney-128x128.png}',
        ],
        // These load when someone asks for them, not with the app.
        globIgnores: [`${GUIDE_PICTURES}/**`, 'sample/Timeline-5-years.json'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  // The globe is one lazy chunk of about 1.5 MB, mostly Three.js.
  build: {
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      input: ['index.html', GUIDE.file],
      output: {
        assetFileNames: ({ originalFileNames }) =>
          originalFileNames.some((name) => name.includes('docs/images/feature-guide/'))
            ? `${GUIDE_PICTURES}/[name]-[hash][extname]`
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
