import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

const HISTORY_FILE_PATH = path.join(process.cwd(), "public", "uploads", "history.json");

export async function GET() {
  try {
    if (!fs.existsSync(HISTORY_FILE_PATH)) {
      return NextResponse.json({ scenes: [], history: [] });
    }
    const data = await fs.promises.readFile(HISTORY_FILE_PATH, "utf8");
    const parsed = JSON.parse(data);
    return NextResponse.json({
      scenes: parsed.scenes || [],
      history: parsed.history || []
    });
  } catch (error) {
    console.error("Failed to read history file:", error);
    return NextResponse.json({ scenes: [], history: [], error: error.message });
  }
}

export async function POST(req) {
  try {
    const { scenes, history } = await req.json();
    
    // Ensure uploads directory exists
    const uploadsDir = path.dirname(HISTORY_FILE_PATH);
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const dataToSave = {
      scenes: scenes || [],
      history: history || []
    };

    await fs.promises.writeFile(HISTORY_FILE_PATH, JSON.stringify(dataToSave, null, 2), "utf8");
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to write history file:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
