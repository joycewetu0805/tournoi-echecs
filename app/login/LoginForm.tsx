'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm text-steel-300">
      {label}
      {children}
      {hint && <span className="text-[13px] text-steel-500">{hint}</span>}
    </label>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<'login' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'login');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const body =
      mode === 'login'
        ? { email: form.get('email'), password: form.get('password') }
        : {
            display_name: form.get('display_name'),
            chesscom_username: form.get('chesscom_username'),
            email: form.get('email'),
            password: form.get('password'),
            invite_code: form.get('invite_code') || undefined
          };
    try {
      const response = await fetch(mode === 'login' ? '/api/auth/login' : '/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? 'Erreur inconnue.');
        return;
      }
      const next = params.get('next');
      const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null;
      router.push(mode === 'signup' ? safeNext ?? '/dashboard' : safeNext ?? '/');
      router.refresh();
    } catch {
      setError('Connexion impossible. Vérifie ta connexion internet.');
    } finally {
      setLoading(false);
    }
  }

  const tab = (value: 'login' | 'signup', label: string) => (
    <button
      type="button"
      onClick={() => {
        setMode(value);
        setError(null);
      }}
      className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-sm transition ${
        mode === value ? 'bg-accent-400 font-semibold text-base-900' : 'text-steel-300 hover:text-accent-400'
      }`}
    >
      {label}
    </button>
  );

  return (
    <main className="bg-chess">
      <Section className="max-w-lg">
        <Card className="p-6 md:p-8">
          <div className="flex gap-1 rounded-full border border-gold/30 bg-base-900/60 p-1">
            {tab('signup', 'Créer un compte')}
            {tab('login', 'Connexion')}
          </div>
          <h1 className="mt-7 text-3xl font-semibold">{mode === 'login' ? 'Bon retour' : 'Rejoindre le tournoi'}</h1>
          <p className="mt-2 text-sm text-steel-500">
            {mode === 'login'
              ? 'Connecte-toi pour voir tes parties et ton classement.'
              : 'Deux infos suffisent pour que les autres sachent contre qui ils jouent : ton nom et ton pseudo chess.com.'}
          </p>
          <form onSubmit={onSubmit} className="mt-6 grid gap-4">
            {mode === 'signup' && (
              <>
                <Field label="Ton nom" hint="C'est ce que les autres joueurs verront.">
                  <input name="display_name" required minLength={2} maxLength={40} className="input" placeholder="ex. Alvaro" autoComplete="nickname" />
                </Field>
                <Field label="Ton pseudo chess.com" hint="Celui que tu utilises sur chess.com. On vérifie qu'il existe.">
                  <input
                    name="chesscom_username"
                    required
                    pattern="[A-Za-z0-9_\-]{2,30}"
                    maxLength={30}
                    className="input"
                    placeholder="ex. MagnusCarlsen"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                </Field>
              </>
            )}
            <Field label="Email">
              <input name="email" type="email" required autoComplete="email" className="input" placeholder="toi@exemple.com" />
            </Field>
            <Field label="Mot de passe" hint={mode === 'signup' ? '8 caractères minimum.' : undefined}>
              <input
                name="password"
                type="password"
                required
                minLength={mode === 'signup' ? 8 : undefined}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="input"
              />
            </Field>
            {mode === 'signup' && (
              <details className="text-sm text-steel-500">
                <summary className="cursor-pointer select-none hover:text-accent-400">J&apos;ai un code d&apos;invitation</summary>
                <input name="invite_code" className="input mt-2 w-full" placeholder="Code donné par l'organisateur" />
              </details>
            )}
            <Button type="submit" disabled={loading} className="mt-2 py-3">
              {loading ? (mode === 'signup' ? 'Vérification sur chess.com…' : 'Connexion…') : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
            </Button>
            {error && <p className="rounded-xl border border-loss/40 bg-loss/10 px-4 py-3 text-sm text-loss">{error}</p>}
          </form>
          <p className="mt-6 text-center text-[13px] text-steel-500">
            <Link href="/" className="hover:text-accent-400">← Retour aux tournois</Link>
          </p>
        </Card>
      </Section>
    </main>
  );
}
