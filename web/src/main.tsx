import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";
// global styles first: the CSS modules of the components come after and refine them
import "./styles/base.css";
import { canonicalPath } from "./app/canonicalPath";
import { createRouter } from "./app/router";

const path = canonicalPath(window.location, import.meta.env.BASE_URL);
if (path !== undefined) window.history.replaceState(null, "", path);
const router = createRouter();

// the static <title> and description of the page's HTML file (vite.config.ts): React renders those of each page
for (const tag of document.head.querySelectorAll("[data-page-head]")) tag.remove();

const root = document.getElementById("root");
if (!root) throw new Error("#root introuvable dans index.html");

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
