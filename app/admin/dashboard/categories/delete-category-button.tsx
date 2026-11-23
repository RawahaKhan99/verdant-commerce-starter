"use client";

import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

export default function DeleteCategoryButton({
  categoryId,
  categoryName,
  hasProducts,
  onRemoved,
}: {
  categoryId: string;
  categoryName: string;
  hasProducts: boolean;
  onRemoved: (notice: string) => void;
}) {
  const router = useRouter();
  const dialogId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [loading, setLoading] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    if (submitting.current || removed || hasProducts) return;

    submitting.current = true;
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/admin/categories/${encodeURIComponent(categoryId)}`, {
        method: "DELETE",
      });

      if (!response.ok && response.status !== 404) {
        const result: { error?: unknown } | null = await response.json().catch(() => null);
        setError(typeof result?.error === "string" ? result.error : "Unable to delete the category. Please try again.");
        return;
      }

      setRemoved(true);
      dialogRef.current?.close();
      onRemoved(response.ok ? `“${categoryName}” was deleted.` : `“${categoryName}” no longer exists.`);
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          dialogRef.current?.showModal();
        }}
        disabled={hasProducts || loading || removed}
        aria-label={`Delete ${categoryName}`}
        title={hasProducts ? "Only empty categories can be deleted." : undefined}
        className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Trash2 size={14} aria-hidden="true" />
        Delete
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={`${dialogId}-title`}
        aria-describedby={`${dialogId}-description`}
        onCancel={(event) => {
          if (submitting.current) event.preventDefault();
        }}
        className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-left text-gray-800 shadow-2xl backdrop:bg-slate-950/60 sm:p-7"
      >
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50">
          <AlertTriangle size={27} className="text-red-600" aria-hidden="true" />
        </div>
        <h2 id={`${dialogId}-title`} className="text-xl font-bold text-gray-900">Delete category?</h2>
        <p id={`${dialogId}-description`} className="mt-3 break-words text-sm leading-6 text-gray-600">
          Permanently delete <strong>{categoryName}</strong>? This action cannot be undone.
        </p>

        {error && (
          <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => {
              if (!submitting.current) dialogRef.current?.close();
            }}
            disabled={loading}
            className="rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={loading || removed || hasProducts}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {loading ? "Deleting…" : "Delete Category"}
          </button>
        </div>
      </dialog>
    </>
  );
}
