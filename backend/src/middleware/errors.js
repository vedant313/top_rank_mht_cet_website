function notFound(req, res) {
  res.status(404).json({ message: "Route not found." });
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.name === "ValidationError" || err.name === "CastError") {
    return res.status(400).json({ message: "Invalid request data.", details: err.message });
  }
  if (err.code === 11000) return res.status(409).json({ message: "An account with this email already exists." });
  const status = err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? "Server error. Please try again." : err.message });
}

module.exports = { notFound, errorHandler };