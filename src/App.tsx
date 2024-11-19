
import { Route, Router } from "@solidjs/router";
import MainLayout from "./layouts/MainLayout";
import { lazy } from "solid-js";
import { FamilyTreeProvider } from "./lib/core/provider";

function App() {
  return (
    <FamilyTreeProvider>
    <Router root={MainLayout}>
      {/* 首页 */}
      <Route path="/" component={lazy(() => import("./pages/home/container"))} />
      <Route path="/family-tree" component={lazy(() => import("./pages/family-tree/container"))} />
      <Route path="/contract" component={lazy(() => import("./pages/contract/container"))} />
      {/* Pod */}
      <Route path="/about" component={lazy(() => import("./pages/about/container"))} />
    </Router>
    </FamilyTreeProvider>
  );
}

export default App;
