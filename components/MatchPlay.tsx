import { ApiButton } from '@/components/actions/ApiButton';
import { challengeLink } from '@/lib/chess';
import type { MatchRow, TournamentRow } from '@/lib/db';
import { formatTimeControl } from '@/lib/timeControls';

/** Consignes pour jouer une partie programmée (affiché aux deux joueurs). */
export function MatchPlay({
  match,
  tournament,
  opponentUsername
}: {
  match: MatchRow;
  tournament: Pick<TournamentRow, 'platform' | 'time_control'>;
  opponentUsername: string | null;
}) {
  if (match.status !== 'scheduled' || !match.player2_id) return null;

  return (
    <div className="mt-3 flex flex-col gap-3 rounded-xl border border-accent-400/30 bg-base-900/50 p-4 text-sm">
      {tournament.platform === 'lichess' ? (
        <>
          {match.game_url ? (
            <a href={match.game_url} target="_blank" rel="noreferrer" className="button-primary !w-auto self-start">
              Jouer sur Lichess
            </a>
          ) : (
            opponentUsername && (
              <a href={challengeLink('lichess', opponentUsername)} target="_blank" rel="noreferrer" className="button-primary !w-auto self-start">
                Défier {opponentUsername} sur Lichess
              </a>
            )
          )}
          <p className="text-steel-500">Cadence {formatTimeControl(tournament.time_control)}.</p>
        </>
      ) : (
        <>
          <ol className="list-inside list-decimal space-y-1 text-steel-300">
            <li>
              Ouvre le profil chess.com de ton adversaire{opponentUsername ? ` (${opponentUsername})` : ''} et clique sur « Défier ».
            </li>
            <li>
              Dans la fenêtre « Défier », choisis la cadence <strong className="text-accent-400">{formatTimeControl(tournament.time_control)}</strong>. Partie classée ou non, comme vous voulez.
            </li>
            <li>Le résultat apparaît ici tout seul quelques minutes après la partie.</li>
          </ol>
          {opponentUsername && (
            <a href={challengeLink('chesscom', opponentUsername)} target="_blank" rel="noreferrer" className="button-primary !w-auto self-start">
              Ouvrir {opponentUsername} sur chess.com
            </a>
          )}
        </>
      )}
      <ApiButton
        url={`/api/matches/${match.id}/sync`}
        label="J'ai fini : vérifier le résultat"
        pendingLabel="Vérification…"
        variant="ghost"
        className="self-start text-[13px]"
        successMessage={{ field: 'updated', truthy: 'Résultat enregistré !', falsy: 'Pas encore de partie terminée trouvée. Réessaie dans 1 à 2 min.' }}
      />
    </div>
  );
}
