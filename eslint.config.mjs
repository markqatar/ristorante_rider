import { defineConfig, globalIgnores } from 'eslint/config'
import expo from 'eslint-config-expo/flat.js'

export default defineConfig([
  ...expo,
  // site/ sono copie dal sito: le controlla lui
  globalIgnores(['.expo/**', 'ios/**', 'android/**', 'dist/**', 'site/**']),
  // `@/…` e `~/…` li risolvono TypeScript e Metro
  { rules: { 'import/no-unresolved': 'off' } },
])
