"use client";

/**
 * Shown when our own machinery broke — the network died, the key is wrong,
 * the reply was unreadable. The instruction was never evaluated.
 *
 * Deliberately not a document: no stub, no notch, no serial, no aphorism.
 * A refusal is something Recur decided. This is only an interruption, and
 * it should not borrow the authority of the refusal screen.
 */
export function ErrorScreen({
  message,
  onRetry,
  onBack,
}: {
  /** The technical detail. Kept out of the way, never the headline. */
  message: string;
  /** Re-submits the same instruction, unchanged. */
  onRetry: () => void;
  onBack?: () => void;
}) {
  return (
    <div className="frame">
      <div className="sheet flex items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">
          <h1 className="font-display text-[34px] leading-snug text-[var(--ink)]">
            Something broke on our end
          </h1>

          <p className="text-[13px] leading-relaxed text-[var(--ink-soft)] mt-4">
            Your instruction wasn’t read. Nothing was drafted and nothing was
            signed. Try again.
          </p>

          <div className="mt-8 space-y-3">
            <button onClick={onRetry} className="btn">
              Try again
            </button>
            {onBack && (
              <button onClick={onBack} className="btn btn-quiet">
                Back to the instruction
              </button>
            )}
          </div>

          <details className="mt-8 group">
            <summary className="caption cursor-pointer list-none select-none hover:text-[var(--ink)] transition-colors">
              Technical detail
              <span className="ml-2 opacity-60 group-open:hidden">+</span>
              <span className="ml-2 opacity-60 hidden group-open:inline">−</span>
            </summary>
            <p className="mt-3 text-[11px] leading-relaxed text-[var(--ink-soft)] break-words border-l border-[var(--rule)] pl-3">
              {message}
            </p>
          </details>
        </div>
      </div>
    </div>
  );
}
