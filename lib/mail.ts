import nodemailer, { type Transporter } from 'nodemailer';
import { getDb, type MatchRow, type TournamentRow } from './db';
import { siteUrl } from './site';

// Emails de notification. Desactives tant que SMTP_HOST n'est pas renseigne.
// N'importe quel fournisseur SMTP convient (Brevo, Resend, Hostinger Mail...).

let transporter: Transporter | null = null;

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT ?? 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
  }
  return transporter;
}


function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function layout(title: string, body: string, cta?: { label: string; href: string }) {
  const button = cta
    ? `<p style="margin:28px 0 8px"><a href="${cta.href}" style="background:#c9a96a;color:#14110d;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#14110d;padding:32px 16px;font-family:Georgia,serif;color:#efe6d6">
  <div style="max-width:560px;margin:0 auto;background:#1f1a14;border:1px solid rgba(184,151,90,.4);border-radius:16px;padding:32px">
    <p style="margin:0;color:#c9a96a;letter-spacing:.2em;font-size:12px;text-transform:uppercase">&#9822; Tournoi Chess</p>
    <h1 style="font-weight:normal;font-size:24px;margin:12px 0 20px">${escapeHtml(title)}</h1>
    <div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#d9cfbd">${body}</div>
    ${button}
  </div></body></html>`;
}

export async function sendMail(to: string, subject: string, html: string) {
  const transport = getTransporter();
  if (!transport) return false;
  try {
    await transport.sendMail({ from: process.env.MAIL_FROM ?? process.env.SMTP_USER, to, subject, html });
    return true;
  } catch (error) {
    console.warn('Email non envoye', to, subject, error);
    return false;
  }
}

/** Envoie sans bloquer la requete en cours. */
function fireAndForget(promise: Promise<unknown>) {
  promise.catch((error) => console.warn('mail', error));
}

type Player = { id: string; email: string; display_name: string; chesscom_username: string | null; chesscom_rapid: number | null };

function playersById(ids: string[]) {
  if (ids.length === 0) return new Map<string, Player>();
  const rows = getDb()
    .prepare(`select id, email, display_name, chesscom_username, chesscom_rapid from users where id in (${ids.map(() => '?').join(',')})`)
    .all(...ids) as Player[];
  return new Map(rows.map((row) => [row.id, row]));
}

function describe(player: Player | undefined) {
  if (!player) return 'Joueur';
  const details = [player.chesscom_username, player.chesscom_rapid ? `Elo ${player.chesscom_rapid}` : null].filter(Boolean).join(' · ');
  return `<strong>${escapeHtml(player.display_name)}</strong>${details ? ` (${escapeHtml(details)})` : ''}`;
}

export function notifyWelcome(user: { email: string; display_name: string; chesscom_username: string | null }) {
  fireAndForget(
    sendMail(
      user.email,
      'Bienvenue au Tournoi Chess',
      layout(
        `Bienvenue, ${user.display_name}`,
        `<p>Ton compte est cree et relie au pseudo chess.com <strong>${escapeHtml(user.chesscom_username ?? '')}</strong>.</p>
         <p>Inscris-toi a un tournoi : tu recevras un email a chaque ronde avec le nom de ton adversaire.</p>`,
        { label: 'Voir les tournois', href: siteUrl('/') }
      )
    )
  );
}

/**
 * `stage` : nom du tour quand ce n'est pas une ronde classique (« Quarts de finale », « Belle »…).
 * En mode playoffs, chaque appariement se joue en aller-retour (sauf la belle : une seule partie).
 */
