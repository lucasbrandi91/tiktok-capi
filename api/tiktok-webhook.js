// api/tiktok-webhook.js
import crypto from "crypto";

export const config = { api: { bodyParser: true } };

function sha256LowerTrim(value) {
  if (!value) return undefined;
  const str = String(value).trim().toLowerCase();
  return crypto.createHash("sha256").update(str).digest("hex");
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }
  try {
    const body = req.body || {};

    // Evento
    const eventName = "CompletePayment"; // pode usar "Purchase" se preferir
    const eventId = body.sale_id || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const timestamp = Math.floor(Date.now() / 1000);

    // Dados do usuário (hash conforme exigência da TikTok)
    const userEmailHashed = sha256LowerTrim(body.email);
    const phoneHashed = body.phone ? sha256LowerTrim(body.phone) : undefined;

    // Valor (se vier em centavos, troque para: const value = (Number(body.price)||0)/100 )
    const rawPrice = typeof body.price === "number" ? body.price : Number(body.price);
    const value = Number.isFinite(rawPrice) ? rawPrice : 0;
    const currency = body.currency || "USD";

    const pixelCode = process.env.TIKTOK_PIXEL_ID;
    const accessToken = process.env.TIKTOK_ACCESS_TOKEN;
    if (!pixelCode || !accessToken) {
      return res.status(500).json({ ok: false, message: "Faltam TIKTOK_PIXEL_ID/TIKTOK_ACCESS_TOKEN" });
    }

    const tiktokPayload = {
      pixel_code: pixelCode,
      event: eventName,
      event_id: eventId,
      timestamp,
      context: {
        page: {
          url: body.event_source_url || "https://www.excelflowpro.com/",
          referrer: body.referrer || ""
        },
        user: {
          email: userEmailHashed,
          phone: phoneHashed,
          external_id: userEmailHashed,
          ip: body.ip_address,
          user_agent: body.user_agent
        }
        // Se capturar ttclid, envie em: ad: { callback: body.ttclid }
      },
      properties: {
        currency,
        value,
        contents: [{
          content_id: body.product_id || "finance-tracker",
          content_name: body.product_name || "Finance Tracker Spreadsheet + Bonuses",
          quantity: body.quantity || 1,
          price: value
        }]
      }
    };

    const resp = await fetch("https://business-api.tiktok.com/open_api/v1.3/pixel/track/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Access-Token": accessToken
      },
      body: JSON.stringify(tiktokPayload)
    });

    const data = await resp.json();
    return res.status(200).json({ ok: true, sent_to_tiktok: true, tiktok_status: resp.status, tiktok_response: data });
  } catch (err) {
    console.error("Erro no webhook TikTok:", err);
    return res.status(500).json({ ok: false, message: "Erro interno", error: String(err) });
  }
}
