const TOOL_PATH_PREFIX = "/tools/";

export function normalizeFavouritePaths(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value.filter(
        (path): path is string =>
          typeof path === "string" && path.startsWith(TOOL_PATH_PREFIX),
      ),
    ),
  );
}

export function toggleFavouritePath(paths: string[], path: string): string[] {
  if (paths.includes(path)) return paths.filter((item) => item !== path);
  return [...paths, path];
}

export function moveFavouritePath(paths: string[], path: string, direction: -1 | 1): string[] {
  const index = paths.indexOf(path), target = index + direction;
  if (index < 0 || target < 0 || target >= paths.length) return paths;
  const next = [...paths];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
