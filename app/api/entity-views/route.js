import { NextResponse } from "next/server";

const REVIEW_APP_ID = "6";

function resolveReviewApiBaseUrl(request) {
  const hostHeaders = [
    request.headers.get("x-forwarded-host"),
    request.headers.get("host"),
    request.headers.get("origin"),
    request.headers.get("referer"),
  ].filter(Boolean);
  const hostnames = hostHeaders.map((value) => {
    const first = String(value).split(",")[0].trim();
    try {
      return new URL(first.includes("://") ? first : `https://${first}`).hostname.toLowerCase();
    } catch {
      return first.toLowerCase().replace(/:\d+$/, "");
    }
  });
  const hostnameEnv = hostnames.map((hostname) => {
    if (/(^|\.)(dev|development)(\.|-)/.test(hostname)) return "development";
    if (/(^|\.)(tst|test|qa|staging)(\.|-)/.test(hostname)) return "test";
    if (hostname.endsWith(".reseaprojournals.com") || hostname.endsWith(".pubmanu.com")) return "production";
    return "";
  }).find(Boolean);
  const configuredEnv = String(process.env.NEXT_PUBLIC_ENV || process.env.NODE_ENV || "development")
    .trim()
    .toLowerCase();
  const normalizedConfiguredEnv = ["prod", "production"].includes(configuredEnv)
    ? "production"
    : ["test", "tst", "qa", "staging"].includes(configuredEnv)
      ? "test"
      : "development";
  const environment = hostnameEnv || normalizedConfiguredEnv;

  const baseUrl = environment === "production"
    ? process.env.NEXT_PUBLIC_PROD_REVIEW_API_BASE_URL || "https://services.review.reseapro.com/api"
    : environment === "test"
      ? process.env.NEXT_PUBLIC_TEST_REVIEW_API_BASE_URL || "https://tst.services.review.reseapro.com/api"
      : process.env.NEXT_PUBLIC_DEV_REVIEW_API_BASE_URL || "https://dev.services.review.reseapro.com/api";

  return baseUrl.replace(/\/$/, "");
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const appId = searchParams.get("app_id");
  const entityType = searchParams.get("entity_type");
  const entityId = searchParams.get("entity_id");

  if (appId !== REVIEW_APP_ID || entityType !== "blog" || !entityId) {
    return NextResponse.json({ success: false, message: "Invalid blog view query" }, { status: 400 });
  }

  const upstreamUrl = new URL(`${resolveReviewApiBaseUrl(request)}/entity-views`);
  upstreamUrl.searchParams.set("app_id", appId);
  upstreamUrl.searchParams.set("entity_type", entityType);
  upstreamUrl.searchParams.set("entity_id", entityId);

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...(request.headers.get("cookie") ? { Cookie: request.headers.get("cookie") } : {}),
      },
      cache: "no-store",
    });
    const body = await upstreamResponse.text();
    if (!upstreamResponse.ok) {
      console.error("Review Microservice rejected the entity view query:", {
        status: upstreamResponse.status,
        body: body.slice(0, 500),
      });
    }
    return new Response(body, {
      status: upstreamResponse.status,
      headers: {
        "Content-Type": upstreamResponse.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Review Microservice view-count proxy failed:", error);
    return NextResponse.json(
      { success: false, message: "Unable to retrieve blog views" },
      { status: 502 }
    );
  }
}
