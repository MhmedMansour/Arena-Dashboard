import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CertificateFiles from "../src/components/CertificateFiles";
import CvProfileView from "../src/components/CvProfileView";
import ShareShowcaseModal from "../src/components/ShareShowcaseModal";
import {
  attachLibraryFileToCertificate,
  buildCertificate,
  certificateFileBlobIds,
  certificateFileCounts,
  createCertificateFileItem,
  detachLibraryFileFromCertificate,
  getCertificateFiles,
  listAttachableCertificateFiles,
  splitCertificateLibrary,
  CERTIFICATES_FILE_CATEGORY,
} from "../src/services/certificateLinks";
import {
  loadCvData,
  saveCvData,
} from "../src/services/syncService";
import {
  CvCertification,
  CvProfileData,
  LibraryFileItem,
} from "../src/types/mhmed";
import { DEFAULT_CV_DATA, DEFAULT_SETTINGS } from "../src/data/mhmedSeedData";

const noop = () => {};

const cert = (id: string, overrides: Partial<CvCertification> = {}): CvCertification =>
  buildCertificate({
    id,
    title: `شهادة ${id}`,
    issuer: "جهة مانحة",
    year: "2026",
    category: "اعتماد هندسي",
    selectedForDisplay: true,
    ...overrides,
  });

const libraryFile = (
  id: string,
  overrides: Partial<LibraryFileItem> = {}
): LibraryFileItem => ({
  id,
  name: `${id}.pdf`,
  cat: CERTIFICATES_FILE_CATEGORY,
  project: "",
  size: 2048,
  date: 1700000000000,
  selectedForDisplay: true,
  ...overrides,
});

test("buildCertificate normalises blanks and always yields a CV-ready record", () => {
  const created = buildCertificate({
    id: "cert-9",
    title: "  AutoCAD 2D  ",
    issuer: " ",
    year: "",
    category: "  ",
    selectedForDisplay: false,
  });
  assert.equal(created.title, "AutoCAD 2D");
  assert.equal(created.issuer, "");
  assert.equal(created.year, "");
  assert.equal(created.category, "اعتماد هندسي", "empty category falls back to the default");
  assert.equal(created.selectedForDisplay, false);
  assert.equal(
    buildCertificate({ id: "cert-10", title: "x" }).selectedForDisplay,
    true,
    "a certificate is shown in the showcase unless explicitly hidden"
  );
});

test("certificate files link by stable ID and stay isolated per certificate", () => {
  const files = [
    createCertificateFileItem(
      "cert-1",
      { name: "autocad-diploma.pdf", size: 4096, mimeType: "application/pdf" },
      { id: "cert-file-1", now: 1700000005000 }
    ),
    createCertificateFileItem(
      "cert-2",
      { name: "maximo.jpg", size: 9000 },
      { id: "cert-file-2", now: 1700000009000 }
    ),
    libraryFile("loose-scan"),
    libraryFile("cad-sample", { cat: "عينات الأعمال" }),
  ];

  const first = files[0];
  assert.equal(first.cat, "الشهادات");
  assert.equal(first.certificateId, "cert-1");
  assert.equal(first.selectedForDisplay, true);

  assert.deepEqual(
    getCertificateFiles(files, "cert-1").map((f) => f.id),
    ["cert-file-1"]
  );
  assert.deepEqual(
    getCertificateFiles(files, "cert-2").map((f) => f.id),
    ["cert-file-2"]
  );
  assert.deepEqual(certificateFileCounts(files), { "cert-1": 1, "cert-2": 1 });
  assert.deepEqual(
    listAttachableCertificateFiles(files, "cert-1").map((f) => f.id),
    ["loose-scan"],
    "only unlinked certificate-category files can be attached"
  );
  assert.deepEqual(listAttachableCertificateFiles(files, ""), []);
});

