import { useEffect, useState } from 'react';
import { Ban, Clock, LogOut } from 'lucide-react';
import { ADMIN_DISPLAY_NAME, type UserProfile } from '../types/vibegranm';
import { VibeLogo } from './VibeLogo';

interface BannedAccountViewProps {
  profile: UserProfile;
  onSignOut: () => void;
  onBanExpired?: () => void;
}

function formatRemainingTime(expiresMs: number, nowMs: number): string {
  const diffMs = Math.max(0, expiresMs - nowMs);
  const totalMinutes = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days} día${days === 1 ? '' : 's'} y ${hours} h`;
  if (hours > 0) return `${hours} h y ${mins} min`;
  return `${Math.max(1, mins)} min`;
}

export function BannedAccountView({
  profile,
  onSignOut,
  onBanExpired,
}: BannedAccountViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isTemp = profile.banStatus === 'temp_5d';
  const expiresMs = profile.banExpiresAt?.toMillis?.() ?? 0;

  useEffect(() => {
    const id = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (isTemp && expiresMs > 0 && nextNow >= expiresMs) {
        onBanExpired?.();
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [isTemp, expiresMs, onBanExpired]);
  const expiresDateLabel = expiresMs
    ? new Date(expiresMs).toLocaleString('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div className="min-h-dvh w-full bg-[#F6F8F9] dark:bg-[#0B0F12] text-slate-900 dark:text-slate-100 flex items-center justify-center p-5">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13191E] p-7 text-center space-y-5 shadow-xl">
        <div className="flex justify-center">
          <VibeLogo size="md" />
        </div>

        <div
          className={`mx-auto h-14 w-14 rounded-2xl flex items-center justify-center ${
            isTemp
              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
          }`}
        >
          {isTemp ? <Clock className="h-7 w-7" /> : <Ban className="h-7 w-7" />}
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            {isTemp ? 'Cuenta suspendida por 5 días' : 'Cuenta baneada permanentemente'}
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            @{profile.username}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isTemp
              ? `Tu acceso a VibeGraNM fue suspendido temporalmente por ${ADMIN_DISPLAY_NAME}. Podrás volver a entrar cuando finalice el plazo.`
              : `Tu cuenta fue suspendida de forma permanente por ${ADMIN_DISPLAY_NAME} y no puede acceder a la aplicación.`}
          </p>
        </div>

        {isTemp && expiresMs > 0 && (
          <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 space-y-1">
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
              Tiempo restante: {formatRemainingTime(expiresMs, nowMs)}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Reactivación automática: {expiresDateLabel}
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
}
