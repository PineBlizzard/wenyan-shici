import { Navigate } from 'react-router-dom';

/** 旧地址保活（决策 118）：班级错题本已并入 `/wrong-book?tab=class`。 */
const ClassWrongPage = () => <Navigate to="/wrong-book?tab=class" replace />;

export default ClassWrongPage;