test("linking, unlinking and certificate deletion keep the library consistent", () => {
  const base = [
    cert("cert-1"),
    libraryFile("loose-scan"),
    libraryFile("other-cert-file", { certificateId: "cert-9" }),
  ];
  const files = base.slice(1);

  const linked = attachLibraryFileToCertificate(files, "cert-1", "loose-scan");
  assert.equal(linked.find((f) => f.id === "loose-scan")?.certificateId, "cert-1");
  assert.equal(certificateFileCounts(linked)["cert-1"], 1);
  assert.ok(files.find((f) => f.id === "loose-scan")?.certificateId === undefined,
    "the original array is never mutated");

  // re-attaching an already linked file must not move it to another certificate
  const relinked = attachLibraryFileToCertificate(linked, "cert-2", "loose-scan");
  assert.equal(relinked.find((f) => f.id === "loose-scan")?.certificateId, "cert-1");

  const detached = detachLibraryFileFromCertificate(relinked, "loose-scan");
  assert.equal(detached.find((f) => f.id === "loose-scan")?.certificateId, undefined);
  assert.equal(detached.find((f) => f.id === "other-cert-file")?.certificateId, "cert-9",
    "unlinking one file never touches another certificate");

  const { kept, removed } = splitCertificateLibrary(
    attachLibraryFileToCertificate(files, "cert-1", "loose-scan"),
    "cert-1"
  );
  assert.deepEqual(removed.map((f) => f.id), ["loose-scan"]);
  assert.deepEqual(kept.map((f) => f.id), ["other-cert-file"]);
  assert.deepEqual(certificateFileBlobIds(kept.concat(removed), "cert-1"), ["loose-scan"]);
  assert.deepEqual(base[0].title, "شهادة cert-1");
});

