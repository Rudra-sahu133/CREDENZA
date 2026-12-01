export function notFoundHandler(req, res, next) {
  res.status(404).json({ error: "Route not found" });
}

export function errorHandler(error, req, res, _next) {
  const status = Number.isInteger(error.status) ? error.status : 500;
  // Avoid logging third-party error objects, which can contain OAuth response data.
  console.error(`Request failed: ${req.method} ${req.path} (${status})`);
  res.status(status).json({
    error: status >= 500 && !error.expose ? "Internal server error" : error.message || "Request failed",
    ...(error.code ? { code: error.code } : {}),
  });
}
