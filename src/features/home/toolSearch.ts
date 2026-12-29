import type { ToolDefinition } from "../tools/catalog";
export function orderedFavouriteTools(paths: string[], tools: ToolDefinition[]) {
  return paths.flatMap((path) => tools.filter((tool) => tool.path === path));
}
const normalize = (value: string) =>
  value
    .toLocaleLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "oe")
    .replace(/å/g, "aa")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
export function filterToolSearch(
  tools: ToolDefinition[],
  query: string,
  title: (tool: ToolDefinition) => string,
) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return tools.filter((tool) => {
    const terms = normalize([title(tool), tool.path.replace(/[-/]/g, " "), tool.searchTerms].join(" "));
    return words.every((word) => terms.includes(word));
  });
}
