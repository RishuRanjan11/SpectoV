import express from "express";
import path from "node:path";

export function mountFrontend(app, frontendDistPath) {
  app.use(express.static(frontendDistPath));
  app.get("*", (request, response, next) => {
    if (request.path === "/api" || request.path.startsWith("/api/")) return next();
    response.sendFile(path.join(frontendDistPath, "index.html"), (error) => {
      if (error) next(error);
    });
  });
}
