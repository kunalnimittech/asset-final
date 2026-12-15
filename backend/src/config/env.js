import "dotenv/config";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}


export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || "development",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
  
  corsOrigins: (process.env.CORS_ORIGIN || "http://localhost:5173")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  databaseUrl: required("DATABASE_URL"),
  betterAuthSecret: required("BETTER_AUTH_SECRET"),
  
  betterAuthApiKey: process.env.BETTER_AUTH_API_KEY || "",
  
  
  redis: {
    
    tcpUrl: process.env.REDIS_URL || "",
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "",
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "",
  },
  
  sso: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    },
    microsoft: {
      clientId: process.env.MICROSOFT_CLIENT_ID,
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
      
      tenantId: process.env.MICROSOFT_TENANT_ID || "common",
    },
    zoho: {
      clientId: process.env.ZOHO_CLIENT_ID,
      clientSecret: process.env.ZOHO_CLIENT_SECRET,
      
      accountsUrl: (process.env.ZOHO_ACCOUNTS_URL || "https://accounts.zoho.com").replace(/\/$/, ""),
    },
  },
  
  
  imagekit: {
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY || "",
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY || "",
    urlEndpoint: (process.env.IMAGEKIT_URL_ENDPOINT || "").replace(/\/$/, ""),
    
    folder: (process.env.IMAGEKIT_FOLDER || "nimittech-assets").replace(/^\/+|\/+$/g, ""),
  },
  
  
  company: {
    name: process.env.COMPANY_NAME || "Nimit Technologies Pvt Ltd",
    gstin: (process.env.COMPANY_GSTIN || "").trim().toUpperCase(),
    state: process.env.COMPANY_STATE || "",
    address: process.env.COMPANY_ADDRESS || "",
  },
  
  
  uploadMaxMb: Number(process.env.UPLOAD_MAX_MB) || 4,
  betterAuthUrl: process.env.BETTER_AUTH_URL || `http://localhost:${Number(process.env.PORT) || 3000}`,
};

export const isDev = env.nodeEnv === "development";
