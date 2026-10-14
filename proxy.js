import { NextResponse } from "next/server";

export function proxy(request) {
  return NextResponse.next();
}

export const config = {
  matcher: ["/blog/:path*", "/login", "/forgot-password", "/signup", "/verify-otp", "/reset-password"],
};
