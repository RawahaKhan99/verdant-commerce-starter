
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Trash2,
  X,
  Loader2,
} from "lucide-react";

type DeleteProductButtonProps = {
  productId: string;
  productName: string;
};

export default function DeleteProductButton({
  productId,
  productName,
}: DeleteProductButtonProps) {
  const router = useRouter();

  const dialogRef = useRef<HTMLDialogElement>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);

  // Open the custom confirmation modal.
  function openDialog() {
    setError("");
    dialogRef.current?.showModal();
  }

  // Close the modal safely.
  function closeDialog() {
    if (!loading) {
      dialogRef.current?.close();
    }
  }

  // Delete the product using the protected API.
  async function handleDelete() {
    if (loading || deleted) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/products/${encodeURIComponent(productId)}`,
        {
          method: "DELETE",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        setError(
          result.error || "Unable to delete product."
        );
        return;
      }

      // Close modal and refresh the server component.
      setDeleted(true);
      dialogRef.current?.close();
      router.refresh();

    } catch {
      setError(
        "Unable to connect to the server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Delete button in products table */}
      <button
        type="button"
        onClick={openDialog}
        disabled={loading || deleted}
        className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Trash2 size={14} />
        Delete
      </button>

      {/* Beautiful in-page confirmation modal */}
      <dialog
        ref={dialogRef}
        aria-labelledby={`delete-title-${productId}`}
        aria-describedby={`delete-description-${productId}`}
        onCancel={(event) => {
          if (loading) {
            event.preventDefault();
          }
        }}
        className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-gray-200 bg-white p-0 text-left text-gray-800 shadow-2xl backdrop:bg-slate-950/60"
      >
        <div className="p-6 sm:p-7">

          {/* Header icon and close control */}
          <div className="mb-5 flex items-start justify-between">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50">
              <AlertTriangle
                size={27}
                className="text-red-600"
              />
            </div>

            <button
              type="button"
              onClick={closeDialog}
              disabled={loading}
              aria-label="Close confirmation dialog"
              className="rounded-lg p-2 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>

          {/* Dialog title */}
          <h2
            id={`delete-title-${productId}`}
            className="text-xl font-bold text-gray-900"
          >
            Delete Product?
          </h2>

          {/* Description */}
          <div
            id={`delete-description-${productId}`}
            className="mt-3 space-y-3 text-sm leading-6 text-gray-600"
          >
            <p>
              Are you sure you want to permanently delete
              this product?
            </p>

            <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
              <p className="break-words font-semibold text-gray-900">
                {productName}
              </p>
            </div>

            <p>
              This action cannot be undone. Products
              associated with existing orders cannot
              be deleted.
            </p>
          </div>

          {/* API error message */}
          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">

            <button
              type="button"
              onClick={closeDialog}
              disabled={loading}
              className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleDelete}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2
                    size={16}
                    className="animate-spin"
                  />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 size={16} />
                  Delete Product
                </>
              )}
            </button>

          </div>
        </div>
      </dialog>
    </>
  );
}
