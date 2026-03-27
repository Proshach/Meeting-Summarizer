import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import admin from "firebase-admin";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase config
const firebaseConfigPath = path.join(__dirname, "firebase-applet-config.json");
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf-8"));

// Initialize Firebase Admin
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: firebaseConfig.projectId,
  });
  console.log("Admin initialized with project ID:", firebaseConfig.projectId);
}
console.log("Admin apps:", admin.apps.length);

const db = new admin.firestore.Firestore({ databaseId: "(default)", projectId: firebaseConfig.projectId });
console.log("Firestore initialized:", db.projectId, db.databaseId);
const auth = admin.auth();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Authentication Middleware
  const authenticate = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Unauthorized: No token provided" });
    }

    const idToken = authHeader.split("Bearer ")[1];
    try {
      const decodedToken = await auth.verifyIdToken(idToken);
      (req as any).user = decodedToken;
      next();
    } catch (error) {
      console.error("Auth error:", error);
      res.status(401).json({ error: "Unauthorized: Invalid token" });
    }
  };

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/test-db", async (req, res) => {
    try {
      const collections = await db.listCollections();
      res.json({ collections: collections.map(c => c.id) });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Public: Get Summary
  app.get("/api/summary/:summaryId", async (req, res) => {
    const { summaryId } = req.params;
    try {
      const summaryDoc = await db.collection("summaries").doc(summaryId).get();
      if (!summaryDoc.exists) {
        return res.status(404).json({ error: "Summary not found" });
      }
      res.json(summaryDoc.data());
    } catch (error) {
      console.error("Error fetching summary:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Gated: Save Summary
  app.post("/api/summary/:summaryId/save", authenticate, async (req, res) => {
    const { summaryId } = req.params;
    const user = (req as any).user;
    try {
      // Logic to save summary for user
      await db.collection("users").doc(user.uid).collection("saved_summaries").doc(summaryId).set({
        savedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      res.json({ status: "success", message: "Summary saved" });
    } catch (error) {
      console.error("Error saving summary:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // Gated: Export Summary
  app.post("/api/summary/:summaryId/export", authenticate, async (req, res) => {
    // Logic for export
    res.json({ status: "success", message: "Summary exported" });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
