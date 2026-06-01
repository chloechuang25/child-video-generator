import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export async function POST(req) {
  try {
    const data = await req.formData();
    const prompt = data.get("prompt") || "";
    const imageFile = data.get("image");

    if (!prompt) {
      return NextResponse.json({ error: "請輸入你想描述的畫面內容！" }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "伺服器未設定 GEMINI_API_KEY，請在環境變數中設定。" },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    
    // Default instruction to guide Gemini to rewrite prompts for Wan 2.1/2.7
    const systemInstruction = 
      "You are an expert prompt engineer for Wan 2.1 and other state-of-the-art AI video generation models.\n" +
      "The user will provide a simple idea in Chinese or English. If an image is provided, it is a children's drawing. " +
      "Your task is to rewrite the prompt into a detailed, cinematic video generation prompt in English.\n\n" +
      "CRITICAL RULES:\n" +
      "1. Identify the style of the drawing (e.g. crayon drawing, watercolor, flat paper cut, colored pencil sketch) and describe it.\n" +
      "2. Describe the subject and action details clearly and dynamically, suitable for video generation.\n" +
      "3. Specify background movement (e.g. trees swaying, clouds moving, stars twinkling) to automatically animate the background.\n" +
      "4. Ensure style preservation: explicitly state in the prompt to 'maintain absolute pixel-perfect style and visual features of the starting frame'.\n" +
      "5. Avoid dangerous, scary, or inappropriate content. Keep it positive and child-friendly.\n" +
      "Output ONLY the final optimized English prompt, no introduction, no conversational filler.";

    let contents = [];
    
    if (imageFile && imageFile.size > 0) {
      const buffer = Buffer.from(await imageFile.arrayBuffer());
      const base64Data = buffer.toString("base64");
      const mimeType = imageFile.type;
      
      contents.push({
        inlineData: {
          data: base64Data,
          mimeType: mimeType
        }
      });
    }

    contents.push(`${systemInstruction}\n\nSimple prompt: ${prompt}`);

    console.log("Enhancing prompt with Gemini...");
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: contents,
    });

    const enhancedPrompt = response.text ? response.text.trim() : prompt;
    console.log("Enhanced prompt: ", enhancedPrompt);

    return NextResponse.json({ enhancedPrompt });
  } catch (error) {
    console.error("Gemini enhance prompt error:", error);
    return NextResponse.json({ error: error.message || "處理提示詞時發生錯誤" }, { status: 500 });
  }
}