test("certificate records survive the CV localStorage round-trip with their files", () => {
  const store = new Map<string, string>();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
  try {
    const nextCv: CvProfileData = {
      ...DEFAULT_CV_DATA,
      certifications: [
        ...DEFAULT_CV_DATA.certifications,
        cert("cert-new", { title: "دورة سلامة مهنية" }),
      ],
    };
    saveCvData(nextCv);
    const reloaded = loadCvData();
    assert.equal(reloaded.certifications.length, nextCv.certifications.length);
    assert.ok(
      reloaded.certifications.some((c) => c.id === "cert-new" && c.title === "دورة سلامة مهنية"),
      "a certificate added from the dashboard is present in the CV data"
    );
    // old stored CV rows without any certificate link keep working
    store.set("mhmed-cv-v2", JSON.stringify({ certifications: [{ id: "cert-legacy", title: "t", issuer: "i", year: "2020" }] }));
    assert.equal(loadCvData().certifications.length, 1);
    assert.equal(loadCvData().certifications[0]!.id, "cert-legacy");
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("certificate file panel exposes add / preview / download / delete per certificate", () => {
  const files = [
    createCertificateFileItem("cert-1", { name: "diploma.pdf", size: 4096 }, { id: "cf-1" }),
    createCertificateFileItem("cert-1", { name: "older-scan.png", size: 1024 }, { id: "cf-0", now: 1600000000000 }),
    createCertificateFileItem("cert-2", { name: "other-cert.pdf", size: 512 }, { id: "cf-2" }),
    libraryFile("loose"),
  ];
  const html = renderToStaticMarkup(
    createElement(CertificateFiles, {
      certificateId: "cert-1",
      certificateTitle: "دورة Revit MEP",
      files,
      onUploadCertificateFiles: async () => {},
      onLinkLibraryFile: noop,
      onPreviewCertificateFile: noop,
      onDownloadCertificateFile: noop,
      onDeleteCertificateFile: async () => {},
    })
  );
  assert.match(html, /ملف الشهادة \(2\)/);
  assert.match(html, /diploma\.pdf/);
  assert.match(html, /older-scan\.png/);
  assert.doesNotMatch(html, /other-cert\.pdf/, "another certificate's files stay hidden");
  for (const action of ["معاينة", "تنزيل", "حذف"]) {
    assert.ok(html.includes(`${action} diploma.pdf`), action);
  }
  assert.match(html, /إضافة ملف الشهادة/);
  assert.match(html, /aria-label="إضافة ملف لشهادة دورة Revit MEP"/);
  assert.match(html, /<option value="loose">loose\.pdf<\/option>/,
    "floating library scans are offered for linking, not listed as attached");
  assert.doesNotMatch(html, /معاينة loose\.pdf/);
});

test("certificate panel locks uploads for unsaved CV drafts and stays quiet in compact mode", () => {
  const files = [
    createCertificateFileItem("cert-draft", { name: "x.pdf", size: 1 }, { id: "cf-x" }),
  ];
  const locked = renderToStaticMarkup(
    createElement(CertificateFiles, {
      certificateId: "cert-draft",
      certificateTitle: "مسودة",
      files,
      locked: true,
      onUploadCertificateFiles: async () => {},
      onPreviewCertificateFile: noop,
      onDownloadCertificateFile: noop,
      onDeleteCertificateFile: async () => {},
    })
  );
  assert.match(locked, /disabled=""/);
  assert.match(locked, /احفظ تعديلات السيرة الذاتية أولاً/);
  assert.doesNotMatch(locked, /ربط ملف موجود/);

  const compact = renderToStaticMarkup(
    createElement(CertificateFiles, {
      certificateId: "cert-none",
      certificateTitle: "بلا ملفات",
      files,
      compact: true,
      onUploadCertificateFiles: async () => {},
      onPreviewCertificateFile: noop,
      onDownloadCertificateFile: noop,
      onDeleteCertificateFile: async () => {},
    })
  );
  assert.match(compact, /ملف الشهادة \(0\)/);
  assert.match(compact, /أضف صورة\/PDF الشهادة/);
  assert.doesNotMatch(compact, /المزامنة تنقل بياناته/);
});

test("the share showcase carries certificate files into the live preview and export", () => {
  const files = [
    createCertificateFileItem(
      "cert-1",
      { name: "pmp-cert.pdf", size: 3072 },
      { id: "cf-pmp" }
    ),
  ];
  const cvData: CvProfileData = {
    ...DEFAULT_CV_DATA,
    certifications: [cert("cert-1", { title: "PMP المعتمدة" })],
  };
  const html = renderToStaticMarkup(
    createElement(ShareShowcaseModal, {
      open: true,
      onClose: noop,
      cv: cvData,
      profile: DEFAULT_SETTINGS.profile,
      files,
      projects: [],
      onToggleFileDisplay: noop,
      onToggleProjectDisplay: noop,
      onToggleCertDisplay: noop,
      onPreviewFile: noop,
      onNotify: noop,
    })
  );
  assert.match(html, /PMP المعتمدة/);
  assert.match(html, /pmp-cert\.pdf/, "linked file is previewable from the showcase");
});

test("the CV page renders dashboard certificates and their attached files", () => {
  const cvWithCert: CvProfileData = {
    ...DEFAULT_CV_DATA,
    certifications: [
      ...DEFAULT_CV_DATA.certifications,
      cert("cert-cv-7", { title: "شهادة OSHA من اللوحة" }),
    ],
  };
  const files: LibraryFileItem[] = [
    createCertificateFileItem(
      "cert-cv-7",
      { name: "osha-certificate.pdf", size: 8192 },
      { id: "cf-osha" }
    ),
  ];
  const html = renderToStaticMarkup(
    createElement(CvProfileView, {
      cv: cvWithCert,
      profile: DEFAULT_SETTINGS.profile,
      onUpdateCv: noop,
      onOpenAvatarSettings: noop,
      onNotify: noop,
      files,
      onUploadProjectFiles: async () => {},
      onPreviewProjectFile: noop,
      onDownloadProjectFile: noop,
      onDeleteProjectFile: async () => {},
      onUploadCertificateFiles: async () => {},
      onLinkLibraryFile: noop,
      onPreviewCertificateFile: noop,
      onDownloadCertificateFile: noop,
      onDeleteCertificateFile: async () => {},
    })
  );
  assert.match(html, /شهادة OSHA من اللوحة/);
  assert.match(html, /osha-certificate\.pdf/);
  assert.match(html, /مربوط بالسيرة الذاتية|ملف الشهادة \(1\)/);
});
