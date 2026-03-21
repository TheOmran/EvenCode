import { Router, type Request, type Response } from "express";
import QRCode from "qrcode";
import type { HealthResponse, AuthVerifyResponse, QRCodeResponse } from "@evencode/shared";

const startTime = Date.now();

export function systemRouter(authToken: string, tunnelUrlFn: () => string | null): Router {
  const router = Router();

  // GET /health
  router.get("/health", (_req: Request, res: Response) => {
    const response: HealthResponse = {
      status: "ok",
      uptime: Math.floor((Date.now() - startTime) / 1000),
      version: "0.1.0",
    };
    res.json(response);
  });

  // GET /auth/verify
  router.get("/auth/verify", (_req: Request, res: Response) => {
    // If we got here, auth middleware already validated the token
    const response: AuthVerifyResponse = { valid: true };
    res.json(response);
  });

  // GET /system/qr
  router.get("/system/qr", async (_req: Request, res: Response) => {
    try {
      const tunnelUrl = tunnelUrlFn();
      if (!tunnelUrl) {
        res.status(503).json({ error: "Tunnel not ready" });
        return;
      }

      const connectUrl = `${tunnelUrl}?token=${authToken}`;
      const qrDataUrl = await QRCode.toDataURL(connectUrl);

      const response: QRCodeResponse = {
        url: connectUrl,
        qr_data_url: qrDataUrl,
      };
      res.json(response);
    } catch (err) {
      const error = err as Error;
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
