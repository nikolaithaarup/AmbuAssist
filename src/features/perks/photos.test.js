import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Image, Platform, Text } from "react-native";
import { Artwork } from "./PerkControls";
import * as photos from "./photos";

const shared = { asset: 101, rightsVerified: true, credit: "Studio A", licence: "Tilladelse" };
const north = { ...shared, asset: 102, credit: "Studio B", licence: "CC BY 4.0" };
const registry = { cafe: { shared, branches: { north } } };
const { photosFor } = photos;

test("photos are scoped to a shop and prefer the active branch", () => {
  expect(photosFor("cafe", "north", false, registry)).toEqual([north, shared]);
  expect(photosFor("cafe", "south", false, registry)).toEqual([shared]);
  expect(photosFor("other", "north", false, registry)).toEqual([]);
  expect(photosFor("cafe", "north", true, registry)).toEqual([]);
  expect(photosFor("cafe", "demo-north", false, registry)).toEqual([]);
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
  expect(photosFor("cafe", "north", false, { cafe })).toEqual([shared]);
});

describe("directory artwork", () => {
  const initialPlatform = Platform.OS;
  let renderer;

  function render(catalogue, props) {
    jest
      .spyOn(photos, "photosFor")
      .mockImplementation((shop, branch, demo) => photosFor(shop, branch, demo, catalogue));
    act(() => {
      renderer = TestRenderer.create(
        <Artwork
          shopId="cafe"
          branchId="north"
          category="coffee"
          size={80}
          demo={false}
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

  test("a demo never displays a real photo", () => {
    const root = render(registry, { demo: true, detail: true });
    expect(root.findAllByType(Text).map((text) => text.props.children)).toEqual(["DEMO", "Illustration"]);
  });
});
