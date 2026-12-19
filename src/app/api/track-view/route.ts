import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getFirestoreDb } from "@/lib/firebase-admin";

const BOT_USER_AGENT_REGEX =
  /bot|crawl|spider|slurp|lighthouse|headless|facebookexternalhit|facebot|whatsapp|bingpreview|googlebot|yandex|baiduspider|duckduckbot|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|chatgpt|applebot|twitterbot|linkedinbot|discordbot|telegrambot|slackbot|vercel-screenshot|uptime|pingdom|datadog|monitoring/i;

const KNOWN_REFERRERS: Array<[RegExp, string]> = [
  [/^(?:www\.)?artb2b\.art$/i, "direct"],
  [/^app\.artb2b\.art$/i, "artb2b_app"],
  [/(?:^|\.)google\.[a-z.]+$/i, "google"],
  [/(?:^|\.)instagram\.com$/i, "instagram"],
  [/(?:^|\.)facebook\.com$|(?:^|\.)fb\.com$/i, "facebook"],
  [/(?:^|\.)linkedin\.com$|(?:^|\.)lnkd\.in$/i, "linkedin"],
  [/(?:^|\.)twitter\.com$|(?:^|\.)x\.com$|^t\.co$/i, "x_twitter"],
  [/(?:^|\.)tiktok\.com$/i, "tiktok"],
  [/(?:^|\.)youtube\.com$|(?:^|\.)youtu\.be$/i, "youtube"],
  [/(?:^|\.)bing\.com$/i, "bing"],
  [/(?:^|\.)reddit\.com$/i, "reddit"],
  [/(?:^|\.)pinterest\.[a-z.]+$/i, "pinterest"],
  [/(?:^|\.)whatsapp\.com$/i, "whatsapp"],
];

const ALLOWED_LANGS = new Set(["en", "es"]);

function sanitizePageKey(rawPath: unknown): string {
  if (typeof rawPath !== "string") return "home";
  const withoutQuery = rawPath.split("?")[0].split("#")[0].trim();
  if (!withoutQuery || withoutQuery === "/") return "home";
  const cleaned = withoutQuery
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
  return cleaned || "home";
}

function classifyReferrer(rawReferrer: unknown): string {
  if (typeof rawReferrer !== "string" || !rawReferrer.trim()) {
    return "direct";
  }
  try {
    const host = new URL(rawReferrer).hostname.toLowerCase();
    for (const [pattern, label] of KNOWN_REFERRERS) {
      if (pattern.test(host)) return label;
    }
    return "other";
  } catch {
    return "direct";
  }
}

function classifyDevice(userAgent: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(userAgent)) {
    return "tablet";
  }
  if (/mobile|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(userAgent)) {
    return "mobile";
  }
  return "desktop";
}

function formatDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatMonthKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function POST(request: NextRequest) {
  try {
    const userAgent = request.headers.get("user-agent") ?? "";
    if (!userAgent || BOT_USER_AGENT_REGEX.test(userAgent)) {
      return new NextResponse(null, { status: 204 });
    }

    const db = getFirestoreDb();
    if (!db) {
      return new NextResponse(null, { status: 204 });
    }

    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    const pageKey = sanitizePageKey(body.path);
    const referrerKey = classifyReferrer(body.referrer);
    const deviceKey = classifyDevice(userAgent);
    const rawLang = typeof body.lang === "string" ? body.lang.toLowerCase().slice(0, 2) : "en";
    const langKey = ALLOWED_LANGS.has(rawLang) ? rawLang : "other";

    const isNewDayVisitor = body.isNewDayVisitor === true;
    const isNewMonthVisitor = body.isNewMonthVisitor === true;
    const isNewAllTimeVisitor = body.isNewAllTimeVisitor === true;

    const now = new Date();
    const dayKey = formatDateKey(now);
    const monthKey = formatMonthKey(now);
    const inc = FieldValue.increment;

    const buildWebsitePayload = (isUnique: boolean) => ({
      views: inc(1),
      ...(isUnique ? { uniqueVisitors: inc(1) } : {}),
      pages: { [pageKey]: inc(1) },
      referrers: { [referrerKey]: inc(1) },
      devices: { [deviceKey]: inc(1) },
      languages: { [langKey]: inc(1) },
    });

    await Promise.all([
      db.collection("analytics_daily").doc(dayKey).set(
        {
          dateKey: dayKey,
          updatedAt: FieldValue.serverTimestamp(),
          website: buildWebsitePayload(isNewDayVisitor),
        },
        { merge: true }
      ),
      db.collection("analytics_monthly").doc(monthKey).set(
        {
          monthKey,
          updatedAt: FieldValue.serverTimestamp(),
          website: buildWebsitePayload(isNewMonthVisitor),
        },
        { merge: true }
      ),
      db.collection("analytics_rollups").doc("global").set(
        {
          updatedAt: FieldValue.serverTimestamp(),
          website: buildWebsitePayload(isNewAllTimeVisitor),
        },
        { merge: true }
      ),
    ]);

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("Track view API error:", error);
    return new NextResponse(null, { status: 204 });
  }
}
