import { handleUpload } from "@vercel/blob/client";
import { getUser, json } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Método não permitido." });
  const user = await getUser(req);
  if (!user) return json(res, 401, { error: "Entre novamente para enviar arquivos." });
  try {
    const result = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(user.id + "/") || pathname.includes("..")) {
          throw new Error("Caminho de arquivo inválido.");
        }
        return {
          access: "private",
          allowedContentTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm", "video/quicktime"],
          maximumSizeInBytes: 50 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: user.id })
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const payload = JSON.parse(tokenPayload || "{}");
        if (payload.userId !== user.id || !blob.pathname.startsWith(user.id + "/")) {
          throw new Error("Upload não autorizado.");
        }
      }
    });
    return res.status(200).json(result);
  } catch (error) {
    console.error("blob-upload:", error);
    return json(res, 400, { error: error.message || "Falha no envio do arquivo." });
  }
}
