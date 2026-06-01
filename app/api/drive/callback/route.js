import { NextResponse } from "next/server";
import { google } from "googleapis";
import fs from "fs";
import path from "path";

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    const stateParam = searchParams.get("state");

    if (!code) return NextResponse.redirect(new URL("/?driveError=MissingCode", req.url));
    if (!stateParam) return NextResponse.redirect(new URL("/?driveError=MissingVideoPath", req.url));

    let relativeVideoPath = "";
    let customTitle = "";
    try {
      const decoded = JSON.parse(Buffer.from(stateParam, "base64").toString("utf-8"));
      relativeVideoPath = decoded.videoUrl;
      customTitle = decoded.title;
    } catch (e) {
      relativeVideoPath = stateParam;
    }

    if (!relativeVideoPath) return NextResponse.redirect(new URL("/?driveError=MissingVideoPath", req.url));

    const clientID = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectURI = process.env.GOOGLE_DRIVE_REDIRECT_URI || "http://localhost:3000/api/drive/callback";

    const oauth2Client = new google.auth.OAuth2(clientID, clientSecret, redirectURI);
    const { tokens } = await oauth2Client.getToken(code);
    oauth2Client.setCredentials(tokens);

    const cleanPath = relativeVideoPath.startsWith("/") ? relativeVideoPath.slice(1) : relativeVideoPath;
    const absoluteVideoPath = path.join(process.cwd(), "public", cleanPath);

    if (!fs.existsSync(absoluteVideoPath)) {
      return NextResponse.redirect(new URL("/?driveError=FileNotFound", req.url));
    }

    const filename = path.basename(absoluteVideoPath);
    const isStoryboard = relativeVideoPath.includes("collections") || filename.startsWith("story_");

    const drive = google.drive({ version: "v3", auth: oauth2Client });

    let parentFolderIds = [];
    let driveLink = "";

    if (isStoryboard) {
      const folderSearch = await drive.files.list({
        q: "name = 'Magic Storybook' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
        fields: "files(id)",
        spaces: "drive"
      });

      let folderId = "";
      if (folderSearch.data.files && folderSearch.data.files.length > 0) {
        folderId = folderSearch.data.files[0].id;
      } else {
        const folder = await drive.files.create({
          requestBody: { name: "Magic Storybook", mimeType: "application/vnd.google-apps.folder" },
          fields: "id"
        });
        folderId = folder.data.id;
      }
      parentFolderIds = [folderId];
    }

    let displayName = filename;
    if (customTitle) {
      displayName = customTitle.toLowerCase().endsWith(".mp4") ? customTitle : `${customTitle}.mp4`;
    }

    const driveFile = await drive.files.create({
      requestBody: {
        name: displayName,
        parents: parentFolderIds.length > 0 ? parentFolderIds : undefined
      },
      media: {
        mimeType: "video/mp4",
        body: fs.createReadStream(absoluteVideoPath)
      },
      fields: "id,webViewLink"
    });

    driveLink = driveFile.data.webViewLink || "";
    console.log("Drive upload success:", driveLink);

    let redirectUrl = `/?driveSuccess=true`;
    if (driveLink) redirectUrl += `&driveLink=${encodeURIComponent(driveLink)}`;
    if (isStoryboard) redirectUrl += `&driveFolder=storyboard`;

    return NextResponse.redirect(new URL(redirectUrl, req.url));
  } catch (error) {
    console.error("Drive callback error:", error);
    return NextResponse.redirect(
      new URL(`/?driveError=${encodeURIComponent(error.message || "UploadFailed")}`, req.url)
    );
  }
}
