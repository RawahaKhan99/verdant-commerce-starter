
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  AlertTriangle,
  Loader2,
  X,
} from "lucide-react";

type Props = {
  productId: string;
  productName: string;
  isArchived: boolean;
};

export default function ArchiveProductButton({
  productId,
  productName,
  isArchived,
}: Props) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function updateStatus(archive: boolean) {
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}/archive`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            isArchived: archive,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Operation failed.");
        if (archive && !dialogRef.current?.open) {
          dialogRef.current?.showModal();
        }
        return;
      }

      dialogRef.current?.close();
      router.refresh();

    } catch {
      setError("Unable to connect to the server.");

      if (!dialogRef.current?.open) {
        dialogRef.current?.showModal();
      }
    } finally {
      setLoading(false);
    }
  }

  function openArchiveDialog() {
    setError("");
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    if (!loading) {
      dialogRef.current?.close();
    }
  }

  return (
    <>
      {isArchived ? (
        <button
          type="button"
          onClick={() => updateStatus(false)}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <ArchiveRestore size={14} />
          )}
          Restore
        </button>
      ) : (
        <button
          type="button"
          onClick={openArchiveDialog}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 disabled:opacity-50"
        >
          <Archive size={14} />
          Archive
        </button>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={`archive-title-${productId}`}
        onCancel={(event) => {
          if (loading) event.preventDefault();
        }}
        className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-gray-200 bg-white p-0 text-left text-gray-800 shadow-2xl backdrop:bg-slate-950/60"
      >
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-start justify-between">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50">
              <AlertTriangle
                size={27}
                className="text-amber-600"
              />
            </div>

            <button
              type="button"
              onClick={closeDialog}
              disabled={loading}
              aria-label="Close archive dialog"
              className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>

          <h2
            id={`archive-title-${productId}`}
            className="text-xl font-bold text-gray-900"
          >
            Archive Product?
          </h2>

          <p className="mt-3 text-sm leading-6 text-gray-600">
            This product will be hidden from your storefront
            and will no longer be available for purchase.
          </p>

          <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
            <p className="break-words font-semibold text-gray-900">
              {productName}
            </p>
          </div>

          <p className="mt-3 text-sm text-gray-500">
            The product and its order history will be preserved.
            You can restore it later.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeDialog}
              disabled={loading}
              className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={() => updateStatus(true)}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {loading ? (
                <Loader2
                  size={16}
                  className="animate-spin"
                />
              ) : (
                <Archive size={16} />
              )}
              {loading ? "Archiving..." : "Archive Product"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
