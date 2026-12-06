/** @jsxImportSource hono/jsx */
/**
 * SSR Page Routes — all HTML page routes using Hono JSX components.
 */
import type { Hono } from "hono";
import { getProjectPath } from "../lib/state";
import DashboardPage from "../pages/DashboardPage";
import PersonsPage from "../pages/PersonsPage";
import PersonDetailPage from "../pages/PersonDetailPage";
import NewPersonPage from "../pages/NewPersonPage";
import FamilyTreePage from "../pages/FamilyTreePage";
import EditorPage from "../pages/EditorPage";
import ValidationPage from "../pages/ValidationPage";
import GenerationMgrPage from "../pages/GenerationMgrPage";
import GenerateOutputPage from "../pages/GenerateOutputPage";
import SettingsPage from "../pages/SettingsPage";
import AboutPage from "../pages/AboutPage";
import InitPage from "../pages/InitPage";
import ActivityPage from "../pages/ActivityPage";

export function registerPageRoutes(app: Hono): void {
  app.get("/", (c) => {
    if (!getProjectPath()) return c.redirect("/init");
    return c.html(<DashboardPage />);
  });

  app.get("/persons", (c) => {
    return c.html(<PersonsPage gen={c.req.query("gen") ?? undefined} />);
  });

  app.get("/person/:id", (c) => {
    const id = c.req.param("id");
    return c.html(<PersonDetailPage id={id} added={c.req.query("added") === "1"} />);
  });

  app.get("/new", (c) => {
    return c.html(<NewPersonPage />);
  });

  app.get("/family-tree", (c) => {
    return c.html(<FamilyTreePage />);
  });

  app.get("/editor", (c) => {
    const editId = c.req.query("id") || null;
    // 新增入口统一到三步向导；/editor 只保留编辑资料模式。
    if (!editId) return c.redirect("/new");
    return c.html(<EditorPage editId={editId} />);
  });

  app.get("/validation", (c) => {
    return c.html(<ValidationPage />);
  });

  app.get("/generations", (c) => {
    return c.html(<GenerationMgrPage />);
  });

  app.get("/generate", (c) => {
    return c.html(<GenerateOutputPage />);
  });

  app.get("/settings", (c) => {
    return c.html(<SettingsPage />);
  });

  app.get("/about", (c) => {
    return c.html(<AboutPage />);
  });

  app.get("/activity", (c) => {
    return c.html(
      <ActivityPage
        session={c.req.query("session") || undefined}
        type={c.req.query("type") || undefined}
        action={c.req.query("action") || undefined}
        date={c.req.query("date") || undefined}
      />,
    );
  });

  app.get("/init", (c) => {
    if (getProjectPath()) return c.redirect("/");
    return c.html(<InitPage />);
  });
}
