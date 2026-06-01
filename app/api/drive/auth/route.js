import { NextResponse } from "next/server";
import { google } from "googleapis";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const videoUrl = searchParams.get("videoUrl");
    const title = searchParams.get("title") || "";

    if (!videoUrl) {
      return NextResponse.json({ error: "No video URL specified!" }, { status: 400 });
    }

    const clientID = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectURI = process.env.GOOGLE_DRIVE_REDIRECT_URI || "http://localhost:3000/api/drive/callback";

    if (!clientID || !clientSecret) {
      return NextResponse.json(
        { error: "Server GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is not configured." },
        { status: 500 }
      );
    }

    const oauth2Client = new google.auth.OAuth2(clientID, clientSecret, redirectURI);

    // Drive-only scope
    const scopes = ["https://www.googleapis.com/auth/drive.file"];

    const stateObj = { videoUrl, title };
    const stateStr = Buffer.from(JSON.stringify(stateObj)).toString("base64");

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      scope: scopes,
      prompt: "consent",
      state: stateStr
    });

    return NextResponse.redirect(authUrl);
  } catch (error) {
    console.error("Drive auth error:", error);
    return NextResponse.json({ error: error.message || "Failed to initialize Drive authorization" }, { status: 500 });
  }
}
