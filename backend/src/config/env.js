import "dotenv/config";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

// One place to read environment variables, with defaults.
export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  // Comma-separated list, e.g. "http://localhost:5173,https://assets.example.com"
  corsOrigins: (process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  databaseUrl: required("DATABASE_URL"),
  betterAuthSecret: required("BETTER_AUTH_SECRET"),
  // Better Auth Dash (dashboard / infra). Optional: without it the plugin stays off.
  betterAuthApiKey: process.env.BETTER_AUTH_API_KEY || "",
  // Upstash Redis read cache (optional). The Vercel Marketplace integration
  // names them KV_REST_API_URL / KV_REST_API_TOKEN, so those work too.
  redis: {
    // redis:// or rediss:// — local Redis, or Upstash / Redis Cloud over TCP. Wins if set.
    tcpUrl: process.env.REDIS_URL || "",
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "",
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "",
  },
  // Single sign-on. A provider is switched on only when both its ID and secret are set.
  sso: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
    microsoft: {
      clientId: process.env.MICROSOFT_CLIENT_ID,
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
      // "common" = any work/school or personal account; use your tenant ID to restrict to NimitTech.
      tenantId: process.env.MICROSOFT_TENANT_ID || "common",
    },
    zoho: {
      clientId: process.env.ZOHO_CLIENT_ID,
      clientSecret: process.env.ZOHO_CLIENT_SECRET,
      // Zoho data centre: accounts.zoho.com (US), .in (India), .eu, .com.au, .jp ...
      accountsUrl: (process.env.ZOHO_ACCOUNTS_URL || "https://accounts.zoho.com").replace(/\/$/, ""),
    },
  },
  // ImageKit: photos and videos on complaints. All three are needed to upload;
  // without them the complaint form still works, just without attachments.
  imagekit: {
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY || "",
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY || "",
    urlEndpoint: (process.env.IMAGEKIT_URL_ENDPOINT || "").replace(/\/$/, ""),
    // Top folder in the ImageKit media library, so this app's files sit together.
    folder: (process.env.IMAGEKIT_FOLDER || "nimittech-assets").replace(/^\/+|\/+$/g, ""),
  },
  // Us, as the bills name us. The state decides whether a repair bill is taxed
  // CGST+SGST (same state) or IGST (another state), so it has to be right.
  company: {
    name: process.env.COMPANY_NAME || "NimitTech Technologies Pvt Ltd",
    gstin: (process.env.COMPANY_GSTIN || "").trim().toUpperCase(),
    state: process.env.COMPANY_STATE || "",
    address: process.env.COMPANY_ADDRESS || "",
  },
  // Largest photo or video one upload may carry, in MB. Vercel functions refuse
  // request bodies over 4.5 MB, so keep it at 4 there.
  uploadMaxMb: Number(process.env.UPLOAD_MAX_MB) || 4,
  betterAuthUrl: process.env.BETTER_AUTH_URL || `http://localhost:${Number(process.env.PORT) || 3000}`,
};

export const isDev = env.nodeEnv === "development";
