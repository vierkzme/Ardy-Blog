import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  output: 'server',
  adapter: vercel(),
  security: {
    checkOrigin: true,
  },
  build: {
    inlineStylesheets: 'never',
  },
  vite: {
    plugins: [tailwindcss()],
    ssr: {
      noExternal: [
        'sanitize-html',
        'htmlparser2',
        'domelementtype',
        'domhandler',
        'domutils',
        'dom-serializer',
        'entities',
        'escape-string-regexp',
        'is-plain-object',
        'launder',
        'dayjs',
        'parse-srcset',
        'postcss',
        'nanoid',
        'picocolors',
        'source-map-js',
      ],
    },
  },
});
