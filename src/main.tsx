import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { AppProviders } from "./context/TauriContext";
import { TabProvider } from "./context/TabContext";
import { router } from "./router";
import "./App.css";

// 全局加载组件
function GlobalLoading() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
        <p className="text-gray-600">加载中...</p>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <AppProviders>
      <TabProvider>
        <Suspense fallback={<GlobalLoading />}>
          <RouterProvider router={router} />
        </Suspense>
      </TabProvider>
    </AppProviders>
  </React.StrictMode>,
);
