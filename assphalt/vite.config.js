import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Build each entry separately so neither standalone HTML imports shared
// chunks over file://. The second build keeps the first page in dist.
export default defineConfig(({ mode }) => ({
  plugins: [viteSingleFile()],
  build: {
    emptyOutDir: mode !== 'freestyle',
    rolldownOptions: { input: mode === 'freestyle' ? 'freestyle.html' : 'index.html' },
  },
}));
