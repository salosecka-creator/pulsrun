// Nur für das Sammeln der Vorlesetexte (npm run audio:texts), nicht Teil der normalen Tests.
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['scripts/*.test.ts'] } });
