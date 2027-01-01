import { Outlet, useLocation } from "react-router-dom";

import PageTransition from "./wenyan/PageTransition";
import PetCompanion from "./wenyan/PetCompanion";

const Layout = () => {
  const { pathname } = useLocation();
  // 答题页不留在底部安全带：它的底部是吸底「下一题」条，加内边距会顶出多余滚动
  const safe = pathname !== "/quiz";

  return (
    <div className="wy-min-screen w-full bg-wy-bg text-white">
      <div className={safe ? "pet-safe" : undefined}>
        <Outlet />
      </div>
      {/* 转场覆盖层：固定定位、pointer-events: none，不包裹也不延迟任何页面 */}
      <PageTransition />
      {/* 小文：全站唯一挂载点，自己按路由决定隐藏（/ 与 /admin）与答题页降级（/quiz） */}
      <PetCompanion />
    </div>
  );
};

export default Layout;
