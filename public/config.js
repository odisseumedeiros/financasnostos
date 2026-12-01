// config.js — valores PÚBLICOS do Supabase (a chave "anon" pode ficar no navegador: quem protege os dados é o RLS).
// NUNCA coloque aqui a service_role.
window.NOSTOS = {
  SUPABASE_URL: 'https://aanbfkqihrhacdnenzlo.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFhbmJma3FpaHJoYWNkbmVuemxvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNzc3NjksImV4cCI6MjExMTY1Mzc2OX0.H3DXdGTK7m2A8yiwWt6801b5A2JpbZRQWpbc7tzEsrA',
  GOOGLE: false   // mude para true só depois de ligar o Google no Supabase (ver README); false esconde o botão "Entrar com Google"
};
