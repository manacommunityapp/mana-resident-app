import { useLocation, useNavigate } from 'react-router';
import { createAcademyApi, type StoredUser } from '@manacommunityapp/api-sdk';
import { AcademyWorkspaceView, type AcademyWorkspaceTab } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const academyApi = createAcademyApi(api);

export default function ResidentAcademyPage({ user }: { user: StoredUser }) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab: AcademyWorkspaceTab = location.pathname === '/academy/my-learning'
    ? 'my-learning'
    : location.pathname === '/academy/teaching'
      ? 'teaching'
      : 'catalog';

  return (
    <AcademyWorkspaceView
      api={academyApi}
      activeTab={activeTab}
      onTabChange={(next) => {
        navigate(next === 'catalog' ? '/academy' : `/academy/${next}`);
      }}
      userSummary={{
        fullName: user.fullName || user.name || '',
        flatNumber: user.flatNumber || user.flatNo || '',
        block: user.block || '',
      }}
    />
  );
}
