import { betterAuth } from "better-auth";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { multiSession } from "better-auth/plugins/multi-session";
import { dash } from "@better-auth/infra";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "./prisma-client.js";
import { TAG, bump, sessionStore } from "./cache.js";
import { env, isDev } from "../config/env.js";
import { APIError } from "better-auth/api";
import { DEFAULT_ROLE, USER_STATUS } from "../constants/roles.js";

const { google, microsoft, zoho } = env.sso;
const configured = (p) => Boolean(p.clientId && p.clientSecret);



export const enabledProviders = {
  google: configured(google),
  microsoft: configured(microsoft),
  zoho: configured(zoho),
};

const socialProviders = {};
if (enabledProviders.google) {
  socialProviders.google = {
    clientId: google.clientId,
    clientSecret: google.clientSecret,
    prompt: "select_account",
  };
}
if (enabledProviders.microsoft) {
  socialProviders.microsoft = {
    clientId: microsoft.clientId,
    clientSecret: microsoft.clientSecret,
    tenantId: microsoft.tenantId,
    prompt: "select_account",
  };
}





const plugins = [multiSession({ maximumSessions: 5 })];
if (enabledProviders.zoho) {
  plugins.push(
    genericOAuth({
      config: [
        {
          providerId: "zoho",
          name: "Zoho",
          clientId: zoho.clientId,
          clientSecret: zoho.clientSecret,
          discoveryUrl: `${zoho.accountsUrl}/.well-known/openid-configuration`,
          scopes: ["openid", "email", "profile"],
          prompt: "consent",
          accessType: "offline",
        },
      ],
    }),
  );
}



if (env.betterAuthApiKey) {
  plugins.push(dash({ apiKey: env.betterAuthApiKey }));
}

export const auth = betterAuth({
  baseURL: env.betterAuthUrl,
  secret: env.betterAuthSecret,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  
  
  
  secondaryStorage: sessionStore,
  session: { storeSessionInDatabase: true },
  
  
  trustedOrigins: [...env.corsOrigins, ...(isDev ? ["http://localhost:*", "http://127.0.0.1:*"] : [])],
  emailAndPassword: { enabled: true },
  socialProviders,
  plugins,
  account: {
    
    
    
    
    accountLinking: { enabled: true, trustedProviders: ["google", "microsoft", "zoho"], updateUserInfoOnLink: true },
  },
  user: {
    additionalFields: {
      
      role: { type: "string", required: false, defaultValue: DEFAULT_ROLE, input: false },
      status: { type: "string", required: false, defaultValue: USER_STATUS.ACTIVE, input: false },
    },
  },
  databaseHooks: {
    
    
    
    user: {
      create: { after: () => bump(TAG.USERS) },
      update: { after: () => bump(TAG.USERS) },
    },
    session: {
      create: {
        
        
        before: async (session) => {
          const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { status: true } });
          if (user?.status !== USER_STATUS.ACTIVE) {
            throw new APIError("FORBIDDEN", { message: "Your account is deactivated. Ask an admin to turn it back on." });
          }
        },
      },
    },
  },
});
