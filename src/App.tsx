/**
 * 应用入口组件
 * 现在使用 Router 系统，由 main.tsx 中的 RouterProvider 管理路由
 */

import "./App.css";

// App.tsx 现在不再需要，路由由 RouterProvider 在 main.tsx 中管理
// 保留这个文件是为了兼容现有的导入，但实际上不会被使用
function App() {
  return (
    <div>
      <p>此组件不应该被渲染。如果你看到这个消息，说明路由配置有问题。</p>
    </div>
  );
}

export default App;
