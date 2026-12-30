import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Platform, Text, TextInput } from "react-native";
import DestinationTool from "../../../app/tools/destination";

const mockHasServicesEnabled = jest.fn();
const mockGetPermissions = jest.fn();
const mockGetCurrentPosition = jest.fn();
const mockGetLastKnownPosition = jest.fn();
const mockReverseGeocode = jest.fn();
const mockSetSettings = jest.fn();
jest.mock("../../services/phoneAction", () => ({
  openPhoneNumber: jest.fn().mockResolvedValue(true),
}));
let mockSettings = {
  language: "da",
  destinationCategoryFavourites: null,
};
const mountedRenderers = [];

jest.setTimeout(15_000);

jest.mock("../../services/geocodeCapability",()=>({geocodeAvailable:jest.fn().mockResolvedValue(true)}));

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3 },
  hasServicesEnabledAsync: (...args) => mockHasServicesEnabled(...args),
  getForegroundPermissionsAsync: (...args) => mockGetPermissions(...args),
  requestForegroundPermissionsAsync: (...args) => mockGetPermissions(...args),
  getCurrentPositionAsync: (...args) => mockGetCurrentPosition(...args),
  getLastKnownPositionAsync: (...args) => mockGetLastKnownPosition(...args),
  enableNetworkProviderAsync: jest.fn(),
}));

jest.mock("../../services/destinationGeocoder", () => ({
  reverseGeocodeDestination: (...args) => mockReverseGeocode(...args),
}));

jest.mock("../../i18n/useT", () => {
  const { da } = jest.requireActual("../../i18n/strings");
  return { useT: () => ({ lang: "da", t: (key) => da[key] ?? key }) };
});

jest.mock("../../state/settings", () => ({
  useSettings: () => ({ settings: mockSettings, setSettings: mockSetSettings }),
}));

jest.mock("../../services/referenceService", () => ({
  getReference: jest.fn().mockResolvedValue(null),
}));

jest.mock("../../services/visitationService", () => {
  const {
    BYEN_CATEGORIES,
    BYEN_MAP,
    STREET_SAMPLE,
  } = jest.requireActual("./data/byen");
  const { REGION_BYEN_MAP } = jest.requireActual("./data/regionByen");
  const { REGION_MIDT_MAP } = jest.requireActual("./data/regionMidt");
  const { REGION_NORD_MAP } = jest.requireActual("./data/regionNord");
  const { REGION_SYD_MAP } = jest.requireActual("./data/regionSyd");
  const data = {
    version: "test",
    byen: {
      categories: BYEN_CATEGORIES,
      map: BYEN_MAP,
      streetSample: STREET_SAMPLE,
    },
    region: {
      categories: [],
      map: {
        ...REGION_BYEN_MAP,
        ...REGION_MIDT_MAP,
        ...REGION_NORD_MAP,
        ...REGION_SYD_MAP,
      },
    },
  };
  return {
    LOCAL_VISITATION_DATA: data,
    readVisitationCache: jest.fn().mockResolvedValue({ data, source: "bundle" }),
    loadVisitationSnapshot: jest.fn().mockResolvedValue({ data, source: "bundle" }),
  };
});

jest.mock("../../dev/hospitalNumbers", () => ({
  getHospitalPhoneNumbersByCode: jest.fn().mockResolvedValue([]),
  hospitalLabel: (_translate, code) => code,
}));

function location(accuracy = 20) {
  return {
    timestamp: Date.now(),
    coords: { latitude: 55.67, longitude: 12.55, accuracy },
  };
}

function renderedText(root) {
  return root
    .findAllByType(Text)
    .flatMap((node) => node.props.children)
    .filter((child) => typeof child === "string")
    .join(" ");
}

async function renderTool() {
  let renderer;
  await act(async () => {
    renderer = TestRenderer.create(<DestinationTool />);
    await Promise.resolve();
  });
  mountedRenderers.push(renderer);
  return renderer;
}

