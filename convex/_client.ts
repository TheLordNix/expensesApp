// convex/_client.ts
import { ConvexReactClient } from "convex/react";

// ✅ Put your Convex deployment URL here
// Or use EXPO_PUBLIC_CONVEX_URL from .env if you prefer
export const convex = new ConvexReactClient(
  process.env.EXPO_PUBLIC_CONVEX_URL ??
  "https://your-deployment.convex.cloud"
);
