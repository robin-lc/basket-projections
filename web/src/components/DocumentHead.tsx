import type { PageMeta } from "../app/seo";

/** Title and description of the page, hoisted into <head> by React. */
export function DocumentHead({ meta }: { meta: PageMeta }) {
  return (
    <>
      <title>{meta.title}</title>
      <meta name="description" content={meta.description} />
    </>
  );
}
