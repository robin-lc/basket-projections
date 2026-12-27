interface Props {
  complete: boolean;
  rated: number;
  size: number;
  unrated: number;
}

/** How many players given minutes in the projected rotation have a rating. */
export function DataBadge({ complete, rated, size, unrated }: Props) {
  return complete ? (
    <span className="badge ok" title="Tous les joueurs de la rotation ont une note">
      ✓ complètes
    </span>
  ) : (
    <span
      className="badge"
      title={`${unrated} joueur(s) de la rotation sans note, estimé(s) à la moyenne du poste`}
    >
      {`${rated}/${size} notés`}
    </span>
  );
}
