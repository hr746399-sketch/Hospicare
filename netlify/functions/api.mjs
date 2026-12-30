import serverless from "serverless-http";

let ready;

function unavailable(reason) {
  console.error("[HospiCare ERROR]", reason);

  return {
    statusCode: 503,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
    body: JSON.stringify({
      success: false,
      error: "Backend unavailable",
      message: "Check Netlify function logs",
    }),
  };
}

async function init() {
  const { app, initialize } = await import(
    "../../Server-Side/app.js"
  );

  await initialize();

  console.log("HospiCare backend initialized successfully");

  return serverless(app, {
    binary: [
      "application/pdf",
      "image/*",
      "application/octet-stream",
    ],
  });
}

export async function handler(event, context) {
  context.callbackWaitsForEmptyEventLoop = false;

  const mongoURI = process.env.MONGO_URI;
  const sessionSecret = process.env.SESSION_SECRET;

  if (!mongoURI?.trim()) {
    return unavailable("MONGO_URI_MISSING");
  }

  if (!sessionSecret?.trim()) {
    return unavailable("SESSION_SECRET_MISSING");
  }

  if (sessionSecret.trim().length < 32) {
    return unavailable("SESSION_SECRET_TOO_SHORT");
  }

  if (
    !/^mongodb(\+srv)?:\/\//.test(mongoURI) ||
    /[<>\s]/.test(mongoURI)
  ) {
    return unavailable("INVALID_MONGO_URI_FORMAT");
  }

  process.env.LOCAL_DEMO = "no";
  process.env.HC_FUNCTION = "yes";

  const headers = {
    ...event.headers,
    "x-forwarded-proto": "https",
  };

  const ip = headers["x-nf-client-connection-ip"];

  if (ip) {
    headers["x-forwarded-for"] = ip;
  }

  const path = event.path.replace(
    /^\/\.netlify\/functions\/api(?=\/|$)/,
    "/api"
  );

  try {
    ready ??= init();

    const serve = await ready;

    const requestContext = {
      ...event.requestContext,
      identity: {
        ...event.requestContext?.identity,
        sourceIp:
          ip ||
          event.requestContext?.identity?.sourceIp ||
          "127.0.0.1",
      },
    };

    return await serve(
      { ...event, path, headers, requestContext },
      context
    );
  } catch (error) {
    ready = null;

    console.error("Error type:", error.name);
    console.error("Error code:", error.code);

    const message = error.message || "";

if (/bad auth|authentication failed/i.test(message)) {
  console.error("REASON: INVALID_USERNAME_OR_PASSWORD");
} else if (/not authorized|not allowed/i.test(message)) {
  console.error("REASON: DATABASE_PERMISSION_DENIED");
} else if (/ip whitelist|ip access list/i.test(message)) {
  console.error("REASON: IP_ACCESS_DENIED");
} else if (/fresh production database/i.test(message)) {
  console.error("REASON: DEMO_DATABASE_BLOCKED");
} else {
  console.error("REASON: OTHER_DATABASE_ERROR");
}

    if (
      error.code === 18 ||
      error.code === 8000 ||
      /authentication failed|bad auth/i.test(error.message)
    ) {
      return unavailable("MONGO_AUTH_FAILED");
    }

    if (
      error.name === "MongooseServerSelectionError" ||
      error.name === "MongoServerSelectionError"
    ) {
      return unavailable("MONGO_CONNECTION_FAILED");
    }

    if (error.name === "MongoParseError") {
      return unavailable("INVALID_MONGO_URI");
    }

    if (error.code === "ENOTFOUND") {
      return unavailable("MONGO_DNS_FAILED");
    }

    if (error.code === "MODULE_NOT_FOUND") {
      return unavailable("DEPENDENCY_MISSING");
    }

    if (/fresh production database/i.test(error.message)) {
      return unavailable("DEMO_DATABASE_BLOCKED");
    }

    return unavailable("BACKEND_INITIALIZATION_FAILED");
  }
}
