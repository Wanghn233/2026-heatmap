import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  buildObjectKey,
  createPresignedUploadUrl,
  getPublicAssetUrl,
  isR2Configured,
  validateUploadRequest,
} from "@/lib/r2";

const presignSchema = z.object({
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  category: z.enum([
    "site_photo",
    "hidden_work",
    "contract",
    "memo_image",
    "meal_photo",
    "model_3d",
  ]),
  isPublic: z.boolean().default(false),
});

export async function POST(request: Request) {
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 尚未配置环境变量" },
      { status: 503 },
    );
  }

  try {
    const body = await request.json();
    const parsed = presignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "上传参数不合法", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { filename, mimeType, sizeBytes, category, isPublic } = parsed.data;
    const validation = validateUploadRequest(mimeType, sizeBytes);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // 合同、水电留底与三餐照片强制走私有桶，防止误公开
    const bucketType =
      category === "contract" ||
      category === "hidden_work" ||
      category === "meal_photo" ||
      !isPublic
        ? "private"
        : "public";

    const objectKey = buildObjectKey(category, filename);
    const uploadUrl = await createPresignedUploadUrl({
      bucketType,
      objectKey,
      mimeType,
      sizeBytes,
    });

    return NextResponse.json({
      uploadUrl,
      objectKey,
      bucketType,
      publicUrl:
        bucketType === "public" ? getPublicAssetUrl(objectKey) : null,
    });
  } catch (error) {
    console.error("R2 presign error:", error);
    return NextResponse.json({ error: "生成上传链接失败" }, { status: 500 });
  }
}
