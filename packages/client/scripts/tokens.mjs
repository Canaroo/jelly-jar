// Writes src/tokens.css from src/tokens.ts (the single source of the UI's colours, radii and shadows).
import { writeFileSync } from 'node:fs';
import { tokensCss } from '../src/tokens.ts';

writeFileSync(new URL('../src/tokens.css', import.meta.url), tokensCss());
console.log('wrote src/tokens.css');
