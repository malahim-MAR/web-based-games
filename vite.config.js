import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Keep source modules separate while making dist/index.html work over file://.
export default defineConfig({
  plugins: [viteSingleFile()],
});
