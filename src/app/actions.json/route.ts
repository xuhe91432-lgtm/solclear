import { NextResponse } from "next/server";

const ACTION_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
  "Content-Type": "application/json",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_HEADERS });
}

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: "/check/*",
          apiPath: "/api/actions/check?mint=*",
        },
        {
          pathPattern: "/api/actions/check",
          apiPath: "/api/actions/check",
        },
      ],
    },
    { headers: ACTION_HEADERS }
  );
}
