import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import styles from "./Layout.module.css";

function message(error: unknown): string {
  if (isRouteErrorResponse(error)) return error.status === 404 ? "Page introuvable." : `Erreur ${error.status}`;
  if (error instanceof Error) return error.message;
  return "Erreur inconnue.";
}

export function ErrorPage() {
  const error = useRouteError();
  return (
    <main className={styles.main}>
      <h1>Impossible d'afficher la page</h1>
      <p className="sub">{message(error)}</p>
      <p>
        <Link to="/">Retour à l'accueil</Link>
      </p>
    </main>
  );
}
