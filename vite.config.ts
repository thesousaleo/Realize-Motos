import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Deixe SUPABASE_URL vazio para rodar em modo demonstração (dados no navegador).
const SUPABASE_URL = process.env.SUPABASE_URL ?? 'https://lvkcmbvkrypfqebtxric.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY ?? 'sb_publishable_sgOj_eaGuPP9RJ1W3hSG7A_WU3RmEME';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: {
    __SUPABASE_URL__: JSON.stringify(SUPABASE_URL),
    __SUPABASE_KEY__: JSON.stringify(SUPABASE_KEY),
  },
});
