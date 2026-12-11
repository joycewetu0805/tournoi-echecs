import { ApiButton } from '@/components/actions/ApiButton';
import { challengeLink } from '@/lib/chess';
import type { MatchRow, TournamentRow } from '@/lib/db';

/** Liens et consignes pour jouer une partie programmee (affiche aux deux joueurs). */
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
    <div className="mt-3 flex flex-col gap-3 rounded-xl border border-accent-400/30 bg-base-800/60 p-4 text-sm">
      {tournament.platform === 'lichess' ? (
        <>
          {match.game_url ? (
            <a href={match.game_url} target="_blank" rel="noreferrer" className="button-primary !w-auto self-start">
              Jouer sur Lichess
            </a>
          ) : (
            opponentUsername && (
              <a href={challengeLink('lichess', opponentUsername)} target="_blank" rel="noreferrer" className="button-primary !w-auto self-start">
                Defier {opponentUsername} sur Lichess
              </a>
            )
          )}
          <p className="text-steel-400">
            Cadence {tournament.time_control}. {match.game_url ? 'Le lien est reserve a vous deux.' : `Lance un defi avec cette cadence.`}
          </p>
        </>
      ) : (
        <>
          {opponentUsername && (
            <a href={challengeLink('chesscom', opponentUsername)} target="_blank" rel="noreferrer" className="button-primary !w-auto self-start">
              Voir {opponentUsername} sur chess.com
            </a>
          )}
          <p className="text-steel-400">
            Defie ton adversaire sur chess.com (bouton « Defier » sur son profil) avec la cadence {tournament.time_control}. Une partie
            non classee convient. Le resultat est recupere automatiquement apres la partie.
          </p>
        </>
      )}
      <ApiButton
        url={`/api/matches/${match.id}/sync`}
        label="Verifier le resultat"
        pendingLabel="Verification..."
        variant="ghost"
        className="self-start text-xs"
        successMessage={(data) => (data.updated ? 'Resultat enregistre !' : 'Pas encore de partie terminee trouvee.')}
      />
    </div>
  );
}
