import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import styles from "./Layout.module.css";
import { SITE_NAME } from "./seo";

function message(error: unknown): string {
  if (isRouteErrorResponse(error))
    return error.status === 404 ? "Page introuvable." : `Erreur ${error.status}`;
  if (error instanceof Error) return error.message;
  return "Erreur inconnue.";
}

/** `standalone`: the root route failed, there is no layout (menu, margins) around the message. */
export function ErrorPage({ standalone = false }: { standalone?: boolean }) {
  const error = useRouteError();
  const content = (
    <>
      <title>{SITE_NAME}</title>
      <h1>Impossible d'afficher la page</h1>
      <p className="sub">{message(error)}</p>
      <p>
        <Link to="/">Retour à l'accueil</Link>
      </p>
    </>
  );
  return standalone ? <main className={styles.main}>{content}</main> : content;
}
