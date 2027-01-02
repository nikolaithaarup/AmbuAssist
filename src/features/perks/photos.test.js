import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Image, Platform, Text } from "react-native";
import { Artwork } from "./PerkControls";
import * as photos from "./photos";
import { goldenArches, merchantIdentity } from "./merchantIdentity";

const shared = { asset: 101, rightsVerified: true, credit: "Studio A", licence: "Tilladelse" };
const north = { ...shared, asset: 102, credit: "Studio B", licence: "CC BY 4.0" };
const registry = { cafe: { shared, branches: { north } } };
const { photosFor } = photos;

test("photos are scoped to a shop and prefer the active branch", () => {
  expect(photosFor("cafe", "north", registry)).toEqual([north, shared]);
  expect(photosFor("cafe", "south", registry)).toEqual([shared]);
  expect(photosFor("other", "north", registry)).toEqual([]);
  expect(photosFor("cafe", "demo-north", registry)).toEqual([]);
});

test.each([
  { asset: "https://example.invalid/x.webp" },
  { asset: { uri: "//example.invalid/x.webp" } },
  { asset: "/assets/../../x.webp" },
  { asset: null },
  { rightsVerified: false },
  { rightsVerified: "true" },
  { credit: " " },
  { licence: undefined },
  { credit: "private@example.invalid" },
  { correspondence: "Private" },
])("rejects unsafe or incomplete photo metadata %j", (changes) => {
  const cafe = { shared, branches: { north: { ...north, ...changes } } };
  expect(photosFor("cafe", "north", { cafe })).toEqual([shared]);
});

describe("directory artwork", () => {
  const initialPlatform = Platform.OS;
  let renderer;

  function render(catalogue, props) {
    jest
      .spyOn(photos, "photosFor")
      .mockImplementation((shop, branch) => photosFor(shop, branch, catalogue));
    act(() => {
      renderer = TestRenderer.create(
        <Artwork
          shopId="cafe"
          branchId="north"
          category="coffee"
          size={80}
          lang="da"
          {...props}
        />,
      );
    });
    return renderer.root;
  }

  afterEach(() => {
    act(() => renderer.unmount());
    Platform.OS = initialPlatform;
    jest.restoreAllMocks();
  });

  test("native errors move from branch to shop to illustration to icon, removing stale credits", () => {
    const root = render(registry, { detail: true });
    const caption = () => root.findByType(Text).props.children;
    const image = () => root.findByType(Image);
    expect(image().props.source).toBe(102);
    expect(caption()).toBe("Foto · Studio B · CC BY 4.0");
    act(() => image().props.onError());
    expect(image().props.source).toBe(101);
    expect(caption()).toBe("Foto · Studio A · Tilladelse");
    act(() => image().props.onError());
    expect(caption()).toBe("Illustration");
    act(() => image().props.onError());
    expect(root.findAllByType(Image)).toHaveLength(0);
    expect(root.findAllByType(Text)).toHaveLength(0);
    expect(root.findByProps({ name: "tag" })).toBeDefined();
  });

  test("a permitted photo falls back to the known merchant identity after its image fails", () => {
    const root = render({ "cafe-nims": { shared } }, { shopId: "cafe-nims", detail: true });
    const image = root.findByType(Image);
    expect(image.props.source).toBe(101);
    act(() => image.props.onError());
    const wordmark = root.findByType(Image);
    expect(wordmark.props.testID).toBe("perk-wordmark");
    expect(wordmark.props.resizeMode).toBe("contain");
    act(() => wordmark.props.onError());
    expect(root.findAllByType(Image)).toHaveLength(0);
    expect(root.findAllByProps({ testID: "perk-name-tile" }).length).toBeGreaterThan(0);
    expect(root.findAllByType(Text).some(node => node.props.children === "NIMS")).toBe(true);
    expect(root.findAllByType(Text).some(node => node.props.children === "Foto · Studio A · Tilladelse")).toBe(false);
  });

  test("web cards load local Metro images lazily and update their label on failure", () => {
    Platform.OS = "web";
    const uri = "/assets/assets/perks/test.abcd.webp?platform=web&hash=abc";
    const root = render({ cafe: { shared: { ...shared, asset: { uri, width: 256 } } } }, { lang: "en" });
    const image = root.findByType("img");
    expect(image.props).toMatchObject({ src: uri, loading: "lazy", decoding: "async" });
    expect(root.findByType(Text).props.children).toBe("Photo");
    act(() => image.props.onError());
    expect(root.findByType(Text).props.children).toBe("Illustration");
  });
});


describe("merchant identity tiles", () => {
  test("Sourced logo/wordmark marks stay local, creative artwork falls back to names", () => {
    expect(merchantIdentity("cafe-nims").label).toBe("NIMS");
    expect(merchantIdentity("kenneths-bageri").label).toBe("KB");
    expect(merchantIdentity("cafe-nims").wordmark).toBeDefined();
    expect(merchantIdentity("kenneths-bageri").wordmark).toBeDefined();
    for (const id of ["cafe-nanis", "hilleroed-smoerrebroed", "7eleven"]) expect(merchantIdentity(id).wordmark).toBeDefined();
    expect(merchantIdentity("kolumbia").wordmark).toBeUndefined();
    expect(merchantIdentity("restaurant-siesta").label).toBe("SIESTA");
    expect(merchantIdentity("restaurant-siesta").wordmark).toBeUndefined();
    expect(merchantIdentity("mcdonalds-hvidovre-hospital").arches).toBe(true);
    expect(goldenArches.fill).toBe("#fc0");
    expect(merchantIdentity("demo-fake", "Fake Cafe")).toBeUndefined();
  });
  test("future approved merchants have a neutral name fallback", () => {
    expect(merchantIdentity("new-place", "Spis Hos Os").label).toBe("SHO");
    expect(merchantIdentity("new-place")).toBeUndefined();
  });
});
