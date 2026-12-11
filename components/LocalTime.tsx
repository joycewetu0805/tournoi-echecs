'use client';

import { useEffect, useState } from 'react';

/** Affiche une date ISO dans le fuseau horaire du navigateur (USA, Canada, Chine...). */
export function LocalTime({ iso, withZone = true }: { iso: string; withZone?: boolean }) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    setText(
      new Date(iso).toLocaleString('fr-FR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        ...(withZone ? { timeZoneName: 'short' } : {})
      })
    );
  }, [iso, withZone]);

  // Rendu serveur : heure UTC, remplacee par l'heure locale une fois dans le navigateur
  return <time dateTime={iso}>{text ?? `${iso.slice(0, 16).replace('T', ' ')} UTC`}</time>;
}
