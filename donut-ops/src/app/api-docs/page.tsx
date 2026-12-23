"use client";
import { useEffect, useRef } from "react";
import "swagger-ui-dist/swagger-ui.css";

// Swagger UI — สเปกจาก /api/v1/openapi (ต้อง login ก่อน)
export default function ApiDocsPage() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let mounted = true;
    (async () => {
      const SwaggerUIBundle = (
        await import("swagger-ui-dist/swagger-ui-bundle.js")
      ).default;
      if (!mounted || !ref.current) return;
      SwaggerUIBundle({
        url: "/api/v1/openapi",
        domNode: ref.current,
        deepLinking: true,
        persistAuthorization: true,
      });
    })();
    return () => {
      mounted = false;
      if (ref.current) ref.current.innerHTML = "";
    };
  }, []);
  return (
    <div className="min-h-screen bg-background">
      <div ref={ref} />
    </div>
  );
}