export function notifyRound(
  tournament: TournamentRow,
  roundNo: number,
  matches: Pick<MatchRow, 'player1_id' | 'player2_id'>[],
  options: { stage?: string; single?: boolean } = {}
) {
  const title = options.stage ?? `Ronde ${roundNo}`;
  const homeAway = Boolean(tournament.playoffs) && !options.single;
  const ids = [...new Set(matches.flatMap((m) => [m.player1_id, m.player2_id]).filter(Boolean) as string[])];
  const players = playersById(ids);
  const link = siteUrl(`/tournament/${tournament.id}`);
  for (const match of matches) {
    const pairs: [string, string | null, string][] = match.player2_id
      ? [
          [match.player1_id, match.player2_id, 'les blancs'],
          [match.player2_id, match.player1_id, 'les noirs']
        ]
      : [[match.player1_id, null, '']];
    for (const [me, opponentId, color] of pairs) {
      const player = players.get(me);
      if (!player) continue;
      const body = opponentId
        ? `<p>${escapeHtml(title)} de <strong>${escapeHtml(tournament.name)}</strong> : ${
            homeAway
              ? `tu affrontes ${describe(players.get(opponentId))} en aller-retour : 2 parties, ${
                  color === 'les blancs' ? 'les blancs a l\'aller, les noirs au retour' : 'les noirs a l\'aller, les blancs au retour'
                }.`
              : `tu joues ${color} contre ${describe(players.get(opponentId))}.`
          }</p>
           <p>Defie ton adversaire sur chess.com en cadence <strong>${escapeHtml(tournament.time_control)}</strong>. Le resultat sera recupere automatiquement a la fin de la partie.</p>`
        : tournament.format === 'round_robin' || tournament.playoffs
          ? `<p>${tournament.playoffs ? `Ronde ${roundNo}` : `Journee ${roundNo}`} de <strong>${escapeHtml(tournament.name)}</strong> : ronde de repos pour toi, tu ne joues pas.</p>`
          : `<p>Ronde ${roundNo} de <strong>${escapeHtml(tournament.name)}</strong> : tu es exempt (bye), tu marques une victoire (3 points) sans jouer.</p>`;
      fireAndForget(sendMail(player.email, `${title} - ${tournament.name}`, layout(title, body, { label: 'Voir le tournoi', href: link })));
    }
  }
}

export function notifyResult(matchId: string) {
  const match = getDb().prepare('select * from matches where id = ?').get(matchId) as MatchRow | undefined;
  if (!match?.player2_id || match.status === 'scheduled') return;
  const tournament = getDb().prepare('select * from tournaments where id = ?').get(match.tournament_id) as TournamentRow | undefined;
  if (!tournament) return;
  const players = playersById([match.player1_id, match.player2_id]);
  for (const [me, opponentId] of [
    [match.player1_id, match.player2_id],
    [match.player2_id, match.player1_id]
  ]) {
    const player = players.get(me);
    if (!player) continue;
    const outcome =
      match.status === 'draw' ? 'Partie nulle' : match.winner_id === me ? 'Victoire' : match.status === 'forfeit' ? 'Defaite par forfait' : 'Defaite';
    const game = match.game_url ? `<p><a href="${match.game_url}" style="color:#c9a96a">Revoir la partie</a></p>` : '';
    fireAndForget(
      sendMail(
        player.email,
        `${outcome} - ronde ${match.round_no}`,
        layout(
          `${outcome}, ronde ${match.round_no}`,
          `<p>Ton resultat contre ${describe(players.get(opponentId))} dans <strong>${escapeHtml(tournament.name)}</strong> est enregistre.</p>${game}`,
          { label: 'Voir le classement', href: siteUrl(`/tournament/${tournament.id}`) }
        )
      )
    );
  }
}

export function notifyFinished(tournament: TournamentRow, standings: { player_id: string; points: number }[]) {
  const players = playersById(standings.map((s) => s.player_id));
  const table = standings
    .map((s, index) => `<tr><td style="padding:4px 12px 4px 0">${index + 1}.</td><td style="padding:4px 12px 4px 0">${escapeHtml(players.get(s.player_id)?.display_name ?? '')}</td><td>${s.points} pt</td></tr>`)
    .join('');
  for (const [index, standing] of standings.entries()) {
    const player = players.get(standing.player_id);
    if (!player) continue;
    fireAndForget(
      sendMail(
        player.email,
        `Classement final - ${tournament.name}`,
        layout(
          `${tournament.name} est termine`,
          `<p>Tu finis <strong>${index + 1}${index === 0 ? 'er' : 'e'}</strong> avec ${standing.points} point(s) (victoire 3, nulle 1, defaite 0).</p><table style="border-collapse:collapse">${table}</table>`,
          { label: 'Voir le tournoi', href: siteUrl(`/tournament/${tournament.id}`) }
        )
      )
    );
  }
}
