import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const WAN_API_URL = "https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis";
const WAN_TASK_URL = "https://dashscope-intl.aliyuncs.com/api/v1/tasks/";

// POST: Submit task to DashScope
export async function POST(req) {
  try {
    const data = await req.formData();
    const prompt = data.get("prompt") || "";
    const imageFile = data.get("image");
    const duration = parseInt(data.get("duration") || "5"); // default 5 seconds

    if (!prompt) {
      return NextResponse.json({ error: "請提供影片提示詞！" }, { status: 400 });
    }
    if (!imageFile || imageFile.size === 0) {
      return NextResponse.json({ error: "請上傳一張圖片作為影片的起始畫面！" }, { status: 400 });
    }

    const dashscopeKey = process.env.DASHSCOPE_API_KEY;
    if (!dashscopeKey) {
      return NextResponse.json(
        { error: "伺服器未設定 DASHSCOPE_API_KEY，請在環境變數中設定。" },
        { status: 500 }
      );
    }

    // Convert image to base64 Data URL
    console.log("Converting image to base64 Data URL...");
    const imageBuffer = Buffer.from(await imageFile.arrayBuffer());
    const base64Data = imageBuffer.toString("base64");
    const base64DataUrl = `data:${imageFile.type};base64,${base64Data}`;

    // Ensure uploads directory exists and save the uploaded image to the server
    const uploadsDir = path.join(process.cwd(), "public", "uploads", "images");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const timestamp = Date.now();
    const imageExt = path.extname(imageFile.name || ".png") || ".png";
    const imageName = `image_${timestamp}${imageExt}`;
    const imagePath = path.join(uploadsDir, imageName);
    const imageUrl = `/uploads/images/${imageName}`;
    await fs.promises.writeFile(imagePath, imageBuffer);

    // Submit task to Alibaba DashScope
    console.log("Submitting video synthesis task to DashScope (Wan 2.7)...");
    const modelName = process.env.WAN_MODEL || "wan2.7-i2v-2026-04-25";

    const submitResponse = await fetch(WAN_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${dashscopeKey}`,
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable"
      },
      body: JSON.stringify({
        model: modelName,
        input: {
          prompt: prompt,
          media: [
            { type: "first_frame", url: base64DataUrl }
          ]
        },
        parameters: {
          resolution: "720P",
          duration: duration,
          prompt_extend: false
        }
      })
    });

    const submitResult = await submitResponse.json();
    if (!submitResponse.ok) {
      console.error("DashScope submit failed:", submitResult);
      return NextResponse.json(
        { error: `提交失敗: ${submitResult.message || JSON.stringify(submitResult)}` },
        { status: submitResponse.status }
      );
    }

    const taskId = submitResult.output?.task_id;
    if (!taskId) {
      return NextResponse.json({ error: "API 回傳異常，無法取得 Task ID。" }, { status: 500 });
    }

    console.log(`Task submitted successfully. Task ID: ${taskId}`);
    return NextResponse.json({ taskId, duration, imageUrl });

  } catch (error) {
    console.error("Video generation submit error:", error);
    return NextResponse.json({ error: error.message || "提交影片生成任務時發生錯誤" }, { status: 500 });
  }
}

// GET: Check status of submitted task
export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const taskId = searchParams.get("taskId");

    if (!taskId) {
      return NextResponse.json({ error: "缺少任務 ID (taskId)" }, { status: 400 });
    }

    const dashscopeKey = process.env.DASHSCOPE_API_KEY;
    if (!dashscopeKey) {
      return NextResponse.json({ error: "伺服器未設定 DASHSCOPE_API_KEY" }, { status: 500 });
    }

    console.log(`Checking DashScope task status for ID: ${taskId}`);
    const pollResponse = await fetch(`${WAN_TASK_URL}${taskId}`, {
      headers: {
        "Authorization": `Bearer ${dashscopeKey}`
      }
    });

    const pollResult = await pollResponse.json();
    if (!pollResponse.ok) {
      console.error("DashScope status check failed:", pollResult);
      return NextResponse.json({
        status: "FAILED",
        error: pollResult.message || "查詢狀態失敗"
      });
    }

    const status = pollResult.output?.task_status || "UNKNOWN";
    const videoUrl = pollResult.output?.video_url || "";
    
    return NextResponse.json({
      status,
      videoUrl,
      error: status === "FAILED" ? JSON.stringify(pollResult.output) : null
    });

  } catch (error) {
    console.error("Video generation status check error:", error);
    return NextResponse.json({ status: "FAILED", error: error.message }, { status: 500 });
  }
}
