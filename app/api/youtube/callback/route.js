import { NextResponse } from "next/server";
import { google } from "googleapis";
import fs from "fs";
import path from "path";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    const stateParam = searchParams.get("state");

    if (!code) return NextResponse.redirect(new URL("/?youtubeError=MissingCode", req.url));
    if (!stateParam) return NextResponse.redirect(new URL("/?youtubeError=MissingVideoPath", req.url));

    let relativeVideoPath = "";
    let customTitle = "";
    let customDescription = "";
    try {
      const decoded = JSON.parse(Buffer.from(stateParam, "base64").toString("utf-8"));
      relativeVideoPath = decoded.videoUrl;
      customTitle = decoded.title;
      customDescription = decoded.description;
    } catch (e) {
      relativeVideoPath = stateParam;
    }

    if (!relativeVideoPath) return NextResponse.redirect(new URL("/?youtubeError=MissingVideoPath", req.url));

    const clientID = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectURI = process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/api/youtube/callback";

    const oauth2Client = new google.auth.OAuth2(clientID, clientSecret, redirectURI);
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const cleanPath = relativeVideoPath.startsWith("/") ? relativeVideoPath.slice(1) : relativeVideoPath;
    const absoluteVideoPath = path.join(process.cwd(), "public", cleanPath);

    if (!fs.existsSync(absoluteVideoPath)) {
      return NextResponse.redirect(new URL("/?youtubeError=FileNotFound", req.url));
    }

    const filename = path.basename(absoluteVideoPath);
    const isStoryboard = relativeVideoPath.includes("collections") || filename.startsWith("story_");

    // YouTube upload only
    const youtube = google.youtube({ version: "v3", auth: oauth2Client });
    console.log("Uploading to YouTube:", absoluteVideoPath);

    const finalTitle = customTitle || (isStoryboard ? "My Magic Storybook" : "My Magic Story Scene");
    const finalDescription = isStoryboard 
      ? (customDescription || "This is our complete storybook created with Magic Storybook AI Creator Studio!") 
      : "A scene from my Magic Storybook!";

    const youtubeRes = await youtube.videos.insert({
      part: "status,snippet",
      requestBody: {
        snippet: {
          title: finalTitle,
          description: finalDescription,
          tags: ["AI Storybook", "Wan 2.7", "Children Drawing", "Magic Canvas"],
          categoryId: "1"
        },
        status: {
          privacyStatus: "unlisted",
          selfDeclaredMadeForKids: true
        }
      },
      media: {
        body: fs.createReadStream(absoluteVideoPath)
      }
    });

    const videoId = youtubeRes.data.id;
    console.log("YouTube upload success! Video ID:", videoId);

    return NextResponse.redirect(
      new URL(`/?youtubeSuccess=true&youtubeVideoId=${videoId}`, req.url)
    );
  } catch (error) {
    console.error("YouTube callback error:", error);
    return NextResponse.redirect(
      new URL(`/?youtubeError=${encodeURIComponent(error.message || "UploadFailed")}`, req.url)
    );
  }
}
