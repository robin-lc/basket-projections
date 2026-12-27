interface Address {
  pathname: string;
  search: string;
  hash: string;
}

/**
 * The address without the trailing slash that GitHub Pages adds to the pages served from a directory ("/e1/" ->
 * "/e1"), which the menu links would not match; undefined when there is none.
 */
export function canonicalPath(
  { pathname, search, hash }: Address,
  base: string,
): string | undefined {
  if (pathname.endsWith("/") && pathname.length > base.length)
    return `${pathname.slice(0, -1)}${search}${hash}`;
  return undefined;
}
