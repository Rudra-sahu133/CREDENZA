import session from "express-session";
import MongoStore from "connect-mongo";

export function createSessionStore(config) {
  return MongoStore.create({
    mongoUrl: config.mongoUri,
    collectionName: "credenza_sessions",
    ttl: 60 * 60 * 24 * 14,
  });
}

export function configureSession(config, suppliedStore) {
  const secure = config.nodeEnv === "production";
  const store = suppliedStore ?? createSessionStore(config);

  return session({
    name: secure ? "__Host-credenza.sid" : "credenza.sid",
    secret: config.sessionSecret,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure,
      sameSite: config.sessionCookieSameSite,
      path: "/",
      maxAge: 1000 * 60 * 60 * 24 * 14,
    },
  });
}