async function pressGps(root) {
  // Start a single on-demand lookup and flush its pending callbacks.
  if (mockHasServicesEnabled.mock.calls.length === 0) {
    const container = root.findByProps({ testID: "destination-primary-gps" });
    const button = container.find(node => typeof node.props.onPress === "function");
    await act(async () => { await button.props.onPress(); });
  }
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

function gpsChoiceButton(root, testID) {
  const candidates = root.findAllByProps({ testID });
  const actionable = candidates.find((node) => typeof node.props.onPress === "function");
  if (!actionable) throw new Error("No actionable GPS choice for " + testID);
  return actionable;
}

describe("DestinationTool simplified entry flow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.requireMock("../../dev/hospitalNumbers").getHospitalPhoneNumbersByCode.mockResolvedValue([]);
    mockSettings = {
      language: "da",
      destinationCategoryFavourites: null,
    };
    mockHasServicesEnabled.mockResolvedValue(true);
    mockGetPermissions.mockResolvedValue({ granted: true });
    mockGetCurrentPosition.mockResolvedValue(location());
    mockGetLastKnownPosition.mockResolvedValue(null);
    mockReverseGeocode.mockResolvedValue([]);
  });

  afterEach(async () => {
    await act(async () => {
      await Promise.resolve();
      mountedRenderers.splice(0).forEach((renderer) => renderer.unmount());
    });
  });

  test("starts with category, GPS, manual address and fallback—without area modes or an empty result", async () => {
    const renderer = await renderTool();
    const root = renderer.root;
    const text = renderedText(root);

    expect(text).toContain("VISITATIONSTYPE");
    expect(text).toContain("Opdater GPS");
    expect(text).toContain("Søg adresse manuelt");
    expect(text).toContain("Vælg hospital manuelt");
    expect(text).not.toContain("Byen");
    expect(text).not.toContain("Regionen");
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);

    act(() => {
      root
        .findByProps({ testID: "destination-manual-hospital-toggle" })
        .props.onPress();
    });
    expect(renderedText(root)).toContain("Hospital");
  });

  test.each([
    ["BBH_neuro", "neurology", "+45 38 64 73 60", true],
    ["BBH_psykiatri", "psykiatri", "+4538647360", false],
    ["BBH_neuro", "neurology", "+4512345678", false],
  ])("never offers a non-matching department for %s (%s, %s)", async (id, specialtyKey, phone) => {
    jest.requireMock("../../dev/hospitalNumbers").getHospitalPhoneNumbersByCode.mockResolvedValue([{
      hospitalCode: "BBH", active: true, id, specialtyKey, phone, displayNameDa: specialtyKey, source: "bundled",
    }]);
    mockReverseGeocode.mockResolvedValue([{
      street: "Jagtvej", streetNumber: "119", postalCode: "2200", city: "København N",
      subregion: "København", region: "Region Hovedstaden", formattedAddress: null,
    }]);
    const renderer = await renderTool();
    await pressGps(renderer.root);
    expect(renderedText(renderer.root)).toContain("BBH");
    const has = (testID) => renderer.root.findAllByProps({ testID }).length > 0;
    expect(has("destination-phone-call")).toBe(false);
    expect(renderedText(renderer.root)).not.toContain(phone);
  });

  describe("receiving site confirmation", () => {
    const phones = jest.requireMock("../../dev/hospitalNumbers").getHospitalPhoneNumbersByCode;
    const dial = jest.requireMock("../../services/phoneAction").openPhoneNumber;
    const contact = {
      id: "test-main", specialtyKey: "main", displayNameDa: "Hovednummer",
      displayNameEn: "Main number", phone: "+4512345678", source: "remote",
    };
    const press = async (root, id) => {
      await act(async () => { gpsChoiceButton(root, id).props.onPress(); });
    };
    const enter = async (root, address) => {
      await act(async () => {
        root.findAllByType(TextInput).find(n => ["Adresse eller kommune", "Address or municipality"]
          .includes(n.props.accessibilityLabel)).props.onChangeText(address);
      });
    };
    const select = async (root, category) => {
      await press(root, "destination-department-toggle");
      await press(root, "destination-all-categories-toggle");
      await press(root, "destination-category-option-" + category);
    };
    const expectBlocked = (root) => {
      expect(root.findByProps({ testID: "destination-source-warning" }).props.accessibilityRole).toBe("alert");
      for (const id of ["destination-result", "destination-phone-type", "destination-phone-call",
        "destination-manual-hospital-toggle", "destination-category-unavailable", "destination-awaiting-result"]) {
        expect(root.findAllByProps({ testID: id })).toHaveLength(0);
      }
      expect(renderedText(root)).not.toMatch(/\b(GLO|HVH|HEH|BBH|NOH|FRH|AMH|RH)\b|Ring op|Hovednummer/);
    };

    beforeEach(() => {
      phones.mockImplementation(async hospitalCode => [{ ...contact, hospitalCode, active: true }]);
    });

    test.each([
      ["Hvidovre", "neurologi_ekskl_apopleksi"],
      ["Hvidovre", "apopleksi_ekskl_trombolyse"],
      ["Hillerød", "reumatologi"],
      ["Rudersdal (Birkerød)", "billeddiagnostik"],
      ["Brønshøj/Husum", "billeddiagnostik"],
      ["Jagtvej 119, 2200 København N", "reumatologi"],
      ["Frederiksberg Allé 13A, 1621 København V", "neurologi_ekskl_apopleksi"],
    ])("withholds the suggestion and contact lookup for %s / %s", async (location, category) => {
      const { root } = await renderTool();
      await select(root, category);
      await press(root, "destination-manual-address-toggle");
      await enter(root, location);
      expectBlocked(root);
      expect(renderedText(root)).toContain("Modtagested ikke bekræftet");
      expect(phones).not.toHaveBeenCalled();
      await select(root, "skadestue");
      expect(root.findAllByProps({ testID: "destination-source-warning" })).toHaveLength(0);
      expect(root.findByProps({ testID: "destination-phone-call" })).toBeDefined();
      expect(phones).toHaveBeenCalledTimes(1);
    });

    test("a manual choice and stale call handler cannot override a disputed result", async () => {
      const { root } = await renderTool();
      await press(root, "destination-manual-address-toggle");
      await enter(root, "Hvidovre");
      await press(root, "destination-manual-hospital-toggle");
      const chooser = root.find(n => n.props.label === "Hospital" && typeof n.props.onSelect === "function");
      await act(async () => { chooser.props.onSelect("RH"); });
      expect(renderedText(root)).toContain("Manuelt valgt hospital");
      const oldCall = root.findByProps({ testID: "destination-phone-call" })
        .find(n => typeof n.props.onPress === "function").props.onPress;
      await oldCall();
      expect(dial).toHaveBeenCalledTimes(1);
      const lookups = phones.mock.calls.length;
      await select(root, "neurologi_ekskl_apopleksi");
      expectBlocked(root);
      await oldCall();
      expect(dial).toHaveBeenCalledTimes(1);
      expect(phones).toHaveBeenCalledTimes(lookups);
      await enter(root, "Hillerød");
      expect(renderedText(root)).toContain("NOH");
      expect(renderedText(root)).not.toContain("Manuelt valgt hospital");
    });

    test("a late contact from a previous GPS result cannot reopen the call action", async () => {
      let resolve;
      phones.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
      mockReverseGeocode.mockResolvedValue([{
        street: "Frederiksberg Allé", streetNumber: "13A", postalCode: "1621",
        city: "København V", district: "Vesterbro", subregion: "København",
      }]);
      const { root } = await renderTool();
      await pressGps(root);
      expect(phones).toHaveBeenCalledWith("HVH");
      await select(root, "neurologi_ekskl_apopleksi");
      expectBlocked(root);
      await act(async () => { resolve([contact]); });
      expectBlocked(root);
      expect(phones).toHaveBeenCalledTimes(1);
    });
  });

  // destination-compact-call-regression-v1
  test("compact result leaves the verified main number selectable when a dialler cannot start", async () => {
    const phones = jest.requireMock("../../dev/hospitalNumbers").getHospitalPhoneNumbersByCode;
    phones.mockResolvedValue([{
      hospitalCode: "HVH", active: true, id: "test-main", specialtyKey: "main", displayNameDa: "Hovednummer",
      displayNameEn: "Main number", phone: "+4512345678", source: "remote",
    }]);
    mockReverseGeocode.mockResolvedValue([{
      street: "Frederiksberg Allé", streetNumber: "13A", name: "Frederiksberg Allé",
      postalCode: "1621", city: "København V", district: "Vesterbro",
      subregion: "København", region: "Region Hovedstaden", formattedAddress: null,
    }]);
    const renderer = await renderTool();
    await pressGps(renderer.root);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const root = renderer.root;
    expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    expect(root.findAllByProps({ testID: "destination-phone-type" }).length).toBeGreaterThan(0);
    expect(root.findAllByProps({ testID: "destination-phone-call" }).length).toBeGreaterThan(0);
    expect(renderedText(root)).toContain("Hovednummer");
    expect(renderedText(root)).toContain("+4512345678");
    expect(root.findAllByProps({ selectable: true }).some(node => node.props.children === "+4512345678")).toBe(true);
  });

  test("GPS confirmation shows the selection UI without duplicate status panel", async () => {
    mockGetCurrentPosition.mockResolvedValue(location(60));
    mockReverseGeocode.mockResolvedValue([{
      street: "Frederiksberg Allé", name: "13A",
      postalCode: "1621", city: "København V", district: "Vesterbro",
      subregion: "København", region: "Region Hovedstaden", formattedAddress: "Frederiksberg Allé 13A, 1621 København V",
    }]);
    const renderer = await renderTool();
    await pressGps(renderer.root);
    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: "destination-gps-confirmation" }).length).toBeGreaterThan(0);
    expect(renderedText(renderer.root)).not.toContain("Placering kræver handling");
  });

  test("no GPS or permission request until explicit use", async () => {
    const renderer = await renderTool();
    expect(mockHasServicesEnabled).not.toHaveBeenCalled();
    expect(mockGetPermissions).not.toHaveBeenCalled();
    await pressGps(renderer.root);
    expect(mockHasServicesEnabled).toHaveBeenCalledTimes(1);
    expect(renderer.root.findAllByProps({ testID: "destination-primary-gps" }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: "destination-department-toggle" }).length).toBeGreaterThan(0);
  });

  test.each(["manual", "hospital", "municipality", "error"])("late GPS cannot overwrite %s", async kind => {
    let finish;
    mockReverseGeocode.mockImplementationOnce(() => new Promise((resolve, reject) => {
      finish = () => kind === "error" ? reject(new Error("LOCATION_TIMEOUT"))
        : resolve([{ city: "Hillerød", street: "Syntetisk testvej", municipalityCode: "0219" }]);
    }));
    const { root } = await renderTool();
    await pressGps(root);
    if (kind === "hospital") {
      await act(async () => { root.findByProps({ testID: "destination-manual-hospital-toggle" }).props.onPress(); });
      await act(async () => { root.find(n => n.props.label === "Hospital" && n.props.onSelect).props.onSelect("RH"); });
    } else {
      await act(async () => { root.findByProps({ testID: "destination-change-location" }).props.onPress(); });
      await act(async () => {
        if (kind === "municipality") {
          root.find(n => n.props.sections && n.props.onSelect).props.onSelect("kommune:Hvidovre");
        } else {
          root.findByType(TextInput).props.onChangeText("Hvidovre");
        }
      });
    }
    await act(async () => { finish(); });
    expect(renderedText(root)).toContain(kind === "hospital" ? "RH" : "HVH");
    expect(renderedText(root)).not.toContain("NOH");
    expect(renderedText(root)).not.toContain("tog for lang tid");
    expect(root.findAllByProps({ testID: "destination-gps-confirmation" })).toHaveLength(0);
  });

  test("old rejection cannot finish, throttle or supply a subsequent lookup", async () => {
    let stale, current;
    mockReverseGeocode
      .mockImplementationOnce(() => new Promise((_, reject) => { stale = reject; }))
      .mockImplementationOnce(() => new Promise(resolve => { current = resolve; }));
    const { root } = await renderTool();
    await pressGps(root);
    await act(async () => { root.findByProps({ testID: "destination-change-location" }).props.onPress(); });
    const retry = () => root.findByProps({ testID: "destination-primary-gps" })
      .find(node => typeof node.props.onPress === "function").props.onPress();
    await act(async () => { retry(); });
    expect(mockReverseGeocode).toHaveBeenCalledTimes(2);
    await act(async () => { stale(new Error("rate limit")); });
    await act(async () => { retry(); });
    expect(mockReverseGeocode).toHaveBeenCalledTimes(2);
    await act(async () => { current([{ city: "Hvidovre", street: "Syntetisk testvej", municipalityCode: "0167" }]); });
    expect(renderedText(root)).toContain("HVH");
    expect(renderedText(root)).not.toContain("begrænset");
  });

  test("late position failure after a manual choice does not retry or geocode", async () => {
    let fail;
    mockGetCurrentPosition.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    const { root } = await renderTool();
    await pressGps(root);
    await act(async () => { root.findByProps({ testID: "destination-change-location" }).props.onPress(); });
    await act(async () => { root.findByType(TextInput).props.onChangeText("Hvidovre"); });
    await act(async () => { fail(new Error("LOCATION_TIMEOUT")); });
    expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1);
    expect(mockReverseGeocode).not.toHaveBeenCalled();
    expect(renderedText(root)).toContain("HVH");
  });

  test("an unreadable revision hides routing and GPS until a successful retry", async () => {
    const service = jest.requireMock("../../services/visitationService");
    const unavailable = { source: "unavailable", reason: "unreadable" };
    service.readVisitationCache.mockResolvedValueOnce(unavailable);
    // A delayed bundle response must not erase the failed initial read.
    const { root } = await renderTool();
    expect(renderedText(root)).toContain("Den gemte visitation kan ikke kontrolleres");
    expect(root.findAllByProps({ testID: "destination-primary-gps" })).toHaveLength(0);
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    const retry = root.find(node => node.props.label === "Prøv igen" && typeof node.props.onPress === "function");
    await act(async () => { retry.props.onPress(); });
    expect(renderedText(root)).toContain("Opdater GPS");
  });

  test("a revision swap discards prior district and requires a fresh lookup", async () => {
    const service = jest.requireMock("../../services/visitationService");
    let finish;
    service.loadVisitationSnapshot.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const { root } = await renderTool();
    await act(async () => { root.findByProps({ testID: "destination-change-location" }).props.onPress(); });
    await act(async () => { root.findByType(TextInput).props.onChangeText("Hvidovre"); });
    expect(renderedText(root)).toContain("HVH");
    await act(async () => { finish({ source: "cache", data: { ...service.LOCAL_VISITATION_DATA, version: "synthetic-v2" } }); });
    expect(renderedText(root)).toContain("synthetic-v2");
    expect(renderedText(root)).toContain("Bekræft placeringen igen");
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test.each(["Sankt Peders Stræde", "Sølvgade"])("unverified street %s has no hospital or override", async street => {
    const { root } = await renderTool();
    await act(async () => { root.findByProps({ testID: "destination-change-location" }).props.onPress(); });
    await act(async () => { root.findByType(TextInput).props.onChangeText(street); });
    expect(renderedText(root)).toContain("Modtagested ikke bekræftet");
    expect(root.findAllByProps({ testID: "destination-manual-hospital-toggle" })).toHaveLength(0);
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test("GPS automatically routes a high-confidence Copenhagen address", async () => {
    mockReverseGeocode.mockResolvedValue([
      {
        street: "Frederiksberg Allé",
        streetNumber: "13A",
        name: "Frederiksberg Allé",
        postalCode: "1621",
        city: "København V",
        district: "Vesterbro",
        subregion: "København",
        region: "Region Hovedstaden",
        formattedAddress: null,
      },
    ]);
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderer.root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    expect(renderedText(renderer.root)).toContain("HVH");
    expect(renderedText(renderer.root)).not.toContain("GPS-præcision");
  });

  test("GPS does not infer a house number from an iOS placemark name when streetNumber is null", async () => {
    mockReverseGeocode.mockResolvedValue([
      {
        street: "Frederiksberg Allé",
        streetNumber: null,
        name: "Frederiksberg Allé 13A",
        postalCode: "1621",
        city: "København V",
        district: "Vesterbro",
        subregion: "København",
        region: "Region Hovedstaden",
        formattedAddress: null,
      },
    ]);
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    expect(renderedText(renderer.root)).toContain("Indtast husnummeret");
  });

  test.each([
    [
      "2300 København S",
      {
        street: "Amagerbrogade",
        name: "100",
        postalCode: "2300",
        city: "København S",
        district: "Sundbyøster",
        subregion: "København",
        region: "Region Hovedstaden",
        formattedAddress: "Amagerbrogade 100, 2300 København S",
      },
    ],
    [
      "2770 Kastrup",
      {
        street: "Kastruplundgade",
        name: "15",
        postalCode: "2770",
        city: "Kastrup",
        district: "Tårnby",
        subregion: "Tårnby",
        region: "Region Hovedstaden",
        formattedAddress: "Kastruplundgade 15, 2770 Kastrup",
      },
    ],
    [
      "2791 Dragør",
      {
        street: "Kirkevej",
        name: "2",
        postalCode: "2791",
        city: "Dragør",
        district: "Dragør",
        subregion: "Dragør",
        region: "Region Hovedstaden",
        formattedAddress: "Kirkevej 2, 2791 Dragør",
      },
    ],
  ])(
    "GPS routes an unmatched Amager street in %s through the postal district matrix",
    async (_label, reverseGeocodeAddress) => {
      mockReverseGeocode.mockResolvedValue([reverseGeocodeAddress]);
      const renderer = await renderTool();
      await pressGps(renderer.root);

      expect(
        renderer.root.findAllByProps({ testID: "destination-result" }).length,
      ).toBeGreaterThan(0);
      expect(renderedText(renderer.root)).toContain("AMH");
      expect(renderedText(renderer.root)).toContain(
        "Amager (2300, 2770 og 2791)",
      );
    },
  );

  test("category picker shows default favourites separately and persists a toggle", async () => {
    const renderer = await renderTool();
    const root = renderer.root;
    act(() => {
      root.findByProps({ testID: "destination-department-toggle" }).props.onPress();
    });
    act(() => {
      root
        .findByProps({ testID: "destination-all-categories-toggle" })
        .props.onPress();
    });

    const text = renderedText(root);
    expect(text).toContain("Favoritter");
    expect(text).toContain("Alle visitationer");
    expect(text).toContain("Medicinsk modtagelse");
    expect(text).toContain("Neurologi");
    expect(text).toContain("Pædiatri");
    expect(text).toContain("Gynækologi");
    expect(text).toContain("Obstetrik");
    expect(text).toContain("Øre-næse-hals");
    expect(text).not.toContain("Akutmodtagelse");

    act(() => {
      root
        .findByProps({
          testID: "destination-category-favourite-gynaekologi",
        })
        .props.onPress();
    });
    const update = mockSetSettings.mock.calls.at(-1)[0];
    expect(update(mockSettings).destinationCategoryFavourites).toEqual([
      "skadestue",
      "medicinsk_modtagelse",
      "neurologi_ekskl_apopleksi",
      "paediatri",
      "obstetrik",
      "oere_naese_hals",
    ]);
  });

  test("an intentionally empty favourite list omits the favourites section", async () => {
    mockSettings = {
      language: "da",
      destinationCategoryFavourites: [],
    };
    const renderer = await renderTool();
    act(() => renderer.root.findByProps({ testID: "destination-department-toggle" }).props.onPress());
    expect(renderedText(renderer.root)).not.toContain("Favoritter");
    expect(renderedText(renderer.root)).toContain("Alle visitationer");
    act(() => {
      renderer.root
        .findByProps({ testID: "destination-all-categories-toggle" })
        .props.onPress();
    });
    expect(renderedText(renderer.root)).not.toContain("Favoritter");
    expect(renderedText(renderer.root)).toContain("Kardiologi");
  });

  test("selects a favourite category directly from its compact chip", async () => {
    const renderer = await renderTool();
    const root = renderer.root;
    act(() => {
      root.findByProps({ testID: "destination-department-toggle" }).props.onPress();
    });

    act(() => {
      root
        .findByProps({
          testID:
            "destination-favourite-category-neurologi_ekskl_apopleksi",
        })
        .props.onPress();
    });

    expect(renderedText(root)).toContain("Neurologi");
    expect(root.findByProps({ testID: "destination-department-toggle" }).props.accessibilityState)
      .toEqual({ expanded: false });
  });

  test("searches all categories and closes the sheet after selection", async () => {
    const renderer = await renderTool();
    const root = renderer.root;
    act(() => {
      root.findByProps({ testID: "destination-department-toggle" }).props.onPress();
    });

    act(() => {
      root
        .findByProps({ testID: "destination-all-categories-toggle" })
        .props.onPress();
    });
    expect(
      root.findByProps({ testID: "destination-all-categories-toggle" }).props
        .accessibilityState,
    ).toEqual({ expanded: true });

    act(() => {
      root
        .findByProps({ testID: "destination-category-search" })
        .props.onChangeText("kardio");
    });
    expect(renderedText(root)).toContain("Kardiologi");
    expect(
      root.findAllByProps({
        testID: "destination-category-option-traumecenter",
      }),
    ).toHaveLength(0);

    act(() => {
      root
        .findByProps({ testID: "destination-category-option-kardiologi" })
        .props.onPress();
    });
    expect(root.findByProps({ testID: "destination-department-toggle" }).props.accessibilityState)
      .toEqual({ expanded: false });
    expect(renderedText(root)).toContain("Kardiologi");
  });

  test("switching the department after GPS reroutes without a second GPS lookup", async () => {
    // destination-switch-explicit-v5: select through the real compact chooser and All visitations modal.
    // Never use accessibility-label fallback: it can click a non-selection control.
    mockReverseGeocode.mockResolvedValue([{
      street: "Frederiksberg Allé", streetNumber: "13A", name: "Frederiksberg Allé",
      postalCode: "1621", city: "København V", district: "Vesterbro",
      subregion: "København", region: "Region Hovedstaden", formattedAddress: null,
    }]);
    const renderer = await renderTool();
    const root = renderer.root;
    await pressGps(root);
    expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    const gpsChecks = mockHasServicesEnabled.mock.calls.length;

    const actionableById = (testID) => root.findAllByProps({ testID })
      .find((node) => typeof node.props.onPress === "function");
    const selectDepartment = async (intent, label) => {
      const toggle = actionableById("destination-department-toggle");
      if (!toggle) throw new Error("The compact department selector is not actionable");
      await act(async () => {
        toggle.props.onPress();
        await Promise.resolve();
      });
      const all = actionableById("destination-all-categories-toggle");
      if (!all) throw new Error("All visitations is not reachable through the compact selector");
      await act(async () => {
        all.props.onPress();
        await Promise.resolve();
      });
      const option = actionableById("destination-category-option-" + intent);
      if (!option) throw new Error("The requested department is not available: " + intent);
      await act(async () => {
        option.props.onPress();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });
      const selectedToggle = actionableById("destination-department-toggle");
      const shownLabel = selectedToggle.findAllByType(Text)
        .flatMap((node) => node.props.children)
        .filter((part) => typeof part === "string").join(" ");
      expect(shownLabel).toContain(label);
      expect(selectedToggle.props.accessibilityState).toEqual({ expanded: false });
    };

    await selectDepartment("medicinsk_modtagelse", "Medicinsk modtagelse");
    expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    expect(mockHasServicesEnabled).toHaveBeenCalledTimes(gpsChecks);

    await selectDepartment("traumecenter", "Traumecenter");
    expect(root.findAllByProps({ testID: "destination-category-unavailable" }).length).toBeGreaterThan(0);
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    expect(root.findAllByProps({ testID: "destination-phone-call" })).toHaveLength(0);
    expect(mockHasServicesEnabled).toHaveBeenCalledTimes(gpsChecks);
  });

  test("a regional-only category fails explicitly after Copenhagen routing", async () => {
    mockReverseGeocode.mockResolvedValue([
      {
        street: "Frederiksberg Allé",
        name: "13A",
        postalCode: "1621",
        city: "København V",
        district: "Vesterbro",
        subregion: "København",
        formattedAddress: "Frederiksberg Allé 13A, 1621 København V",
      },
    ]);
    const renderer = await renderTool();
    const root = renderer.root;
    act(() => {
      root.findByProps({ testID: "destination-department-toggle" }).props.onPress();
    });
    act(() => {
      root
        .findByProps({ testID: "destination-all-categories-toggle" })
        .props.onPress();
    });
    act(() => {
      root
        .findByProps({ testID: "destination-category-option-traumecenter" })
        .props.onPress();
    });
    await pressGps(root);

    expect(
      root.findAllByProps({ testID: "destination-category-unavailable" }).length,
    ).toBeGreaterThan(0);
    expect(renderedText(root)).toContain(
      "findes ikke i routingtabellen for den fundne placering",
    );
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test("favourite status does not alter automatic routing", async () => {
    mockSettings = {
      language: "da",
      destinationCategoryFavourites: [],
    };
    mockReverseGeocode.mockResolvedValue([
      {
        street: "Frederiksberg Allé",
        name: "13A",
        postalCode: "1621",
        city: "København V",
        district: "Vesterbro",
        subregion: "København",
        formattedAddress: "Frederiksberg Allé 13A, 1621 København V",
      },
    ]);
    const renderer = await renderTool();
    await pressGps(renderer.root);
    expect(renderedText(renderer.root)).toContain("HVH");
    expect(
      renderer.root.findAllByProps({ testID: "destination-result" }).length,
    ).toBeGreaterThan(0);
  });

  test("GPS automatically routes an address outside Copenhagen", async () => {
    mockReverseGeocode.mockResolvedValue([
      {
        street: "Slotsgade",
        name: "10",
        postalCode: "3400",
        city: "Hillerød",
        district: "Hillerød",
        subregion: "Hillerød",
        region: "Region Hovedstaden",
        formattedAddress: "Slotsgade 10, 3400 Hillerød",
      },
    ]);
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderer.root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    expect(renderedText(renderer.root)).toContain("NOH");
  });


  test("GPS routes Taastrup via DAR municipality to Hvidovre for emergency reception", async () => {
    mockReverseGeocode.mockResolvedValue([{
      street: "Øtoftegårdsvej", streetNumber: "4", postalCode: "2630",
      city: "Taastrup", municipalityCode: "0169",
      formattedAddress: "Øtoftegårdsvej 4, 2630 Taastrup", distanceMeters: 7,
    }]);
    const renderer = await renderTool();
    await pressGps(renderer.root);
    expect(renderer.root.findAllByProps({ testID: "destination-result" }).length)
      .toBeGreaterThan(0);
    expect(renderedText(renderer.root)).toContain("HVH");
  });

  test("medium confidence requires confirmation before showing a destination", async () => {
    mockGetCurrentPosition.mockResolvedValue(location(60));
    mockReverseGeocode.mockResolvedValue([
      {
        street: "Frederiksberg Allé",
        name: "13A",
        postalCode: "1621",
        city: "København V",
        district: "Vesterbro",
        subregion: "København",
        formattedAddress: "Frederiksberg Allé 13A, 1621 København V",
      },
    ]);
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderedText(renderer.root)).toContain("Kontrollér den fundne adresse");
    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);

    const confirmContainer = renderer.root.findByProps({
      testID: "destination-confirm-address",
    });
    const confirmButton = confirmContainer.find(
      (node) => typeof node.props.onPress === "function",
    );
    await act(async () => {
      confirmButton.props.onPress();
      await Promise.resolve();
    });
    expect(
      renderer.root.findAllByProps({ testID: "destination-result" }).length,
    ).toBeGreaterThan(0);
  });

  test("web requires explicit confirmation of an ordinary Copenhagen street", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode.mockResolvedValue([{
        street: "Gammel Torv", streetNumber: "1", postalCode: "1457",
        city: "København K", formattedAddress: "Gammel Torv 1, 1457 København K", distanceMeters: 7,
      }]);
      const renderer = await renderTool();
      await pressGps(renderer.root);
      const root = renderer.root;
      expect(renderedText(root)).toContain("Bekræft gade");
      expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
      await act(async () => {
        gpsChoiceButton(root, "destination-gps-choice-street-0").props.onPress();
        await Promise.resolve();
      });
      expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("web confirms one municipality without listing Taastrup house numbers", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode.mockResolvedValue(["4T", "4", "6", "6T", "2"].map((number, i) => ({
        street: "Øtoftegårdsvej", streetNumber: number, postalCode: "2630",
        city: "Taastrup", municipalityCode: "0169",
        formattedAddress: `Øtoftegårdsvej ${number}, 2630 Taastrup`, distanceMeters: 5 + i,
      })));
      const renderer = await renderTool();
      await pressGps(renderer.root);
      const root = renderer.root;
      expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
      expect(root.findAllByProps({ testID: "destination-gps-choice-municipality-1" })).toHaveLength(0);
      expect(renderedText(root)).not.toContain("4T");
      await act(async () => {
        gpsChoiceButton(root, "destination-gps-choice-municipality-0").props.onPress();
        await Promise.resolve();
      });
      expect(renderedText(root)).toContain("Høje-Taastrup");
      expect(renderedText(root)).toContain("HVH");
      expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("web does not auto-route when the first five addresses hide a municipal boundary", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      // Model the capped provider response near the real Holte jurisdiction
      // split with synthetic entrances. No inference from these house numbers.
      const addresses = ["1", "3", "5", "7", "9", "2"].map((number, i) => ({
        street: "Testvej", streetNumber: number, postalCode: "2840",
        city: "Holte", municipalityCode: i === 5 ? "0173" : "0230",
        formattedAddress: `Testvej ${number}, 2840 Holte`, distanceMeters: 5 + i,
      }));
      mockReverseGeocode.mockResolvedValue(addresses.slice(0, 5));
      const renderer = await renderTool();
      await pressGps(renderer.root);
      expect(renderedText(renderer.root)).toContain("Vælg kommune");
      expect(renderedText(renderer.root)).toContain("Skift kommune");
      expect(renderedText(renderer.root)).not.toContain("Testvej");
      expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("web asks which municipality when Holte candidates cross the boundary", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      // Synthetic address fixtures with the actual DAR locality/municipality fields.
      mockReverseGeocode.mockResolvedValue(["1", "3", "5"].map((number, i) => ({
        street: "Testvej", streetNumber: number, postalCode: "2840",
        city: "Holte", municipalityCode: i === 2 ? "0173" : "0230",
        formattedAddress: `Testvej ${number}, 2840 Holte`, distanceMeters: 5 + i,
      })));
      const renderer = await renderTool();
      await pressGps(renderer.root);
      const root = renderer.root;
      expect(renderedText(root)).toContain("Vælg kommune");
      expect(renderedText(root)).toContain("Rudersdal (Søllerød)");
      expect(renderedText(root)).toContain("Lyngby-Taarbæk");
      expect(renderedText(root)).not.toContain("Testvej");
      expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
      await act(async () => {
        gpsChoiceButton(root, "destination-gps-choice-municipality-0").props.onPress();
        await Promise.resolve();
      });
      expect(renderedText(root)).toContain("HEH");
      expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test.each([
    ["Vilhelm Thomsens Allé", ["50", "52"]],
    ["August Wimmers Vej", ["14", "16"]],
    ["Valbyholm", ["13", "15", "11", "9", "17"]],
  ])("web shows one Valby municipality choice even without a city street row (%s)", async (street, numbers) => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode.mockResolvedValue(numbers.map((number, i) => ({
        street, streetNumber: number, postalCode: "2500",
        city: "Valby", municipalityCode: "0101",
        formattedAddress: `${street} ${number}, 2500 Valby`, distanceMeters: 5 + i,
      })));
      const renderer = await renderTool();
      await pressGps(renderer.root);
      const root = renderer.root;
      expect(root.findAllByProps({ testID: "destination-gps-choice-address-0" })).toHaveLength(0);
      expect(root.findAllByProps({ testID: "destination-gps-choice-municipality-1" })).toHaveLength(0);
      expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
      await act(async () => {
        gpsChoiceButton(root, "destination-gps-choice-municipality-0").props.onPress();
        await Promise.resolve();
      });
      expect(renderedText(root)).toContain("Valby");
      expect(renderedText(root)).not.toContain(street);
      expect(renderedText(root)).toContain("HVH");
      expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("web applies the selected house number for a city street with address-dependent routing", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode.mockResolvedValue(["13A", "15"].map((number, i) => ({
        street: "Frederiksberg Allé", streetNumber: number, postalCode: "1621",
        city: "København V", formattedAddress: `Frederiksberg Allé ${number}, 1621 København V`, distanceMeters: i + 7,
      })));
      const renderer = await renderTool();
      await pressGps(renderer.root);
      const root = renderer.root;
      expect(renderedText(root)).toContain("Bekræft adresse og husnummer");
      expect(root.findAllByProps({ testID: "destination-gps-choice-address-0" }).length).toBeGreaterThan(0);
      expect(root.findAllByProps({ testID: "destination-gps-choice-address-1" }).length).toBeGreaterThan(0);
      await act(async () => {
        gpsChoiceButton(root, "destination-gps-choice-address-0").props.onPress();
        await Promise.resolve();
      });
      expect(root.findAllByProps({ testID: "destination-gps-confirmation" })).toHaveLength(0);
      expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("web asks for the missing split-street house number without routing first", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode.mockResolvedValue([{
        street: "Jagtvej", postalCode: "2200", city: "København N", municipalityCode: "0101",
      }]);
      const renderer = await renderTool();
      await pressGps(renderer.root);
      await act(async () => {
        gpsChoiceButton(renderer.root, "destination-gps-choice-address-0").props.onPress();
        await Promise.resolve();
      });
      expect(renderedText(renderer.root)).toContain("Husnummer");
      expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("web confirms one ordinary city street without choosing a house or requiring a missing number", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode.mockResolvedValue(["1", "3", undefined].map(streetNumber => ({
        street: "Gammel Torv", streetNumber, postalCode: "1457", city: "København K", municipalityCode: "0101",
      })));
      const { root } = await renderTool();
      await pressGps(root);
      expect(renderedText(root)).toContain("Bekræft gade");
      expect(root.findAllByProps({ testID: "destination-gps-choice-street-0" }).length).toBeGreaterThan(0);
      expect(root.findAllByProps({ testID: "destination-gps-choice-street-1" })).toHaveLength(0);
      expect(root.findAllByProps({ testID: "destination-gps-choice-address-0" })).toHaveLength(0);
      expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
      const oldPress = gpsChoiceButton(root, "destination-gps-choice-street-0").props.onPress;
      await act(async () => { oldPress(); });
      expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
      expect(renderedText(root)).toContain("Gammel Torv · Indre by");
      expect(renderedText(root)).not.toContain("Gammel Torv 1");
      // A stale captured handler cannot re-confirm the old street.
      mockReverseGeocode.mockResolvedValue([{ street: "Uopfundet testgade", streetNumber: "1",
        postalCode: "1457", city: "København K", municipalityCode: "0101" }]);
      await act(async () => {
        root.findAllByProps({ testID: "destination-primary-gps" })[0]
          .find(node => typeof node.props.onPress === "function").props.onPress();
        await Promise.resolve(); await Promise.resolve();
      });
      await act(async () => { oldPress(); });
      expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
      expect(renderedText(root)).toContain("Ikke i visitationstabellen");
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("web can reject an automatic address without exposing a routed result", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode.mockResolvedValue([
        {
          street: "Frederiksberg Allé",
          streetNumber: "13A",
          postalCode: "1621",
          city: "København V",
          formattedAddress: "Frederiksberg Allé 13A, 1621 København V",
        },
      ]);
      const renderer = await renderTool();
      await pressGps(renderer.root);
      const correctionButton = renderer.root.findAll(
        (node) =>
          typeof node.props.onPress === "function" &&
          node.findAllByType?.(Text).some((text) => text.props.children === "Ret adresse"),
      )[0];
      act(() => correctionButton.props.onPress());

      expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
      expect(renderer.root.findAllByProps({ testID: "destination-confirm-address" })).toHaveLength(0);
      expect(renderedText(renderer.root)).toContain("Patientens placering");
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test("ignores a repeated GPS press while the first request is in flight", async () => {
    let resolveLocation;
    mockGetCurrentPosition.mockReturnValue(
      new Promise((resolve) => {
        resolveLocation = resolve;
      }),
    );
    const renderer = await renderTool();
    const button = renderer.root
      .findByProps({ testID: "destination-primary-gps" })
      .find((node) => typeof node.props.onPress === "function");

    let firstRequest;
    await act(async () => {
      firstRequest = button.props.onPress();
      await button.props.onPress();
      await Promise.resolve();
    });
    expect(mockGetCurrentPosition).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveLocation(location());
      await firstRequest;
      await Promise.resolve();
    });
    expect(mockReverseGeocode).toHaveBeenCalledTimes(1);
  });

  test("web GPS retry replaces candidate suggestions instead of reusing stale results", async () => {
    const originalOs = Object.getOwnPropertyDescriptor(Platform, "OS");
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    try {
      mockReverseGeocode
        .mockResolvedValueOnce([
          {
            street: "Frederiksberg Allé",
            streetNumber: "13A",
            postalCode: "1621",
            city: "København V",
            formattedAddress: "Frederiksberg Allé 13A, 1621 København V",
            distanceMeters: 7,
          },
        ])
        .mockResolvedValueOnce([
          {
            street: "Frederiksberg Allé",
            streetNumber: "15",
            postalCode: "1621",
            city: "København V",
            formattedAddress: "Frederiksberg Allé 15, 1621 København V",
            distanceMeters: 5,
          },
        ]);
      const renderer = await renderTool();
      await pressGps(renderer.root);
      expect(renderedText(renderer.root)).toContain("Frederiksberg Allé");

      await act(async () => {
        renderer.root
          .findByProps({ testID: "destination-retry-gps" })
          .props.onPress();
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(mockReverseGeocode).toHaveBeenCalledTimes(2);
      expect(renderedText(renderer.root)).toContain("Frederiksberg Allé");
      expect(renderedText(renderer.root)).not.toContain("Frederiksberg Allé 13A");
      expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    } finally {
      if (originalOs) Object.defineProperty(Platform, "OS", originalOs);
    }
  });

  test.each([-121000, 60000, NaN])("invalid fix time %s never reaches the geocoder", async offset => {
    mockGetCurrentPosition.mockResolvedValue({ timestamp: Date.now() + offset,
      coords: { latitude: 0, longitude: 0, accuracy: 5 } });
    const { root } = await renderTool();
    await pressGps(root);
    expect(mockReverseGeocode).not.toHaveBeenCalled();
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test.each(["cached", "old-current", "multiple"])("native %s fixes need confirmation even at high accuracy", async kind => {
    const fix = { timestamp: Date.now() - (kind === "old-current" ? 60000 : 100),
      coords: { latitude: 0, longitude: 0, accuracy: 5 } };
    if (kind === "cached") {
      mockGetCurrentPosition.mockRejectedValue(new Error("LOCATION_TIMEOUT"));
      mockGetLastKnownPosition.mockResolvedValue(fix);
    } else mockGetCurrentPosition.mockResolvedValue(fix);
    const synthetic = { street: "Syntetisk prøvevej", city: "Hvidovre", municipalityCode: "0167" };
    mockReverseGeocode.mockResolvedValue(kind === "multiple" ? [synthetic, { ...synthetic, street: "Anden prøvevej" }] : [synthetic]);
    const { root } = await renderTool();
    await pressGps(root);
    expect(root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    if (kind !== "multiple") expect(renderedText(root)).toContain("Tidligere GPS-position");
    const confirm = root.findByProps({ testID: "destination-confirm-address" })
      .find(node => typeof node.props.onPress === "function");
    await act(async () => { confirm.props.onPress(); });
    expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
  });

  test("a distant reverse-geocoder match requires confirmation despite accurate GPS", async () => {
    mockReverseGeocode.mockResolvedValue([
      {
        street: "Frederiksberg Allé",
        name: "13A",
        postalCode: "1621",
        city: "København V",
        district: "Vesterbro",
        subregion: "København",
        formattedAddress: "Frederiksberg Allé 13A, 1621 København V",
        distanceMeters: 60,
      },
    ]);
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderedText(renderer.root)).toContain("Kontrollér den fundne adresse");
    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test("permission denial preserves both manual recovery paths", async () => {
    mockGetPermissions.mockResolvedValue({ granted: false });
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderedText(renderer.root)).toContain("Søg adresse manuelt");
    expect(renderedText(renderer.root)).toContain("Vælg hospital manuelt");
    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test("GPS timeout preserves both manual recovery paths", async () => {
    mockGetCurrentPosition.mockRejectedValue(new Error("LOCATION_TIMEOUT"));
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderedText(renderer.root)).toContain("GPS svarede ikke");
    expect(renderedText(renderer.root)).toContain("Søg adresse manuelt");
    expect(renderedText(renderer.root)).toContain("Vælg hospital manuelt");
    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test("reverse-geocoder network failure never produces a destination", async () => {
    mockReverseGeocode.mockRejectedValue(
      Object.assign(new Error("network down"), { code: "provider_error" }),
    );
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderedText(renderer.root)).toContain(
      "Adresseopslaget er midlertidigt utilgængeligt",
    );
    expect(renderedText(renderer.root)).toContain("Søg adresse manuelt");
    expect(renderedText(renderer.root)).toContain("Vælg hospital manuelt");
    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
  });

  test("poor confidence offers recovery and no automatic result", async () => {
    mockGetCurrentPosition.mockResolvedValue(location(101));
    const renderer = await renderTool();
    await pressGps(renderer.root);

    expect(renderer.root.findAllByProps({ testID: "destination-result" })).toHaveLength(0);
    expect(renderedText(renderer.root)).toContain("Prøv GPS igen");
    expect(renderedText(renderer.root)).toContain("Søg adresse manuelt");
    expect(renderedText(renderer.root)).toContain("Vælg hospital manuelt");
  });

  test("keeps the typed street, house number and postcode while resolving a city address", async () => {
    const renderer = await renderTool();
    const root = renderer.root;
    act(() => root.findAllByProps({ testID: "destination-manual-address-toggle" })
      .find(node => typeof node.props.onPress === "function").props.onPress());
    const addressField = () => root.findAllByType(TextInput)
      .find(node => node.props.accessibilityLabel === "Adresse eller kommune");
    for (const part of ["Valby Langgade", " 13", " 1799", " København V"]) {
      await act(async () => {
        const input = addressField();
        input.props.onChangeText(input.props.value + part);
      });
    }
    expect(addressField().props.value).toBe("Valby Langgade 13 1799 København V");
    expect(renderedText(root)).toContain("Vesterbro");
  });

  test.each([
    ["Frederiksberg Allé 13A, 1621 København V", "HVH"],
    ["Slotsgade 10, Hillerød", "NOH"],
    ["Valbyholm 13, 2500 Valby", "HVH"],
    ["Valbyholm 13 2500 Valby", "HVH"],
    ["Valby Langgade 13 1799 København V", "HVH"],
  ])("manual location %s routes automatically", async (input, hospital) => {
    const renderer = await renderTool();
    const root = renderer.root;
    act(() => {
      root
        .findByProps({ testID: "destination-manual-hospital-toggle" });
      const manualToggle = root
        .findAllByProps({ testID: "destination-manual-address-toggle" })
        .find((node) => typeof node.props.onPress === "function");
      manualToggle.props.onPress();
    });
    const addressInput = root.findByType(TextInput);
    await act(async () => {
      addressInput.props.onChangeText(input);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(renderedText(root)).toContain(hospital);
    expect(root.findAllByProps({ testID: "destination-result" }).length).toBeGreaterThan(0);
  });
});
