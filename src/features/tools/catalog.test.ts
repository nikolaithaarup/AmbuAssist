import { filterToolSearch, orderedFavouriteTools } from "../home/toolSearch";
import type { ToolDefinition } from "./catalog";
import {
  ABOUT_SUPPORT_TOOL,
  FAVOURITABLE_TOOLS,
  HOME_TOOLS,
} from "./catalog";

describe("home tool catalogue", () => {
  test("consolidates informational routes outside the clinical and favourite catalogues", () => {
    const homePaths = HOME_TOOLS.map((tool) => tool.path);
    const favouritePaths = FAVOURITABLE_TOOLS.map((tool) => tool.path);

    expect(ABOUT_SUPPORT_TOOL.path).toBe("/tools/about-support");
    expect(homePaths).toHaveLength(9);
    expect(homePaths).not.toEqual(
      expect.arrayContaining([
        "/tools/about",
        "/tools/contact",
        "/tools/medical-disclaimer",
        "/tools/about-support",
      ]),
    );
    expect(favouritePaths).not.toEqual(
      expect.arrayContaining([
        "/tools/about",
        "/tools/contact",
        "/tools/medical-disclaimer",
        "/tools/about-support",
      ]),
    );
  });

  test("keeps the clinical home order and exposes each favourite route once", () => {
    expect(HOME_TOOLS.map((tool) => tool.path)).toEqual([
      "/tools/assessment-tools/cardiac-resus",
      "/tools/destination",
      "/tools/weight-joule-dose",
      "/tools/trombolysis",
      "/tools/assessment-tools/bloodgas",
      "/tools/support-numbers",
      "/tools/exams",
      "/tools/assessment-tools",
      "/tools/crew-perks",
    ]);

    const favouritePaths = FAVOURITABLE_TOOLS.map((tool) => tool.path);
    expect(new Set(favouritePaths).size).toBe(favouritePaths.length);
  });
});

describe("crew perks directory", () => {
  const path = "/tools/crew-perks";
  const title = (tool: ToolDefinition) => tool.path === path ? "Crew perks" : tool.titleKey;

  test.each(["MANDSKABSFOrdELE", "rabat kaffe", "food discount", "crew mad", "tilbud"])(
    "can find one translated directory with %s", query => {
      expect(filterToolSearch(FAVOURITABLE_TOOLS, query, title).map(tool => tool.path)).toEqual([path]);
    },
  );

  test("stores only the directory and excludes detail links from favourites", () => {
    const paths = ["/tools/crew-perk?id=branch-1", path, "/tools/destination"];
    expect(orderedFavouriteTools(paths, FAVOURITABLE_TOOLS).map(tool => tool.path)).toEqual(paths.slice(1));
    expect(filterToolSearch(FAVOURITABLE_TOOLS, "kaffe visitation", title)).toEqual([]);
  });
});

test.each([
  ["nihss","NIHSS"], ["press","PreSS"], ["hints","svimmelhed"], ["apgar","newborn"],
  ["flacc","smerter"], ["bvc","Brøset"], ["cfs","frailty"], ["abcstamp","ABC-STAMP"],
  ["radio","SINE"], ["lovgivning","law"],
])("canonical favourite %s is searchable by %s",(name,query)=>{
  const path="/tools/assessment-tools/"+name;
  expect(filterToolSearch(FAVOURITABLE_TOOLS,query,tool=>tool.titleKey).map(t=>t.path)).toContain(path);
  expect(orderedFavouriteTools([path],FAVOURITABLE_TOOLS)).toHaveLength(1);
});
