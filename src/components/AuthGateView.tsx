import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { signInWithGoogle } from '../firebase';
import { VibeLogo } from './VibeLogo';

export function AuthGateView() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleLogin() {
    setErrorMsg('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Cerraste la ventana antes de completar el acceso.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('Tu navegador bloqueó la ventana emergente. Permite ventanas emergentes e intenta de nuevo.');
      } else {
        setErrorMsg('No se pudo completar el inicio de sesión con Google. Intenta de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh w-full bg-[#F6F8F9] dark:bg-[#0B0F12] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-8 flex flex-col items-center text-center shadow-sm">
        <VibeLogo size="lg" />

        <h1 className="mt-7 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
          Entra a VibeGraNM
        </h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Inicia sesión o regístrate con tu cuenta de Google para entrar directo a la app.
        </p>

        <button
          type="button"
          onClick={handleLogin}
          disabled={loading}
          className="mt-7 w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-5 py-3.5 text-sm font-semibold transition-all active:scale-[0.99] cursor-pointer disabled:opacity-60"
        >
          <span>{loading ? 'Conectando...' : 'Continuar con Google'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>

        {errorMsg && (
          <p className="mt-4 text-xs text-rose-600 dark:text-rose-400 leading-relaxed" role="alert">
            {errorMsg}
          </p>
        )}
      </div>
    </div>
  );
}
