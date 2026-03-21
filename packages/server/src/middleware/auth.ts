import type { Request, Response, NextFunction } from "express";

export function authMiddleware(authToken: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    // Skip auth for health check
    if (req.path === "/health") {
      next();
      return;
    }

    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      res.status(401).json({ error: "Missing or invalid Authorization header" });
      return;
    }

    const token = header.slice(7);
    if (token !== authToken) {
      res.status(403).json({ error: "Invalid token" });
      return;
    }

    next();
  };
}
