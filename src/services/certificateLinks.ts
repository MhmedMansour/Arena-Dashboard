/**
 * Certificate ↔ CV ↔ library-file helpers.
 *
 * Certificates live inside the CV record (`CvProfileData.certifications`) and the
 * dashboard "certificates" tab edits that same record, so any add/edit/delete is
 * immediately visible on the CV page, in the printable CV and in the showcase.
 *
 * Evidence files stay in the library (`LibraryFileItem[]`) and are linked to their
 * certificate through the stable `certificateId` field — the same pattern used by
 * `cvProjectId` for CV project attachments. Keeping the link on the file side means
 * nothing is duplicated and the association survives save/load/sync round-trips.
 */
import { CvCertification, LibraryFileItem } from "../types/mhmed";

/** Library category used for certificate documents. */
export const CERTIFICATES_FILE_CATEGORY = "الشهادات";

export interface CertificateFileSeed {
  name: string;
  size: number;
  mimeType?: string;
}

/** Build the certificate record that both the dashboard and the CV consume. */
export function buildCertificate(
  input: Partial<CvCertification> & { id: string }
): CvCertification {
  return {
    id: input.id,
    title: (input.title || "").trim(),
    issuer: (input.issuer || "").trim(),
    year: (input.year || "").trim(),
    category: (input.category || "").trim() || "اعتماد هندسي",
    selectedForDisplay: input.selectedForDisplay !== false,
  };
}

/** Build a library file record attached to a certificate. */
export function createCertificateFileItem(
  certificateId: string,
  seed: CertificateFileSeed,
  options: { id: string; now?: number; project?: string }
): LibraryFileItem {
  return {
    id: options.id,
    name: seed.name,
    cat: CERTIFICATES_FILE_CATEGORY,
    project: options.project || "",
    certificateId,
    size: seed.size,
    date: options.now ?? Date.now(),
    mimeType: seed.mimeType || undefined,
    selectedForDisplay: true,
  };
}

/** Every file linked to one certificate, newest first. */
export function getCertificateFiles(
  files: LibraryFileItem[],
  certificateId: string
): LibraryFileItem[] {
  return files
    .filter((f) => f.certificateId === certificateId)
    .sort((a, b) => b.date - a.date);
}

/** How many evidence files each certificate has (for badges in lists). */
export function certificateFileCounts(
  files: LibraryFileItem[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const f of files) {
    if (!f.certificateId) continue;
    counts[f.certificateId] = (counts[f.certificateId] || 0) + 1;
  }
  return counts;
}

/**
 * Certificate-category files that are still floating in the library. Surfacing them
 * lets a document uploaded from the file archive be linked to a certificate and thus
 * appear on the CV.
 */
export function listAttachableCertificateFiles(
  files: LibraryFileItem[],
  certificateId: string
): LibraryFileItem[] {
  if (!certificateId) return [];
  return files.filter(
    (f) => !f.certificateId && f.cat === CERTIFICATES_FILE_CATEGORY
  );
}

/** Link an existing library file to a certificate (returns a new array). */
export function attachLibraryFileToCertificate(
  files: LibraryFileItem[],
  certificateId: string,
  fileId: string
): LibraryFileItem[] {
  return files.map((f) =>
    f.id === fileId && !f.certificateId
      ? { ...f, certificateId, cat: f.cat || CERTIFICATES_FILE_CATEGORY }
      : f
  );
}

/** Un-link a file from its certificate without deleting the file itself. */
export function detachLibraryFileFromCertificate(
  files: LibraryFileItem[],
  fileId: string
): LibraryFileItem[] {
  return files.map((f) =>
    f.id === fileId ? { ...f, certificateId: undefined } : f
  );
}

/**
 * Split the library when a certificate is deleted: the linked evidence files are
 * removed with it, everything else stays untouched.
 */
export function splitCertificateLibrary(
  files: LibraryFileItem[],
  certificateId: string
): { kept: LibraryFileItem[]; removed: LibraryFileItem[] } {
  const kept: LibraryFileItem[] = [];
  const removed: LibraryFileItem[] = [];
  for (const f of files) {
    (f.certificateId === certificateId ? removed : kept).push(f);
  }
  return { kept, removed };
}

/** Ids of the files that must be purged from binary storage with a certificate. */
export function certificateFileBlobIds(
  files: LibraryFileItem[],
  certificateId: string
): string[] {
  return files
    .filter((f) => f.certificateId === certificateId)
    .map((f) => f.id);
}
