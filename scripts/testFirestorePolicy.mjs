import assert from "node:assert/strict";
import { initializeApp as initializeAdmin, deleteApp as deleteAdmin } from "firebase-admin/app";
import { getFirestore as adminFirestore } from "firebase-admin/firestore";
import { initializeApp, deleteApp } from "firebase/app";
import {
  collection, collectionGroup, connectFirestoreEmulator, deleteDoc, doc,
  getDocFromServer, getDocsFromServer, getFirestore, query, setDoc,
  terminate, updateDoc, where,
} from "firebase/firestore";

// Never run with real credentials or a non-local emulator. The fixed demo
// project has no live resources. No values are sourced from production.
const mode = process.argv[2];
assert.ok(["deny-all", "containment"].includes(mode));
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
const projectId = "demo-ambuassist-rules";
const admin = initializeAdmin({ projectId }, "synthetic-rules");
const db = adminFirestore(admin);
const referenceKeys = ["abcstamp", "apgar", "bg_acidbase", "bg_infection", "bvc", "cfs", "dest", "flacc", "hints", "news2", "nihss", "press", "spine", "support_numbers", "trombolysis", "wells", "wjd"];
const fixtures = {
  ...Object.fromEntries(referenceKeys.map(key => [`references/${key}`, { key, version: 1 }])),
  "references/news2": { key: "news2", version: 1, disclaimer: { da: "synthetic", en: "synthetic" }, sources: [] },
  "references/private": { key: "private", synthetic: true },
  "references/press": { key: "press", extraPrivateField: "synthetic only" },
  "hospital_numbers/BBH_main": { hospitalCode: "BBH", active: true, phone: "+4500000000" },
  "hospital_numbers/BBH_inactive": { hospitalCode: "BBH", active: false, phone: "+4500000001" },
  "hospital_numbers/OTHER": { hospitalCode: "OTHER", active: true, phone: "+4500000002" },
  "support_numbers/synthetic-active": { nameDa: "Synthetic", nameEn: "Synthetic", phone: "+4500000000", active: true },
  "support_numbers/synthetic-inactive": { nameDa: "Synthetic inactive", nameEn: "Synthetic inactive", phone: "+4500000001", active: false },
  "visitation_regions/regionh": { activeVersion: "v1", updatedAt: "2000-01-01", legacyExtraField: "synthetic" },
  "visitation_regions/regionh/versions/v1": { version: "v1", active: true },
  "visitation_regions/regionh/versions/v1/areas/byen": { key: "byen", map: {} },
  "visitation_regions/regionh/versions/v1/areas/regionMidt": { key: "regionMidt", map: {} },
  "visitation_regions/regionh/versions/draft/areas/byen": { key: "byen", map: {} },
  "visitation_regions/other": { synthetic: true },
  "watchSimulationRooms/synthetic": { snapshot: {}, ownerHash: "synthetic", expiresAt: "2000-01-01" },
  "users/synthetic": { private: "synthetic" },
  "support_numbers/synthetic-active/private/child": { private: "synthetic" },
  "visitation_regions/regionh/versions/v1/areas/byen/private/child": { private: "synthetic" },
};
let tested = 0;
const denied = async (promise) => {
  await assert.rejects(promise, (e) => e?.code === "permission-denied");
  tested++;
};
const allowed = async (promise, count) => {
  const snapshot = await promise;
  if (count != null) assert.equal(snapshot.size, count);
  else assert.equal(snapshot.exists(), true);
  tested++;
};
const clients = [];
try {
  const batch = db.batch();
  for (const [path, data] of Object.entries(fixtures)) batch.set(db.doc(path), data);
  await batch.commit();
  // Admin SDK bypasses client rules. The production API still depends on IAM.
  assert.equal((await db.doc("watchSimulationRooms/synthetic").get()).exists, true);

  for (const [role, token] of [
    ["guest", undefined],
    ["user", { sub: "synthetic-user", user_id: "synthetic-user" }],
    ["admin-claim", { sub: "synthetic-admin", user_id: "synthetic-admin", admin: true }],
  ]) {
    const app = initializeApp({ projectId, apiKey: "synthetic" }, role);
    const client = getFirestore(app);
    clients.push({ app, client });
    connectFirestoreEmulator(client, "127.0.0.1", 8080, token ? { mockUserToken: token } : {});
    const get = path => getDocFromServer(doc(client, path));
    const list = path => getDocsFromServer(collection(client, path));
    const hospital = code => getDocsFromServer(query(collection(client, "hospital_numbers"), where("hospitalCode", "==", code)));
    if (mode === "containment") {
      for (const key of referenceKeys) await allowed(get(`references/${key}`));
      await allowed(hospital("BBH"), 2);
      await allowed(hospital("OTHER"), 1);
      await allowed(list("hospital_numbers"), 3);
      await allowed(list("support_numbers"), 2);
      await allowed(get("visitation_regions/regionh"));
      await allowed(list("visitation_regions/regionh/versions/v1/areas"), 2);
      await allowed(list("visitation_regions/regionh/versions/draft/areas"), 1);
    } else {
      for (const key of referenceKeys) await denied(get(`references/${key}`));
      await denied(hospital("BBH"));
      await denied(hospital("OTHER"));
      await denied(list("hospital_numbers"));
      await denied(list("support_numbers"));
      await denied(get("visitation_regions/regionh"));
      await denied(list("visitation_regions/regionh/versions/v1/areas"));
      await denied(list("visitation_regions/regionh/versions/draft/areas"));
    }
    for (const path of [
      "references/private", "hospital_numbers/BBH_main",
      "support_numbers/synthetic-active", "visitation_regions/other",
      "visitation_regions/regionh/versions/v1", "visitation_regions/regionh/versions/v1/areas/byen",
      "watchSimulationRooms/synthetic", "users/synthetic", "support_numbers/synthetic-active/private/child",
      "visitation_regions/regionh/versions/v1/areas/byen/private/child",
    ]) await denied(get(path));
    for (const path of [
      "references", "visitation_regions",
      "visitation_regions/regionh/versions", "visitation_regions/other/versions/v1/areas",
      "watchSimulationRooms", "users", "support_numbers/synthetic-active/private",
      "visitation_regions/regionh/versions/v1/areas/byen/private",
    ]) await denied(list(path));
    await denied(getDocsFromServer(collectionGroup(client, "areas")));
    await denied(getDocsFromServer(collectionGroup(client, "support_numbers")));
    await denied(getDocsFromServer(collectionGroup(client, "hospital_numbers")));
    for (const path of [
      "references/news2", "hospital_numbers/BBH_main", "support_numbers/synthetic-active",
      "visitation_regions/regionh", "visitation_regions/regionh/versions/v1/areas/byen",
      "watchSimulationRooms/synthetic", "users/synthetic",
    ]) {
      await denied(setDoc(doc(client, path + "-new"), { uid: role, admin: true }));
      await denied(setDoc(doc(client, path), { role: "admin", arbitrary: "synthetic" }));
      await denied(updateDoc(doc(client, path), { ownerId: "other", admin: true }));
      await denied(deleteDoc(doc(client, path)));
    }
  }
  console.log(`Firestore synthetic ${mode}: ${tested} permission assertions passed; Admin SDK read preserved.`);
} finally {
  for (const { app, client } of clients) {
    await terminate(client);
    await deleteApp(app);
  }
  await db.terminate();
  await deleteAdmin(admin);
}
