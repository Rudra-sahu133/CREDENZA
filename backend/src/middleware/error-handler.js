export function notFoundHandler(req, res, next) {
  res.status(404).json({ error: "Route not found" });
}

export function errorHandler(error, req, res, _next) {
  console.error(error);
  const status = Number.isInteger(error.status) ? error.status : 500;
  res.status(status).json({
    error: status >= 500 && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : error.message || "Internal server error",
  });
}
