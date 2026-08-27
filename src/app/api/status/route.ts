import { NextResponse } from "next/server";

/**
 * Tells the client which reader is behind /api/parse. The UI uses this to
 * label the offline fallback plainly, so a narrow regex reader is never
 * mistaken for the model.
 */
export async function GET() {
  const offline =
    !process.env.ANTHROPIC_API_KEY ||
    process.env.RECUR_OFFLINE_PARSER === "1";

  return NextResponse.json({ reader: offline ? "offline" : "model" });
}
