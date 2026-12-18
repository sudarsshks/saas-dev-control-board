import { ConvexReactClient } from 'convex/react';

const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;

export const isConvexConfigured = Boolean(
  convexUrl &&
    convexUrl.startsWith('https://') &&
    !convexUrl.includes('your-deployment')
);

export const convexClient: ConvexReactClient | null = isConvexConfigured
  ? new ConvexReactClient(convexUrl!)
  : null;
