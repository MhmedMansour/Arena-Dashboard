import { useRef, useState } from "react";
import {
  Check,
  Download,
  Eye,
  FileText,
  Link2,
  Paperclip,
  Trash2,
  Upload,
} from "lucide-react";
import { LibraryFileItem } from "../types/mhmed";
import { formatFileSize } from "../services/archiveStorage";
import {
  getCertificateFiles,
  listAttachableCertificateFiles,
} from "../services/certificateLinks";

export interface CertificateFileActions {
  files: LibraryFileItem[];
  onUploadCertificateFiles: (
    certificateId: string,
    uploads: File[]
  ) => Promise<void>;
  /** Optional: link an already-uploaded library file to the certificate. */
  onLinkLibraryFile?: (certificateId: string, fileId: string) => void;
  onPreviewCertificateFile: (file: LibraryFileItem) => void;
  onDownloadCertificateFile: (file: LibraryFileItem) => void;
  onDeleteCertificateFile: (file: LibraryFileItem) => Promise<void>;
}

interface CertificateFilesProps extends CertificateFileActions {
  certificateId: string;
  certificateTitle: string;
  /** Compact = no long storage hint (used inside the CV qualification card). */
  compact?: boolean;
  /**
   * True while the certificate itself is still an unsaved draft (CV edit studio) —
   * files can only be attached once the certificate exists.
   */
  locked?: boolean;
}

const FILE_ACCEPT =
  "application/pdf,image/png,image/jpeg,image/webp,image/gif,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export default function CertificateFiles({
  certificateId,
  certificateTitle,
  files,
  onUploadCertificateFiles,
  onLinkLibraryFile,
  onPreviewCertificateFile,
  onDownloadCertificateFile,
  onDeleteCertificateFile,
  compact = false,
  locked = false,
}: CertificateFilesProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [linkValue, setLinkValue] = useState("");

  const attached = getCertificateFiles(files, certificateId);
  const attachable = listAttachableCertificateFiles(files, certificateId);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const uploads = Array.from(e.target.files || []);
    e.target.value = "";
    if (!uploads.length || locked) return;
    setBusy(true);
    setError("");
    try {
      await onUploadCertificateFiles(certificateId, uploads);
    } catch {
      setError("تعذر حفظ ملف الشهادة، تحقق من مساحة تخزين المتصفح وحاول مجدداً.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`mh-cert-files${compact ? " compact" : ""}`}>
      <div className="mh-flex-between">
        <b>
          <Paperclip size={12} style={{ display: "inline", verticalAlign: -2 }} />{" "}
          ملف الشهادة ({attached.length})
        </b>
        <button
          type="button"
          className="sa-btn-subtle"
          disabled={busy || locked}
          title={
            locked ? "احفظ الشهادة أولاً ثم أرفق ملفها" : "إضافة ملف الشهادة"
          }
          aria-label={`إضافة ملف لشهادة ${certificateTitle}`}
          onClick={() => input.current?.click()}
        >
          <Upload size={13} /> {busy ? "جارٍ الحفظ…" : "إضافة ملف الشهادة"}
        </button>
      </div>

      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={FILE_ACCEPT}
        disabled={busy || locked}
        aria-label={`اختيار ملف شهادة ${certificateTitle}`}
        onChange={handleUpload}
      />

      {attached.length === 0 && !locked && (
        <p className="mh-project-files-hint">
          لا يوجد ملف مرفق بعد — أضف صورة/PDF الشهادة ليظهر مرفقها مع السيرة الذاتية.
        </p>
      )}
      {locked && (
        <p className="mh-project-files-hint">
          احفظ تعديلات السيرة الذاتية أولاً، ثم يمكنك إرفاق ملف هذه الشهادة.
        </p>
      )}

      <ul className="mh-project-file-list">
        {attached.map((file) => (
          <li key={file.id}>
            <FileText size={15} className="sa-copper-icon" />
            <div className="mh-project-file-name">
              <b title={file.name} dir="auto">
                {file.name}
              </b>
              <small>{formatFileSize(file.size)}</small>
            </div>
            <div className="mh-btn-row">
              <button
                type="button"
                className="sa-btn-subtle"
                title="معاينة"
                aria-label={`معاينة ${file.name}`}
                onClick={() => onPreviewCertificateFile(file)}
              >
                <Eye size={13} />
              </button>
              <button
                type="button"
                className="sa-btn-subtle"
                title="تنزيل"
                aria-label={`تنزيل ${file.name}`}
                onClick={() => onDownloadCertificateFile(file)}
              >
                <Download size={13} />
              </button>
              <button
                type="button"
                className="sa-btn-subtle"
                disabled={busy}
                title="حذف"
                aria-label={`حذف ${file.name}`}
                onClick={async () => {
                  if (
                    !window.confirm(`حذف الملف «${file.name}» من الشهادة والمكتبة؟`)
                  )
                    return;
                  setBusy(true);
                  setError("");
                  try {
                    await onDeleteCertificateFile(file);
                  } catch {
                    setError("تعذر حذف الملف. حاول مجدداً.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </li>
        ))}
      </ul>

      {onLinkLibraryFile && attachable.length > 0 && !locked && (
        <div className="mh-cert-link-row">
          <select
            className="mh-select"
            value={linkValue}
            aria-label="ربط ملف شهادات موجود في المكتبة"
            onChange={(e) => setLinkValue(e.target.value)}
          >
            <option value="">ربط ملف موجود في مكتبة الشهادات…</option>
            {attachable.map((file) => (
              <option key={file.id} value={file.id}>
                {file.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="sa-btn-subtle"
            disabled={!linkValue || busy}
            onClick={() => {
              const target = attachable.find((f) => f.id === linkValue);
              if (!target) return;
              onLinkLibraryFile(certificateId, target.id);
              setLinkValue("");
            }}
          >
            <Link2 size={13} /> ربط
          </button>
        </div>
      )}

      {attached.length > 0 && !compact && (
        <p className="mh-project-files-hint">
          <Check size={11} style={{ display: "inline", verticalAlign: -1 }} /> ملف
          الشهادة مربوط ببيانات السيرة الذاتية ويظهر معها في صفحة الـ CV ونسخة الطباعة.
        </p>
      )}
      {!compact && (
        <p className="mh-project-files-hint">
          محتوى الملف محفوظ في هذا المتصفح؛ المزامنة تنقل بياناته لا محتواه — احتفظ
          بنسخة أصلية.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
