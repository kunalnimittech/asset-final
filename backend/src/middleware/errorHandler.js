import { isDev } from "../config/env.js";



export function errorHandler(err, _req, res, _next) {
  const status = err.status || 500;
  if (status >= 500) console.error(err);

  res.status(status).json({
    error: {
      message: status >= 500 && !isDev ? "Internal server error" : err.message,
      ...(err.details && { details: err.details }),
      ...(isDev && status >= 500 && { stack: err.stack }),
    },
  });
}
