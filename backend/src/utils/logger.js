export function requestLogger(req, res, next) {
  const startedAt = Date.now();
  res.on("finish", () => {
    // Never log query strings: OAuth callbacks carry short-lived codes and state there.
    console.info(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - startedAt}ms`);
  });
  next();
}
