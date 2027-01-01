import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";

const NotFound = () => {
  return (
    <div className="wy-min-screen flex w-full flex-col items-center justify-center bg-wy-bg px-4 text-center text-white">
      <div className="mb-3 flex size-14 items-center justify-center rounded-2xl border border-white/10 bg-wy-card">
        <BookOpen className="size-7" />
      </div>
      <h1 className="text-2xl font-bold">页面不存在</h1>
      <p className="mt-2 text-sm text-wy-muted">这个地址没有对应的页面。</p>
      <Link
        to="/"
        className="mt-5 flex min-h-11 items-center justify-center rounded-xl bg-wy-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-wy-primary-hover"
      >
        返回首页
      </Link>
    </div>
  );
};

export default NotFound;
