import { NextResponse } from "next/server";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

// Helper to get duration using ffprobe
function getDuration(filePath) {
  try {
    const cmd = `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`;
    const output = execSync(cmd).toString().trim();
    return parseFloat(output);
  } catch (err) {
    console.error(`Error getting duration for ${filePath}:`, err);
    return 0;
  }
}

// Helper to download a file
async function downloadFile(url, destPath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download from ${url}`);
  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  await fs.promises.writeFile(destPath, buffer);
}

export async function POST(req) {
  const tempFiles = [];
  try {
    const data = await req.formData();
    const videoUrl = data.get("videoUrl");
    const audioFile = data.get("audio");
    const audioUrl = data.get("audioUrl");

    if (!videoUrl) {
      return NextResponse.json({ error: "缺少影片連結！" }, { status: 400 });
    }

    // Ensure uploads directory exists
    const uploadsDir = path.join(process.cwd(), "public", "uploads", "scenes");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const tempDir = os.tmpdir();
    const timestamp = Date.now();
    const tempVideoPath = path.join(tempDir, `temp_video_${timestamp}.mp4`);
    const tempAudioPath = path.join(tempDir, `temp_audio_${timestamp}`);
    tempFiles.push(tempVideoPath);

    // 1. Download video
    console.log("Downloading silent video from:", videoUrl);
    await downloadFile(videoUrl, tempVideoPath);

    // 2. Resolve and download/write audio
    let hasAudio = false;
    let audioExt = ".mp3";

    if (audioFile && audioFile.size > 0) {
      const buffer = Buffer.from(await audioFile.arrayBuffer());
      const origExt = path.extname(audioFile.name || ".wav") || ".wav";
      const audioPathWithExt = tempAudioPath + origExt;
      await fs.promises.writeFile(audioPathWithExt, buffer);
      tempFiles.push(audioPathWithExt);
      hasAudio = true;
      audioExt = origExt;
    } else if (audioUrl) {
      console.log("Downloading audio from link:", audioUrl);
      const urlExt = path.extname(new URL(audioUrl).pathname) || ".mp3";
      const audioPathWithExt = tempAudioPath + urlExt;
      await downloadFile(audioUrl, audioPathWithExt);
      tempFiles.push(audioPathWithExt);
      hasAudio = true;
      audioExt = urlExt;
    }

    const finalVideoName = `scene_${timestamp}.mp4`;
    const finalVideoPath = path.join(uploadsDir, finalVideoName);
    const relativeOutputUrl = `/uploads/scenes/${finalVideoName}`;

    // If no audio is provided, generate a silent audio track for consistency
    if (!hasAudio) {
      console.log("Generating silent audio track...");
      const silentCmd = `ffmpeg -y -i "${tempVideoPath}" -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 -c:v copy -c:a aac -shortest "${finalVideoPath}"`;
      try {
        execSync(silentCmd);
        return NextResponse.json({
          videoUrl: relativeOutputUrl,
          warning: null
        });
      } catch (err) {
        console.error("Failed to inject silent audio, falling back to copy", err);
        fs.copyFileSync(tempVideoPath, finalVideoPath);
        return NextResponse.json({
          videoUrl: relativeOutputUrl,
          warning: null
        });
      }
    }

    // 3. Audio & Video Merging / Trimming Logic
    const resolvedAudioPath = tempAudioPath + audioExt;
    const videoDuration = getDuration(tempVideoPath);
    const audioDuration = getDuration(resolvedAudioPath);

    console.log(`Video duration: ${videoDuration}s, Audio duration: ${audioDuration}s`);

    let warning = null;
    let cmd = "";

    if (audioDuration > videoDuration) {
      // Cut audio to match video duration and apply a fade-out to prevent popping
      const fadeDuration = 0.5; // seconds
      const fadeStart = Math.max(0, videoDuration - fadeDuration);
      console.log(`Audio is longer. Trimming and adding fadeout at ${fadeStart}s`);
      
      // FFmpeg command to trim audio, add fade out, and merge
      cmd = `ffmpeg -y -i "${tempVideoPath}" -i "${resolvedAudioPath}" -filter_complex "[1:a]atrim=0:${videoDuration},asetpts=PTS,afade=t=out:st=${fadeStart}:d=${fadeDuration}[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -shortest "${finalVideoPath}"`;
      warning = "⚠️ 你的聲音有點太長囉！我們已自動剪裁，並在結尾加上淡出效果喔！";
    } else {
      // If audio is shorter or equal, merge it. 
      // If audio is shorter, the video continues until its end.
      console.log("Merging audio and video...");
      cmd = `ffmpeg -y -i "${tempVideoPath}" -i "${resolvedAudioPath}" -map 0:v -map 1:a -c:v copy -c:a aac "${finalVideoPath}"`;
    }

    // Execute merging
    console.log("Executing FFmpeg command:", cmd);
    execSync(cmd);
    console.log("Merged video saved to:", finalVideoPath);

    return NextResponse.json({
      videoUrl: relativeOutputUrl,
      videoDuration,
      audioDuration,
      warning
    });

  } catch (error) {
    console.error("Merge scene audio error:", error);
    return NextResponse.json({ error: error.message || "合併影片與音訊時發生錯誤" }, { status: 500 });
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
