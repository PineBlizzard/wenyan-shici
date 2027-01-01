import { Navigate } from 'react-router-dom';

/**
 * 旧地址保活（决策 118）。
 *
 * 个人错题本已并入 `/wrong-book?tab=personal`。收藏夹、浏览器历史栈、
 * 以及第五轮报告里写的验收路径都可能还指着这条老路由，这里只做重定向，不 404、不白屏。
 */
const WrongQuestionsPage = () => (
  <Navigate to="/wrong-book?tab=personal" replace />
);

export default WrongQuestionsPage;
