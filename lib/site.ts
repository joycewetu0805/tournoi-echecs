/** Adresse publique du site (SITE_URL, sinon https://DOMAIN), lue à l'exécution. */
export function siteUrl(path = '') {
  const base = process.env.SITE_URL ?? (process.env.DOMAIN ? `https://${process.env.DOMAIN}` : 'http://localhost:3000');
  return `${base.replace(/\/$/, '')}${path}`;
}

export const SITE_NAME = 'Tournoi Chess';
export const SITE_TITLE = "Tournoi Chess · Le tournoi d'échecs entre amis";
export const SITE_DESCRIPTION =
  "Inscris-toi avec ton pseudo chess.com et affronte tes amis du Canada, des USA, de Chine et de Kinshasa. Appariements, résultats, classement et Elo mis à jour automatiquement.";

/** Image d'aperçu des liens (app/opengraph-image.jpg, générée par scripts/og/render.mjs). */
export const OG_IMAGE = {
  url: '/opengraph-image.jpg',
  width: 1200,
  height: 630,
  type: 'image/jpeg',
  alt: "Tournoi Chess : tournoi d'échecs en ligne entre amis, joué sur chess.com"
};
