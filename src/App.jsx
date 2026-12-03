import { RouterProvider } from 'react-router-dom';
import { router } from './routes';

/**
 * 主应用入口容器
 */
function App() {
  return (
    <div className="app">
      <RouterProvider router={router} />
    </div>
  );
}

export default App;
