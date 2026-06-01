import { NextResponse } from "next/server";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

export async function POST(req) {
  const tempFiles = [];
  try {
    const data = await req.json();
    const { scenes, transition, bgmKey } = data; // scenes is array of relative video paths, e.g. ['/uploads/scenes/...']

    if (!scenes || !Array.isArray(scenes) || scenes.length === 0) {
      return NextResponse.json({ error: "請提供要合併的影片清單！" }, { status: 400 });
    }

    // 1. Map paths and verify files
    const absolutePaths = scenes.map(sceneUrl => {
      // Remove leading slash if present
      const cleanPath = sceneUrl.startsWith("/") ? sceneUrl.slice(1) : sceneUrl;
      return path.join(process.cwd(), "public", cleanPath);
    });

    // Check if files exist
    for (const p of absolutePaths) {
      if (!fs.existsSync(p)) {
        return NextResponse.json({ error: `找不到影片檔案: ${path.basename(p)}` }, { status: 400 });
      }
    }

    // Create outputs folder
    const collectionsDir = path.join(process.cwd(), "public", "uploads", "collections");
    if (!fs.existsSync(collectionsDir)) {
      fs.mkdirSync(collectionsDir, { recursive: true });
    }

    const tempDir = os.tmpdir();
    const timestamp = Date.now();
    
    // Create text file for concat demuxer
    const concatListPath = path.join(tempDir, `concat_list_${timestamp}.txt`);
    tempFiles.push(concatListPath);

    const listContent = absolutePaths.map(p => `file '${p.replace(/'/g, "'\\''")}'`).join("\n");
    fs.writeFileSync(concatListPath, listContent);

    // Outputs
    const tempCombinedVideo = path.join(tempDir, `temp_combined_${timestamp}.mp4`);
    tempFiles.push(tempCombinedVideo);

    const finalVideoName = `story_${timestamp}.mp4`;
    const finalVideoPath = path.join(collectionsDir, finalVideoName);
    const relativeOutputUrl = `/uploads/collections/${finalVideoName}`;

    // 2. Concatenate all scene videos (fast copy)
    console.log("Stitching scenes using concat demuxer...");
    const concatCmd = `ffmpeg -y -f concat -safe 0 -i "${concatListPath}" -c copy "${tempCombinedVideo}"`;
    execSync(concatCmd);

    // 3. Handle optional BGM mixing
    let hasBgm = false;
    let bgmPath = "";

    // We can support standard preset background musics
    const bgmPresets = {
      happy: path.join(process.cwd(), "public", "assets", "bgm", "happy.mp3"),
      adventure: path.join(process.cwd(), "public", "assets", "bgm", "adventure.mp3"),
      calm: path.join(process.cwd(), "public", "assets", "bgm", "calm.mp3"),
      magic: path.join(process.cwd(), "public", "assets", "bgm", "magic.mp3"),
    };

    if (bgmKey && bgmPresets[bgmKey] && fs.existsSync(bgmPresets[bgmKey])) {
      hasBgm = true;
      bgmPath = bgmPresets[bgmKey];
    }

    if (hasBgm) {
      console.log(`Mixing background music (${bgmKey}) into the story...`);
      // Mix the voiceover audio track from the video (at 100% volume) with BGM (at 15% volume)
      const mixCmd = `ffmpeg -y -i "${tempCombinedVideo}" -stream_loop -1 -i "${bgmPath}" -filter_complex "[0:a]volume=1.0[voice];[1:a]volume=0.15[bgm];[voice][bgm]amix=inputs=2:duration=first[a]" -map 0:v -map "[a]" -c:v copy -c:a aac "${finalVideoPath}"`;
      execSync(mixCmd);
    } else {
      // Just copy the concatenated output to final destination
      fs.copyFileSync(tempCombinedVideo, finalVideoPath);
    }

    console.log("Collection merged successfully:", finalVideoPath);
    return NextResponse.json({ videoUrl: relativeOutputUrl });

  } catch (error) {
    console.error("Merge collection error:", error);
    return NextResponse.json({ error: error.message || "合併故事時發生錯誤" }, { status: 500 });
  } finally {
    // Clean up temp files
    for (const f of tempFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch (err) {
        console.error("Failed to delete temp file:", f, err);
      }
    }
  }
}
